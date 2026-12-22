// References: where a symbol is defined and where it is used, across the project.
//
// The panel follows the file the tab's editor shows (the `file-editor` mod says which, in shared
// `file-editor.shown`: { [tab]: { path, on } }). It works out the file's language from its
// extension (lang.js) and, with nothing asked yet, lists what the file defines ("In this file").
// Click one of those, or type a symbol and press Enter, and ripgrep looks for it as a whole word in
// that language's files (refs.js): lines that define it come first, as Definitions, then every
// other use, file by file. "All files" looks in every file instead. A result opens in the tab's
// editor at the match, the way the Search panel opens one (shared `file-editor.open`).
//
// No language server: a definition is a line that matches one of the language's patterns.
//
// Others ask for a symbol through shared state, then run the command `file-reference.find`:
//   file-reference.ask   { query, at }
// Commands (keys.json, or `herdr-app do`): file-reference.focus, file-reference.find,
// file-reference.definition (open the first definition of what was found last).
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { panes, focused, exec, theme, settings, run, shared, setShared, nextCommand, readTextFile, checking, props } from "herdr";
import { LANGS, languageOf, outline } from "./lang.js";
import * as refs from "./refs.js";

const MOD = "file-reference";
const EDITOR = "file-editor";
const SHOWN = "file-editor.shown", OPEN = "file-editor.open", ASK = "file-reference.ask";
const FRESH = 10000;
const PAGE = 200;
const ICON = Object.fromEntries(["chevron-right", "chevron-down", "x", "refresh", "globe", "code", "target"].map((n) => [n, `mods/${MOD}/${n}.svg`]));

const num = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const base = (p) => p.slice(p.lastIndexOf("/") + 1);
const dir = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const under = (root, rel) => (rel.startsWith("/") ? rel : `${root.replace(/\/$/, "")}/${rel}`);
const relTo = (root, abs) => (root && abs?.startsWith(root + "/") ? abs.slice(root.length + 1) : abs);

