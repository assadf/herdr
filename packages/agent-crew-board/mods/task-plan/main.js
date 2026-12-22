// Task Plan: the plan the Lead (the /team skill) is working from, plus the context you
// give it.
//
// Plan, first match wins:
//   1. the crew.plan label on the Lead in this space (a file path or URL; the skill's herdr-crew.py sets it)
//   2. the first Markdown file you attached (your own plan, until the Lead writes one)
// Context: files and URLs you attach here (Attach file…, drop a file, or paste a URL and press Enter).
// They are stored on the Lead as the label crew.context (a JSON list); the Lead reads them with
// `herdr-crew.py context` and shares them with the agents it starts. Attached before any Lead runs in
// this space, they are kept here and handed to the Lead when it appears.
import { View, div } from "gpui-kit";
import { h_flex, v_flex, TextView, InputState, Input } from "gpui-base";
import { terminals, panes, spaces, focused, theme, readTextFile, watchFolder, pickFiles, hc, checking } from "herdr";

const isUrl = (s) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s ?? "");
const baseName = (p) => (p ?? "").split(/[\\/]/).pop();
const dirName = (p) => (p ?? "").replace(/[\\/][^\\/]*$/, "") || "/";
const shortUrl = (u) => u.replace(/^https?:\/\//, "").split(/[?#]/)[0];

function progress(md) {
  const done = (md.match(/^\s*[-*+] \[[xX]\]/gm) ?? []).length;
  const open = (md.match(/^\s*[-*+] \[ \]/gm) ?? []).length;
  return { done, total: done + open };
}

function parseList(raw) {
  if (!raw) return [];
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [String(v)]; } catch { return [raw]; }
}

export default class TaskPlan extends View {
  init(_props, cx) {
    this.source = null; // { kind: "file" | "url", ref, via }
    this.text = null;
    this.error = null;
    this.watch = null;
    this.key = null;
    try { this.local = JSON.parse(localStorage.getItem("context") ?? "{}") ?? {}; } catch { this.local = {}; }
    this.url = InputState.new({ placeholder: "Paste a reference URL and press Enter" });
    this.url.on("submit", (_e, cx) => {
      const v = this.url.value().trim();
      if (isUrl(v)) { this.attach([v], cx); this.url.set_value(""); }
    });
    if (checking()) return;
    cx.timer.every(3000, (cx) => this.resolve(cx));
    this.resolve(cx);
  }

  // The Lead: a terminal the skill labelled in this space's tabs, else an agent in the focused tab that
  // nobody in this space started (so an agent's own tab never counts as the Lead).
  lead() {
    const space = spaces().find((x) => x.active);
    const tabIds = new Set((space?.tabs ?? []).map((x) => x.id));
    const inSpace = new Set(panes().filter((p) => tabIds.has(p.tab) && p.terminal).map((p) => p.terminal));
    const live = terminals().filter((t) => t.state === "live");
    const labelled = live.find((t) => inSpace.has(t.address) && t.labels?.["crew.lead"]);
    if (labelled) return labelled;
    const tab = focused()?.tab;
    const inTab = new Set(panes().filter((p) => p.tab === tab && p.terminal).map((p) => p.terminal));
    return live.find((t) => inTab.has(t.address) && t.program?.agent && !inSpace.has(t.parent)) ?? null;
  }

  // Attachments made before a Lead exists are kept per space.
  spaceKey() { return spaces().find((x) => x.active)?.id ?? null; }

  context() {
    const lead = this.lead();
    return lead ? parseList(lead.labels?.["crew.context"]) : this.local[this.spaceKey()] ?? [];
  }

  saveLocal() { localStorage.setItem("context", JSON.stringify(this.local)); }

  async setContext(list, cx) {
    const lead = this.lead();
    const key = this.spaceKey();
    if (lead) {
      try { await hc(["label", lead.address, `crew.context=${list.length ? JSON.stringify(list) : ""}`]); } catch {}
    } else if (key) {
      if (list.length) this.local[key] = list; else delete this.local[key];
      this.saveLocal();
    }
    this.resolve(cx);
  }

  attach(items, cx) {
    const now = this.context();
    const list = [...now, ...items.filter((x) => x && !now.includes(x))];
    cx.spawn(async (cx) => this.setContext(list, cx));
  }

  detach(item, cx) {
    cx.spawn(async (cx) => this.setContext(this.context().filter((x) => x !== item), cx));
  }

  resolve(cx) {
    cx.spawn(async (cx) => {
      const lead = this.lead();
      const key = this.spaceKey();
      // Hand context attached before the Lead started over to it.
      if (lead && key && this.local[key]?.length && !lead.labels?.["crew.context"]) {
        const list = this.local[key];
        delete this.local[key];
        this.saveLocal();
        try { await hc(["label", lead.address, `crew.context=${JSON.stringify(list)}`]); } catch {}
      }
      let src = null;
      const ref = lead?.labels?.["crew.plan"];
      if (ref) src = { kind: isUrl(ref) ? "url" : "file", ref, via: "the Lead's plan" };
      else {
        const md = this.context().find((x) => !isUrl(x) && /\.(md|markdown|txt)$/i.test(x));
        if (md) src = { kind: "file", ref: md, via: "your plan file" };
      }
      const srcKey = JSON.stringify(src);
      if (srcKey !== this.key) {
        this.key = srcKey;
        this.source = src;
        this.text = null;
        this.error = null;
        this.watch?.cancel();
        this.watch = null;
        if (src?.kind === "file") this.follow(src.ref, cx);
      }
      cx.notify();
    });
  }

