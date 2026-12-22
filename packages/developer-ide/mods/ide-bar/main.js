// The Developer IDE's top bar, and what sets the IDE up for an agent.
//
// Another layout (the Crew Board) opens the IDE for an agent by leaving a request in shared state
// and switching to this layout:
//   developer-ide.open  { terminal, back: { layout, space, tab }, at }
// The bar takes it once: it shows the agent's tab (a tab of its own first, if it has none) and,
// the first time, lays that tab out for work: the editor (`file-editor`) on the left, the agent's
// chat on the right and a shell under the editor, in the agent's folder. The editor opens the
// first changed file there, else the README. Later visits find the tab as it was left.
//
// props.part "side-tabs": the strip over the sidebar's stack (props.stack): Explorer, Search, Git.
//
// The Lead (the Crew Board's "IDE" button sends `mode: "lead"`) is laid out the same way, in its own
// tab. Back on the Crew Board that tab's chat pane is zoomed, so the board's chat column shows only
// the Lead; arriving here unzooms it. What the IDE was opened for is kept in shared
// `developer-ide.current` { terminal, mode }.
//
// "← Crew Board" (or the command `ide-bar.back`) goes back: to the layout, space and tab the
// request came from, else to the agent-crew-board layout.
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, terminals, spaces, focused, exec, theme, run, shared, setShared, nextCommand, checking, layouts, layout, props } from "herdr";

const MOD = "ide-bar";
const ASK = "developer-ide.open", BACK = "developer-ide.back", CURRENT = "developer-ide.current";
const EDITOR = "file-editor";
const FRESH = 15000;
const HOME = "agent-crew-board";
const ROLE_COLORS = {
  implementer: "#3b82f6", tester: "#22a55e", architect: "#06b6d4", lead: "#f59e0b",
  "performance-tester": "#ec4899", "code-reviewer": "#a855f7", "security-reviewer": "#e5484d",
};
const SIDE = [{ id: "files", label: "Explorer" }, { id: "search", label: "Search" }, { id: "changes", label: "Git" }];
const findNode = (n, id) => { if (!n || typeof n !== "object") return null; if (n.id === id) return n; for (const c of n.children ?? []) { const m = findNode(c, id); if (m) return m; } return null; };
const title = (s) => s.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const sleep = (cx, ms) => cx.sleep(ms);

async function until(cx, find, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const v = find();
    if (v) return v;
    await sleep(cx, 50);
  }
  return null;
}

export default class IdeBar extends View {
  init(_props, cx) {
    this.part = props()?.part ?? "bar";
    this.seen = 0;
    this.busy = false;
    if (checking() || this.part !== "bar") return;
    cx.spawn(async (cx) => {
      for (;;) {
        if ((await nextCommand()) === "back") this.back();
        cx.notify();
      }
    });
  }

  // ---- Opening ----

  take(cx) {
    const a = shared(ASK);
    if (!a?.at || a.at === this.seen || this.busy) return;
    this.seen = a.at;
    setShared(ASK, null);
    if (Date.now() - a.at > FRESH || !a.terminal) return;
    if (a.back) setShared(BACK, a.back);
    setShared(CURRENT, { terminal: a.terminal, mode: a.mode === "lead" ? "lead" : "agent" });
    this.busy = true;
    cx.spawn(async (cx) => {
      try { await this.arrange(cx, a.terminal); } catch {}
      this.busy = false;
      cx.notify();
    });
  }

