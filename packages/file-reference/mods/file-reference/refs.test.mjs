// node --test packages/file-reference/mods/file-reference/
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { args, parse, definitions, snippet, find } from "./refs.js";

const match = (path, line, text, start) => JSON.stringify({
  type: "match",
  data: { path: { text: path }, lines: { text: text + "\n" }, line_number: line, submatches: [{ match: { text: "x" }, start, end: start + 1 }] },
});

test("ripgrep arguments", () => {
  const a = args("render", "javascript");
  assert.ok(a.includes("--word-regexp"));
  assert.ok(a.includes("*.ts"));
  assert.deepEqual(a.slice(-4), ["--regexp", "render", "--", "."]);
  const b = args("foo.bar", "javascript", { everywhere: true });
  assert.ok(!b.includes("--word-regexp"));
  assert.ok(!b.includes("*.ts"));
  // A query that starts with a dash is never read as an option.
  assert.equal(args("-x", null).at(-3), "-x");
});

test("parse sorts definitions from references, current file first", () => {
  const out = [
    match("./b.js", 4, "  render(cx) {", 2),
    match("./a.js", 9, "    this.render(cx);", 9),
    match("./a.js", 2, "// render the board", 3),
    match("./a.js", 1, "export function render(cx) {", 16),
    '{"type":"summary","data":{}}',
  ].join("\n");
  const r = parse(out, "render", "javascript", "b.js");
  assert.equal(r.count, 4);
  assert.deepEqual(r.files.map((f) => f.path), ["b.js", "a.js"]);
  assert.deepEqual(definitions(r).map((d) => `${d.path}:${d.line}`), ["b.js:4", "a.js:1"]);
  const a = r.files[1];
  assert.deepEqual(a.refs.map((m) => `${m.line}:${m.kind}`), ["9:ref", "2:comment"]);
  assert.equal(a.refs[0].col, 9);
});

test("snippet keeps the match and its surroundings", () => {
  const s = snippet({ text: "\t\treturn render(cx);", col: 9 }, "render");
  assert.equal(s.hit, "render");
  assert.equal(s.before, "return ");
  assert.equal(s.after, "(cx);");
  const long = "x".repeat(300) + "render" + "y".repeat(50);
  const t = snippet({ text: long, col: 300 }, "render");
  assert.equal(t.hit, "render");
  assert.ok(t.cut);
});

test("find runs ripgrep in a project", { skip: !hasRg() }, async () => {
  const root = mkdtempSync(join(tmpdir(), "file-reference-"));
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "src/a.ts"), "export function total(xs: number[]) {\n  return xs.length;\n}\n");
  writeFileSync(join(root, "src/b.ts"), "import { total } from './a';\nconsole.log(total([1]));\nconst totally = 1;\n");
  writeFileSync(join(root, "notes.md"), "total is used in b.ts\n");
  const exec = async (cmd, argv, o) => {
    try { return { code: 0, stdout: execFileSync(cmd, argv, { cwd: o.cwd, encoding: "utf8" }), stderr: "" }; }
    catch (e) { return { code: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }; }
  };
  const r = await find(exec, root, null, "total", "javascript", { current: "src/b.ts" });
  assert.deepEqual(r.files.map((f) => f.path), ["src/b.ts", "src/a.ts"]);
  assert.deepEqual(definitions(r).map((d) => `${d.path}:${d.line}`), ["src/a.ts:1"]);
  assert.equal(r.count, 3); // not "totally", not notes.md
  const all = await find(exec, root, null, "total", "javascript", { everywhere: true });
  assert.ok(all.files.some((f) => f.path === "notes.md"));
});

function hasRg() {
  try { execFileSync("rg", ["--version"]); return true; } catch { return false; }
}