  follow(path, cx) {
    const read = async (cx) => {
      const text = await readTextFile(path).catch((e) => { this.error = String(e); return null; });
      if (this.source?.ref !== path) return false;
      this.text = text;
      if (text === null && !this.error) this.error = "File not found";
      cx.notify();
      return true;
    };
    cx.spawn(async (cx) => {
      if (!(await read(cx))) return;
      for (;;) {
        const w = watchFolder(dirName(path));
        this.watch = w;
        const changed = await w;
        if (this.source?.ref !== path || !changed.length) return;
        if (changed.some((c) => c === path || c === dirName(path))) await read(cx);
      }
    });
  }

  button(id, text, t, onClick) {
    return div().id(`plan-${id}`).flex_none().px(8).py(2).rounded(5).text_size(11.5)
      .text_color(t.muted).border(1).border_color(t.border)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => onClick(cx)).child(text);
  }

  chip(item, t) {
    return h_flex().id(`ctx-${item}`).h(22).pl(8).pr(4).gap(4).flex_none().items_center().rounded(6)
      .border(1).border_color(t.border).text_size(11.5).text_color(t.muted).tooltip(item)
      .child(div().max_w(220).truncate().child(isUrl(item) ? shortUrl(item) : baseName(item)))
      .child(div().id(`ctx-x-${item}`).px(4).rounded(4).text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => { cx.stop_propagation(); this.detach(item, cx); }).child("×"));
  }

  render(_cx) {
    const t = theme();
    const src = this.source;
    const lead = this.lead();
    const title = src ? (src.kind === "url" ? shortUrl(src.ref) : baseName(src.ref)) : null;
    const prog = this.text ? progress(this.text) : { done: 0, total: 0 };
    const ctx = this.context();

    const header = h_flex().h(40).px(14).flex_none().items_center().gap(8).border_b(1).border_color(t.border)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child("Task Plan"))
      .when(Boolean(title), (el) => el.child(div().text_size(12).text_color(t.muted).truncate().child(title)))
      .when(Boolean(src), (el) => el.child(div().text_size(11).text_color(t.dim).flex_none().child(`· ${src.via}`)))
      .child(div().flex_1())
      .when(prog.total > 0, (el) => el
        .child(div().w(80).h(5).rounded_full().bg(t.raised).child(
          div().h_full().rounded_full().bg(t.done).w(Math.round(80 * prog.done / prog.total))))
        .child(div().text_size(11.5).text_color(t.muted).child(`${prog.done}/${prog.total}`)))
      .child(this.button("attach", "Attach file…", t, (cx) => cx.spawn(async (cx) => {
        const files = await pickFiles({ prompt: "Attach to the task" });
        if (files?.length) this.attach(files, cx);
      })));

    const contextRow = v_flex().px(14).py(8).gap(6).flex_none().border_b(1).border_color(t.border)
      .child(h_flex().gap(6).items_center().flex_wrap()
        .child(div().text_size(11.5).text_color(t.dim).flex_none()
          .child(ctx.length ? `Context for the Lead${lead ? "" : " (handed over when it starts)"}:` : "Context for the Lead: none yet"))
        .children(ctx.map((x) => this.chip(x, t))))
      .child(div().id("plan-url").h(26).px(8).flex().items_center().rounded(6).border(1).border_color(t.border)
        .cursor_text().on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .child(Input.new(this.url).h_full().w_full().text_size(11.5).text_color(t.foreground)));

    let body;
    if (!src) {
      body = v_flex().gap(8).p(16).text_size(12.5).text_color(t.dim)
        .child(div().child("No plan yet."))
        .child(div().text_size(11.5).child("Run /team in the lead chat: its plan shows here once written, and its checklist fills in as the crew reports."))
        .child(div().text_size(11.5).child("Have your own plan or spec? Attach it (or drop it here) and add reference URLs above: the Lead reads them as context and shares them with the agents."));
    } else if (src.kind === "url") {
      body = v_flex().gap(10).p(16)
        .child(div().text_size(12.5).text_color(t.muted).child("This plan lives outside Herdr."))
        .child(TextView.markdown("plan-link", `**[Open plan ↗](${src.ref})**\n\n\`${src.ref}\``).selectable(true));
    } else if (this.text !== null) {
      body = div().px(16).py(10).child(TextView.markdown("plan-md", this.text).selectable(true));
    } else {
      body = div().p(16).text_size(12.5).text_color(this.error ? t.blocked : t.dim)
        .child(this.error ? `${this.error}: ${src.ref}` : "Loading…");
    }

    return v_flex().id("plan-root").size_full().bg(t.background)
      .on_drop((e, cx) => { if (e.paths?.length) this.attach(e.paths, cx); })
      .child(header)
      .child(contextRow)
      .child(div().id("plan-scroll").flex_1().overflow_y_scrollbar().child(body));
  }

  close() { this.watch?.cancel(); }
}