  async arrange(cx, terminal) {
    const term = terminals().find((x) => x.address === terminal);
    if (!term) return;
    let pane = panes().find((p) => p.terminal === terminal);
    if (!pane) {
      if (term.state !== "live") return;
      run("terminal.keep", { terminal, place: "tab" });
      pane = await until(cx, () => panes().find((p) => p.terminal === terminal));
      if (!pane) return;
    }
    const space = spaces().find((s) => (s.tabs ?? []).some((t) => t.id === pane.tab));
    if (space && !space.active) run("space.select", { id: space.id });
    run("tab.select", { id: pane.tab });
    const tab = pane.tab;
    // The Crew Board zooms the chat pane of a tab laid out here: show the whole tab again.
    const zoomed = panes().find((p) => p.tab === tab && p.zoomed);
    if (zoomed) run("pane.zoom", { pane: zoomed.pane });
    const cwd = term.labels?.["crew.worktree"] ?? pane.cwd ?? term.cwd ?? space?.folder ?? null;
    const editor = panes().find((p) => p.tab === tab && p.mod === EDITOR);
    if (editor) { await this.settle(cx, tab, editor, cwd, pane); return; }

    // First visit: editor | agent, shell under the editor.
    const on = space?.machine ?? null;
    const file = cwd ? await this.firstFile(cwd, on) : null;
    if (file) setShared(`${EDITOR}.open`, { tab, path: file, on, at: Date.now() });
    run("pane.split", { pane: pane.pane, direction: "right", mod: EDITOR, props: { tab } });
    const ed = await until(cx, () => panes().find((p) => p.tab === tab && p.mod === EDITOR));
    if (!ed) return;
    run("pane.swap", { pane: pane.pane, target: ed.pane });
    const shell = ["/bin/sh", "-c", 'cd -- "$1" 2>/dev/null; exec "${SHELL:-/bin/zsh}" -l', "sh", cwd ?? "."];
    const before = new Set(panes().filter((p) => p.tab === tab).map((p) => p.pane));
    run("pane.split", { pane: ed.pane, direction: "down", argv: shell });
    const sh = await until(cx, () => panes().find((p) => p.tab === tab && !before.has(p.pane)));
    if (sh) run("pane.resize", { pane: sh.pane, direction: "down", px: 120 });
    await this.settle(cx, tab, ed, cwd, pane);
  }

  // The Files and Search panels follow the terminal focused last in the tab, and keep its folder
  // while the editor has the keyboard. So a terminal of this tab that is in the agent's folder
  // (`want`) has the keyboard a moment before the editor takes it. The new shell starts in the
  // space's folder and only then `cd`s there (pane.split takes no folder): wait for one that has
  // arrived, up to 3 s, else use the agent's own pane, never just the first terminal.
  async settle(cx, tab, editor, want, agentPane) {
    const inWant = (p) => p.tab === tab && p.terminal && p.cwd && want && (p.cwd === want || p.cwd.startsWith(want.replace(/\/$/, "") + "/"));
    const term = (want && await until(cx, () => panes().find(inWant), 60))
      ?? panes().find((p) => p.pane === agentPane?.pane && p.cwd)
      ?? panes().find((p) => p.tab === tab && p.terminal && p.cwd);
    if (term) { run("pane.focus", { pane: term.pane }); await sleep(cx, 300); }
    run("pane.focus", { pane: editor.pane });
  }

  // The first file changed in the agent's folder, else its README: absolute, or null.
  async firstFile(cwd, on) {
    try {
      const r = await exec("sh", ["-c", 'cd -- "$1" || exit 1; top=$(git rev-parse --show-toplevel 2>/dev/null) || top=$PWD; f=$(git -C "$top" diff --name-only HEAD 2>/dev/null | head -n 1); [ -z "$f" ] && f=$(git -C "$top" ls-files --others --exclude-standard 2>/dev/null | head -n 1); [ -z "$f" ] && for r in README.md README readme.md; do [ -f "$top/$r" ] && f=$r && break; done; [ -n "$f" ] && [ -f "$top/$f" ] && printf "%s/%s" "$top" "$f"', "sh", cwd], { on, timeout: 5000 });
      return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
    } catch { return null; }
  }

  // ---- Back ----

  back() {
    const b = shared(BACK);
    const names = layouts();
    const to = b?.layout && b.layout !== "developer-ide" && names.includes(b.layout) ? b.layout : names.includes(HOME) ? HOME : "main";
    run("layout.switch", { name: to });
    if (b?.space && spaces().some((s) => s.id === b.space)) run("space.select", { id: b.space });
    if (b?.tab && spaces().some((s) => (s.tabs ?? []).some((t) => t.id === b.tab))) run("tab.select", { id: b.tab });
  }

