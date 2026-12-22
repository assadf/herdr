// Finding a symbol: ripgrep's JSON read into files and matches, each match a definition or a
// reference (lang.js decides). Pure, apart from find(), which runs ripgrep through `exec`.

import { definesAt, globsOf, isComment, isSymbol } from "./lang.js";

// The most matches read, and the most bytes of ripgrep's answer.
export const MOST = 2000, BYTES = 4000000;

// The arguments for ripgrep: the word as a whole word when it is a symbol of the language, in
// the language's files unless `everywhere`; what git ignores stays out.
export function args(word, id, { everywhere = false } = {}) {
  const a = ["--json", "--fixed-strings", "--max-columns", "400", "--max-columns-preview", "--max-filesize", "2M", "--glob", "!.git/"];
  if (isSymbol(word, id) || (!id && /^[A-Za-z_$][\w$]*$/.test(word))) a.push("--word-regexp");
  if (!everywhere) for (const g of globsOf(id)) a.push("--glob", g);
  a.push("--regexp", word, "--", ".");
  return a;
}

const text = (v) => (typeof v?.text === "string" ? v.text : typeof v?.bytes === "string" && typeof atob === "function" ? atob(v.bytes) : "");

// ripgrep --json lines -> { files: [{ path, defs, refs }], count, cut }. Each match:
// { line (from 1), col (from 0), text (the line), kind: "def" | "ref" | "comment" }.
// `current`: the file shown in the editor, relative to the root; it comes first.
export function parse(out, word, id, current = null) {
  const files = new Map();
  let count = 0, cut = false;
  for (const raw of out.split("\n")) {
    if (!raw.startsWith('{"type":"match"')) continue;
    if (count >= MOST) { cut = true; break; }
    let r;
    try { r = JSON.parse(raw); } catch { continue; }
    const d = r.data, path = text(d?.path).replace(/^\.\//, ""), line = text(d?.lines).replace(/\r?\n$/, "");
    if (!path) continue;
    let f = files.get(path);
    if (!f) files.set(path, (f = { path, defs: [], refs: [] }));
    const at = definesAt(line, word, id);
    for (const s of d.submatches ?? []) {
      // ripgrep gives byte offsets; the line is ASCII-safe often enough, and else the column is
      // found again in the text (UTF-16) by the word.
      let col = line.indexOf(word, Math.max(0, Math.min(s.start, line.length) - 4));
      if (col < 0) col = line.indexOf(word);
      const kind = at >= 0 && Math.abs(at - col) <= 2 ? "def" : isComment(line) ? "comment" : "ref";
      (kind === "def" ? f.defs : f.refs).push({ line: d.line_number, col: Math.max(0, col), text: line, kind });
      count++;
    }
  }
  const order = (a, b) => (a.path === current ? -1 : b.path === current ? 1 : a.path.localeCompare(b.path));
  const list = [...files.values()].sort(order);
  for (const f of list) {
    f.refs.sort((a, b) => (a.kind === "comment") - (b.kind === "comment") || a.line - b.line);
    f.defs.sort((a, b) => a.line - b.line);
  }
  return { files: list, count, cut };
}

// The definitions alone, as rows: [{ path, ...match }].
export const definitions = (r) => r.files.flatMap((f) => f.defs.map((m) => ({ path: f.path, ...m })));

// What a long line shows: up to `most` characters around the match, and where in it the match is.
export function snippet(m, word, most = 140) {
  // A tab shows as two spaces: the match moves one column on for each tab before it.
  const t = m.text.replace(/\t/g, "  ");
  const col = m.col + (m.text.slice(0, m.col).match(/\t/g)?.length ?? 0);
  const lead = t.length - t.trimStart().length;
  let start = Math.min(lead, col);
  if (col - start > most / 2) start = col - Math.floor(most / 3);
  const shown = t.slice(start, start + most);
  const at = Math.max(0, col - start);
  return { before: shown.slice(0, at), hit: shown.slice(at, at + word.length), after: shown.slice(at + word.length), cut: start > lead };
}

// Runs ripgrep in `root` on its machine. -> parse()'s answer, or { error }.
export async function find(exec, root, on, word, id, opts = {}) {
  const sh = 'command -v rg >/dev/null 2>&1 || exit 127; b=$1; shift; rg "$@" | head -c "$b"; exit 0';
  const r = await exec("sh", ["-c", sh, "sh", String(BYTES), ...args(word, id, opts)], { cwd: root, on: on ?? null, timeout: 20000 });
  if (r.code === 127) return { error: "ripgrep (rg) isn't installed on this machine." };
  if (r.code !== 0 && !r.stdout) return { error: (r.stderr || `ripgrep stopped (${r.code})`).trim().split("\n")[0] };
  return parse(r.stdout, word, id, opts.current ?? null);
}