export default class References extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.query = InputState.new({ placeholder: "Symbol, then ↩ for its definitions and uses" });
    this.query.on("submit", (_e, cx) => { this.find(this.query.value().trim(), cx); });
    this.everywhere = false;
    this.ctx = null;       // { tab, path, on, root, rel, lang }: the editor's file and its project
    this.roots = new Map(); // folder -> repository root (or the folder)
    this.symbols = null;   // { key, list }: outline() of the editor's file
    this.result = null;    // refs.parse()'s answer, with { word, lang, root, on, everywhere }
    this.error = null;
    this.busy = null;      // the word being looked for
    this.turn = 0;
    this.folded = new Set();
    this.limit = PAGE;
    this.cursor = null;
    this.seen = 0;         // the last ask taken
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "focus") this.focusQuery();
        else if (c === "find") this.asked(cx, true);
        else if (c === "definition") this.firstDefinition();
        cx.notify();
      }
    });
  }

  // ---- What the editor shows ----

  // The tab's editor's file, its language and its project. Called from render(): the root is
  // found once a folder (git), then render() runs again.
  place(cx) {
    const f = focused(), tab = f?.tab ?? null;
    const shown = tab ? shared(SHOWN)?.[tab] : null;
    const path = shown?.path ?? null, on = shown?.on ?? null;
    const folder = path ? dir(path) : f?.cwd ?? null;
    if (!folder) { this.ctx = tab ? { tab, path: null, on: null, root: null, rel: null, lang: null } : null; return; }
    const key = `${on ?? ""}\n${folder}`;
    if (!this.roots.has(key)) {
      this.roots.set(key, folder);
      cx.spawn(async (cx) => {
        try {
          const r = await exec("git", ["-C", folder, "rev-parse", "--show-toplevel"], { on, timeout: 5000 });
          if (r.code === 0 && r.stdout.trim()) this.roots.set(key, r.stdout.trim());
        } catch {}
        cx.notify();
      });
    }
    const root = this.roots.get(key);
    const lang = path ? languageOf(path) : this.ctx?.lang ?? null;
    this.ctx = { tab, path, on, root, rel: path ? relTo(root, path) : null, lang };
    this.outline(cx);
  }

  // What the editor's file defines, read again when the file changes in the editor.
  outline(cx) {
    const c = this.ctx;
    if (!c?.path || !c.lang) { this.symbols = null; return; }
    const key = `${c.on ?? ""}\n${c.path}`;
    if (this.symbols?.key === key) return;
    this.symbols = { key, list: null };
    cx.spawn(async (cx) => {
      let text = null;
      try { text = await readTextFile(c.path, { on: c.on }); } catch {}
      if (this.symbols?.key !== key) return;
      this.symbols = { key, list: text === null ? [] : outline(text, c.lang) };
      cx.notify();
    });
  }

  // ---- Looking ----

  find(word, cx) {
    const c = this.ctx;
    if (!word) { this.result = null; this.error = null; this.busy = null; cx.notify(); return; }
    if (!c?.root) { this.error = "Open a file in the editor, or focus a terminal in the project."; cx.notify(); return; }
    if (this.query.value().trim() !== word) this.query.set_value(word);
    const turn = ++this.turn, lang = c.lang, everywhere = this.everywhere || !lang;
    this.busy = word; this.error = null;
    cx.spawn(async (cx) => {
      let r;
      try { r = await refs.find(exec, c.root, c.on, word, lang, { everywhere, current: c.rel }); }
      catch (e) { r = { error: String(e?.message ?? e) }; }
      if (turn !== this.turn) return;
      this.busy = null;
      if (r.error) { this.error = r.error; this.result = null; }
      else {
        this.result = { ...r, word, lang, root: c.root, on: c.on, everywhere };
        this.folded = new Set(); this.limit = PAGE; this.cursor = null;
        this.scroll.scroll_to_item(0);
      }
      cx.notify();
    });
    cx.notify();
  }

  // A request from another mod or a key: { query, at } in shared state.
  asked(cx, now = false) {
    const a = shared(ASK);
    if (!a?.at || a.at === this.seen || Date.now() - a.at > FRESH) return;
    if (!now && !a.query) return;
    this.seen = a.at;
    setShared(ASK, null);
    if (typeof a.query === "string" && a.query.trim()) this.find(a.query.trim(), cx);
    this.focusQuery();
  }

  focusQuery() {
    const show = props()?.show;
    if (show?.stack && show.child) run("layout.select", { stack: show.stack, child: show.child });
    if (show?.panel) run("layout.show", { id: show.panel });
    this.query.focus();
  }

  firstDefinition() {
    const d = this.result ? refs.definitions(this.result)[0] : null;
    if (d) this.open(d.path, d);
  }

  // Shows a match in the tab's editor: a pane split in beside the focused one when the tab has
  // none yet. The editor takes the file and the selection from shared state.
  open(path, m) {
    const r = this.result, focus = focused(), tab = focus?.tab;
    if (!r || !tab) return;
    const here = panes().filter((p) => p.tab === tab), editor = here.find((p) => p.mod === EDITOR);
    const beside = here.find((p) => p.pane === focus.pane) ?? here.find((p) => p.terminal) ?? here[0];
    if (!editor && !beside) return;
    this.cursor = `${path}:${m.line}:${m.col}`;
    const select = { line: m.line, start: m.col, end: m.col + r.word.length };
    setShared(OPEN, { tab, path: under(r.root, path), on: r.on ?? null, at: Date.now(), select });
    if (editor) run("pane.focus", { pane: editor.pane });
    else run("pane.split", { pane: beside.pane, direction: "right", mod: EDITOR, props: { tab } });
  }

  // ---- Drawing ----

  icon(t, id, path, tip, action, o = {}) {
    return h_flex().id(id).size(24).flex_none().items_center().justify_center().rounded(6).cursor_pointer()
      .when(Boolean(o.on), (el) => el.bg(t.selected))
      .when(Boolean(o.off), (el) => el.opacity(0.4))
      .hover((s) => s.bg(t.hover))
      .tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); if (!o.off) action(cx); cx.notify(); })
      .child(svg(path).size(14).flex_none().text_color(o.on ? t.foreground : t.muted));
  }

  section(t, id, title, n) {
    return h_flex().id(id).h(26).flex_none().px(8).gap(6).items_center()
      .child(div().text_size(11).font_semibold().text_color(t.muted).child(title.toUpperCase()))
      .child(div().text_size(11).text_color(t.dim).child(n == null ? "" : num(n)));
  }

  fileRow(t, f, n) {
    const folded = this.folded.has(f.path);
    return h_flex().id(`fr-f-${f.path}`).h(26).flex_none().pl(6).pr(8).gap(6).items_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { if (folded) this.folded.delete(f.path); else this.folded.add(f.path); cx.notify(); })
      .child(svg(folded ? ICON["chevron-right"] : ICON["chevron-down"]).size(12).flex_none().text_color(t.dim))
      .child(div().min_w(0).truncate().text_color(t.foreground).child(base(f.path)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(dir(f.path)))
      .child(div().flex_none().h(17).min_w(17).px(5).rounded(9).bg(t.raised ?? t.surface).text_size(10.5).text_color(t.muted).text_center().child(num(n)));
  }

  matchRow(t, path, m, word, o) {
    const key = `${path}:${m.line}:${m.col}`, on = this.cursor === key, s = refs.snippet(m, word);
    return h_flex().id(`fr-m-${o.def ? "d" : "r"}-${key}`).h(24).flex_none().pl(o.def ? 8 : 24).pr(8).gap(8).items_center().rounded(6).cursor_pointer()
      .when(on, (el) => el.bg(t.selected))
      .when(!on, (el) => el.hover((st) => st.bg(t.hover)))
      .on_click((_e, cx) => { this.open(path, m); cx.notify(); })
      .when(Boolean(o.def), (el) => el.child(svg(ICON.target).size(12).flex_none().text_color(t.accent)))
      .child(h_flex().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().font_family(o.mono).text_size(12)
        .text_color(m.kind === "comment" ? t.dim : t.muted)
        .child(div().flex_none().child((s.cut ? "…" : "") + s.before))
        .child(div().flex_none().px(1).rounded(3).bg(t.selection).text_color(t.foreground).child(s.hit))
        .child(div().flex_1().min_w(0).truncate().child(s.after)))
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(o.def ? `${base(path)}:${m.line}` : String(m.line)));
  }

  symbolRow(t, s, mono) {
    return h_flex().id(`fr-s-${s.name}-${s.line}`).h(24).flex_none().px(8).gap(8).items_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(t.hover))
      .tooltip(`Find where ${s.name} is defined and used`)
      .on_click((_e, cx) => this.find(s.name, cx))
      .child(svg(ICON.code).size(12).flex_none().text_color(t.dim))
      .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(12).text_color(t.foreground).child(s.name))
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(String(s.line)));
  }

  rows(t, mono) {
    const r = this.result, out = [];
    if (!r) {
      const list = this.symbols?.list;
      if (list?.length) {
        out.push(this.section(t, "fr-sec-outline", "In this file", list.length));
        for (const s of list) out.push(this.symbolRow(t, s, mono));
      }
      return out;
    }
    const defs = refs.definitions(r);
    out.push(this.section(t, "fr-sec-defs", "Definitions", defs.length));
    if (!defs.length) out.push(div().px(10).py(4).text_size(12).text_color(t.dim).child("No line here defines it."));
    for (const d of defs) out.push(this.matchRow(t, d.path, d, r.word, { def: true, mono }));
    const files = r.files.filter((f) => f.refs.length);
    out.push(this.section(t, "fr-sec-refs", "References", files.reduce((n, f) => n + f.refs.length, 0)));
    for (const f of files) {
      out.push(this.fileRow(t, f, f.refs.length));
      if (!this.folded.has(f.path)) for (const m of f.refs) out.push(this.matchRow(t, f.path, m, r.word, { mono }));
    }
    return out;
  }

  status(t) {
    const r = this.result, c = this.ctx;
    let text;
    if (this.busy) text = `Looking for ${this.busy}…`;
    else if (this.error) text = this.error;
    else if (r) {
      const defs = r.files.reduce((n, f) => n + f.defs.length, 0);
      text = r.count ? `${count(defs, "definition")}, ${count(r.count - defs, "use")} in ${count(r.files.length, "file")}${r.cut ? ` (first ${num(refs.MOST)})` : ""}`
        : `${r.word} isn't used in ${r.everywhere ? "any file" : `the ${LANGS[r.lang]?.name ?? ""} files`}.`;
    } else if (!c?.path) text = "Open a file in the editor: what it defines shows here.";
    else if (!c.lang) text = "Not a language this panel knows: type a word to look for it in every file.";
    else if (this.symbols?.list === null) text = "Reading the file…";
    else if (!this.symbols?.list?.length) text = "This file defines nothing the panel recognises.";
    else text = "Click a name, or type one, to find its definition and uses.";
    return div().flex_none().px(12).pb(6).text_size(11.5).truncate().text_color(this.error ? t.blocked : t.dim).child(text);
  }

  render(cx) {
    if (!checking()) { this.place(cx); this.asked(cx); }
    const t = theme(), c = this.ctx, mono = settings().font_family;
    const lang = c?.lang ? LANGS[c.lang].name : null;
    const all = this.rows(t, mono);
    return v_flex().id(MOD).size_full().min_h(0).overflow_hidden().bg(t.background).text_color(t.foreground).text_size(13)
      .track_focus(this.handle)
      .child(h_flex().id("fr-head").h(32).flex_none().pl(12).pr(6).gap(2).items_center().text_size(12.5)
        .child(div().font_medium().child("References"))
        .child(div().flex_1().min_w(0).truncate().text_right().pr(6).text_size(12).text_color(t.dim)
          .child([lang, c?.rel ? base(c.rel) : null].filter(Boolean).join(" · ")))
        .child(this.icon(t, "fr-all", ICON.globe, this.everywhere ? "Looking in every file" : `Looking in ${lang ?? "the language's"} files only: click for every file`,
          (cx) => { this.everywhere = !this.everywhere; if (this.result) this.find(this.result.word, cx); }, { on: this.everywhere }))
        .child(this.icon(t, "fr-refresh", ICON.refresh, "Look again", (cx) => {
          if (this.result) this.find(this.result.word, cx); else { this.symbols = null; this.outline(cx); }
        }))
        .child(this.icon(t, "fr-clear", ICON.x, "Clear: back to what this file defines", (cx) => {
          this.query.set_value(""); this.result = null; this.error = null; this.turn++; this.busy = null; cx.notify();
        }, { off: !this.result && !this.query.value() })))
      .child(div().flex_none().px(8).pb(6).child(Input.new(this.query).h(26).w_full().px(8).rounded(6).border_1()
        .border_color(t.input ?? t.border).bg(t.background).text_size(12.5).text_color(t.foreground)))
      .child(this.status(t))
      .child(v_flex().id("fr-list").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).px(4).pb(6)
        .children(all.slice(0, this.limit))
        .when(all.length > this.limit, (el) => el.child(h_flex().id("fr-more").h(26).flex_none().px(10).items_center().rounded(6).cursor_pointer()
          .text_size(12).text_color(t.accent).hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => { this.limit += PAGE; cx.notify(); })
          .child(`Show more (${num(all.length - this.limit)} rows not shown)`))));
  }
}