  // ---- Drawing ----

  sideTabs() {
    const t = theme(), stack = props()?.stack;
    const node = findNode(layout(), stack);
    const active = node?.active ?? SIDE[0].id;
    return h_flex().id("ide-side-tabs").size_full().px(8).gap(2).items_center().bg(t.background).border_b(1).border_color(t.border)
      .children(SIDE.map((x) => {
        const on = x.id === active;
        return h_flex().id(`ide-tab-${x.id}`).h(26).px(9).items_center().rounded(6).cursor_pointer().text_size(12)
          .text_color(on ? t.foreground : t.muted).when(on, (el) => el.bg(t.selected).font_medium())
          .when(!on, (el) => el.hover((s) => s.bg(t.hover)))
          .on_click((_e, cx) => { cx.stop_propagation(); run("layout.select", { stack, child: x.id }); cx.notify(); })
          .child(x.label);
      }));
  }

  render(cx) {
    if (this.part === "side-tabs") return this.sideTabs();
    if (!checking()) this.take(cx);
    const t = theme(), f = focused();
    const tab = f?.tab ?? null;
    const here = panes().filter((p) => p.tab === tab);
    const labelled = (p) => { const l = terminals().find((x) => x.address === p.terminal)?.labels ?? {}; return Boolean(l["crew.role"] || l["crew.lead"]); };
    const agentPane = here.find((p) => p.terminal && labelled(p)) ?? here.find((p) => p.status);
    const term = agentPane ? terminals().find((x) => x.address === agentPane.terminal) : null;
    const cur = shared(CURRENT);
    const role = term?.labels?.["crew.role"] ?? (term?.labels?.["crew.lead"] || (cur?.mode === "lead" && here.some((p) => p.terminal === cur.terminal)) ? "lead" : null);
    const task = term?.labels?.["crew.task"] ?? null;
    const branch = agentPane?.branch ?? here.find((p) => p.branch)?.branch ?? null;
    const color = (role && ROLE_COLORS[role]) || t.accent;
    const chip = (text, c) => div().h(20).px(7).flex().items_center().rounded(5).text_size(11.5).text_color(c ?? t.muted).bg(t.surface ?? t.raised).child(text);
    return h_flex().id(MOD).size_full().pl(84).pr(10).gap(8).items_center().bg(t.chrome ?? t.background).text_size(12.5)
      .child(h_flex().id("ide-back").h(26).px(9).gap(6).items_center().rounded(6).cursor_pointer()
        .border(1).border_color(t.border).text_color(t.foreground)
        .hover((s) => s.bg(t.hover).border_color(t.accent))
        .tooltip("Back to the Crew Board")
        .on_click((_e, cx) => { cx.stop_propagation(); this.back(); })
        .child(svg(`mods/${MOD}/arrow-left.svg`).size(13).flex_none().text_color(t.muted))
        .child(div().font_medium().child("Crew Board")))
      .child(div().w(1).h(18).bg(t.border))
      .child(div().font_semibold().text_color(t.foreground).child("Developer IDE"))
      .when(Boolean(role), (el) => el.child(h_flex().gap(6).items_center()
        .child(div().size(8).rounded_full().bg(color))
        .child(div().text_color(t.foreground).child(title(role)))))
      .when(Boolean(task), (el) => el.child(chip(task)))
      .when(Boolean(branch), (el) => el.child(h_flex().gap(4).items_center()
        .child(svg(`mods/${MOD}/branch.svg`).size(12).flex_none().text_color(t.dim))
        .child(div().text_size(11.5).text_color(t.dim).truncate().child(branch))))
      .child(div().flex_1())
      .when(this.busy, (el) => el.child(div().text_size(11.5).text_color(t.dim).child("Setting up…")));
  }
}
