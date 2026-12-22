// Crew Board: the agents the /team skill's Lead started for its task, as a Kanban.
//
// The Lead is a terminal in this space's panes (the lead chat). The skill's scripts/herdr-crew.py
// labels it and its agents; this board only reads those labels and hc's terminal list:
//   Lead:  crew.lead=1, crew.task, crew.roster=<role,role,...> (the provisioned crew), crew.state
//   Agent: crew.role, crew.task, crew.model, crew.state=done|working
// Lanes:
//   Not started  a role on the roster with no agent yet, or an agent that hasn't taken a turn
//   Working      an agent that is busy, waiting for you, or has worked and isn't marked done
//   Done         marked done by the Lead (crew.state=done), or exited
// Roles not on the roster never show. A Lead that handed its task to a new space shows that task as
// one card; click it to go there.
//
// props.part:
//   "board"     the Kanban
//   "terminal"  the bar over this space's shell (the {agent: "focused"} block under it)
//   "bar"       the window's top bar, with the "Developer IDE" button
// Command crew-board.open-ide: the focused Implementer or Tester in the Developer IDE layout.
// The top bar's "Developer IDE" button (command crew-board.open-lead-ide): the Developer IDE with this space's Lead as its chat.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { terminals, panes, spaces, machines, focused, nextCommand, theme, run, hc, props, checking, window, layouts, shared, setShared, notify } from "herdr";
import { roleOf, modelOf } from "./roles.js";

const LANES = [
  { id: "todo", title: "Not Started" },
  { id: "working", title: "Working" },
  { id: "done", title: "Done" },
];
const IDE = "developer-ide", IDE_ROLES = new Set(["implementer", "tester"]);
const SHELLS = new Set(["bash", "zsh", "fish", "sh", "dash", "ksh", "nu", "pwsh", "powershell", "xonsh"]);
const quote = (p) => "'" + p.replace(/'/g, "'\\''") + "'";
const statusWord = (t) => (typeof t.status === "string" ? t.status : t.status?.state) ?? (t.state === "live" ? null : "exited");
const statusMsg = (t) => t.report?.msg ?? t.status?.msg ?? null;
const activeSpace = () => spaces().find((x) => x.active) ?? null;

function age(ms) {
  if (!ms) return "";
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The space's leads (pane terminals not started by another terminal of this space) and everything
// they started. `finished`: exited terminals, which Herdr's list leaves out.
function crew(finished = []) {
  const live = terminals();
  const seen = new Set(live.map((t) => t.address));
  const all = [...live, ...finished.filter((t) => !seen.has(t.address))];
  const tabIds = new Set((activeSpace()?.tabs ?? []).map((x) => x.id));
  const byAddr = new Map(all.map((t) => [t.address, t]));
  const inPanes = new Set(panes().filter((p) => tabIds.has(p.tab) && p.terminal).map((p) => p.terminal));
  const startedHere = (addr) => {
    for (let p = byAddr.get(addr)?.parent, g = 0; p && g++ < 16; p = byAddr.get(p)?.parent) if (inPanes.has(p)) return true;
    return false;
  };
  const leads = [...inPanes].filter((a) => !startedHere(a)).map((a) => byAddr.get(a)).filter(Boolean);
  const leadSet = new Set(leads.map((t) => t.address));
  const out = [];
  const add = (parent) => {
    for (const t of all) {
      if (t.parent !== parent || leadSet.has(t.address)) continue;
      out.push(t);
      add(t.address);
    }
  };
  for (const l of leads) add(l.address);
  return { leads, members: out, byAddr };
}

function agentLane(t) {
  const l = t.labels ?? {};
  if (t.state !== "live" || l["crew.state"] === "done") return "done";
  if (l["crew.state"] === "working") return "working";
  const s = statusWord(t);
  if (s === "working" || s === "blocked" || (t.turn ?? 0) > 0) return "working";
  return "todo";
}

function taskLane(lead, helpers) {
  if (lead.state !== "live" || lead.labels?.["crew.state"] === "done") return "done";
  if ((lead.turn ?? 0) > 0 || helpers.length) return "working";
  return "todo";
}

function mark(t, status) {
  const slot = h_flex().w(14).h(14).flex_none().items_center().justify_center();
  if (status === "working") return slot.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900));
  const dot = div().size(8).rounded_full();
  if (status === "blocked") return slot.child(dot.bg(t.blocked));
  if (status === "done") return slot.child(dot.bg(t.done));
  if (status === "idle") return slot.child(dot.border(1.5).border_color(t.idle ?? t.dim));
  return slot.child(dot.bg(t.dim));
}

function programIcon(program, t) {
  if (!program?.icon) return null;
  return program.tint ? svg(program.icon).size(12).flex_none().text_color(t.muted) : image(program.icon).size(12).flex_none();
}

function roleTile(role, t, size = 22) {
  const color = role.color ?? t.accent;
  return h_flex().size(size).flex_none().items_center().justify_center().rounded(7)
    .bg(color + "26").border(1).border_color(color + "55")
    .child(svg(role.icon).size(Math.round(size * 0.58)).text_color(color));
}

// Where this space's agents work: the Lead's worktree, else the shown tab's pane, else the space's folder.
function agentFolder(space) {
  const tabIds = new Set((space.tabs ?? []).map((x) => x.id));
  const shownTab = (space.tabs ?? []).find((x) => x.active)?.id;
  const inSpace = panes().filter((x) => tabIds.has(x.tab) && x.terminal);
  const ordered = [...inSpace.filter((x) => x.tab === shownTab && x.focused), ...inSpace.filter((x) => x.tab === shownTab), ...inSpace];
  const byAddr = new Map(terminals().map((x) => [x.address, x]));
  const l = (x) => byAddr.get(x.terminal)?.labels ?? {};
  return ordered.map((x) => l(x)["crew.worktree"] ?? l(x)["crew.cwd"]).find(Boolean)
    ?? ordered.find((x) => x.cwd)?.cwd ?? space.folder ?? null;
}

export default class CrewBoard extends View {
  init(_props, cx) {
    this.part = props()?.part ?? "board";
    this.finished = [];
    this.details = {};
    if (checking()) return;
    if (this.part === "bar") {
      cx.spawn(async (cx) => {
        for (;;) {
          const c = await nextCommand();
          if (c === "open-ide") this.openFocused();
          else if (c === "open-lead-ide") this.openLeadIde();
          cx.notify();
        }
      });
      cx.timer.every(4000, (cx) => cx.notify());
      return;
    }
    if (this.part === "terminal") {
      cx.timer.every(60000, () => this.sweepShells());
      // Commands (keys.json or `herdr-app do`): crew-board.to-agent-folder
      cx.spawn(async (cx) => {
        for (;;) {
          const c = await nextCommand();
          if (c === "to-agent-folder") this.toAgentFolder(cx);
          else if (c === "open-ide") this.openFocused();
          cx.notify();
        }
      });
      return;
    }
    // Command: crew-board.open-ide, the focused agent in the Developer IDE.
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "open-ide") this.openFocused();
        else if (c === "open-lead-ide") this.openLeadIde();
      }
    });
    const poll = (cx) => cx.spawn(async (cx) => {
      try {
        const r = await hc(["ls", "--all", "--json"]);
        const ended = (JSON.parse(r.stdout).terminals ?? []).filter((x) => x.state !== "live" && x.parent);
        for (const x of ended) {
          if (this.details[x.address]) continue;
          try { this.details[x.address] = JSON.parse((await hc(["get", x.address, "--json"])).stdout); } catch { this.details[x.address] = x; }
        }
        this.finished = ended.map((x) => ({ ...this.details[x.address], ...x, labels: this.details[x.address]?.labels ?? x.labels }));
        cx.notify();
      } catch {}
    });
    poll(cx);
    cx.timer.every(4000, (cx) => { if (window()?.visible) poll(cx); });
    cx.timer.every(60000, (cx) => cx.notify()); // ages
  }

  render(cx) {
    if (this.part === "bar") return this.renderBar();
    return this.part === "terminal" ? this.renderTerminalBar(cx) : this.renderBoard();
  }

  openLeadIde() {
    const l = this.leadFor(crew(this.finished).leads);
    if (l) this.openIde(l, "lead");
    else notify("No Lead chat to open in the Developer IDE");
  }

  // ---- Top bar ----
  // The window's 40 px bar, laid out like the Developer IDE's: past the traffic lights, a bordered
  // "Developer IDE" button (the Lead as the IDE's chat, Cmd+Alt+L), a divider, then "Crew Board".

  renderBar() {
    const t = theme();
    const ide = layouts().includes(IDE);
    const lead = ide ? this.leadFor(crew([]).leads) : null;
    const task = lead?.labels?.["crew.task"] ?? null;
    return h_flex().id("crew-bar").size_full().pl(84).pr(10).gap(8).items_center().bg(t.chrome ?? t.background).text_size(12.5)
      .when(ide, (el) => el.child(h_flex().id("crew-open-ide").h(26).px(9).gap(6).items_center().rounded(6)
        .border(1).border_color(t.border).text_color(lead ? t.foreground : t.dim)
        .when(Boolean(lead), (b) => b.cursor_pointer().hover((s) => s.bg(t.hover).border_color(t.accent))
          .on_click((_e, cx) => { cx.stop_propagation(); this.openIde(lead, "lead"); }))
        .tooltip(lead ? "Open the Developer IDE, with the Lead as its chat (Cmd+Alt+L)" : "No Lead chat in this space yet")
        .child(svg("mods/crew-board/ide.svg").size(13).flex_none().text_color(t.muted))
        .child(div().font_medium().child("Developer IDE")))
        .child(div().w(1).h(18).bg(t.border)))
      .child(div().font_semibold().text_color(t.foreground).child("Crew Board"))
      .when(Boolean(task), (el) => el.child(div().h(20).px(7).flex().items_center().rounded(5).text_size(11.5)
        .text_color(t.muted).bg(t.surface ?? t.raised).child(task)))
      .child(div().flex_1());
  }

  // ---- Board ----

  renderBoard() {
    if (!checking()) this.zoomChat();
    const t = theme();
    const { leads, members, byAddr } = crew(this.finished);
    // Handed-off tasks: a member that is itself a Lead; its own agents fold into its card.
    const tasks = new Map(members.filter((m) => m.labels?.["crew.lead"]).map((m) => [m.address, { t: m, helpers: [] }]));
    const agents = [];
    for (const m of members) {
      if (tasks.has(m.address)) continue;
      let owner = null;
      for (let p = m.parent, g = 0; p && g++ < 16; p = byAddr.get(p)?.parent) if (tasks.has(p)) { owner = p; break; }
      if (owner) tasks.get(owner).helpers.push(m); else agents.push(m);
    }
    // The provisioned crew: the roster on this space's Lead(s). Roles with no agent yet wait in Not Started.
    // A task this space handed off has its crew in its own space: its roster doesn't wait here.
    const handedOff = new Set([...tasks.values()].map((k) => k.t.labels?.["crew.task"]).filter(Boolean));
    const roster = [...new Set(leads.filter((l) => !handedOff.has(l.labels?.["crew.task"]))
      .flatMap((l) => (l.labels?.["crew.roster"] ?? "").split(",").map((s) => s.trim()).filter(Boolean)))];
    const taken = new Set(agents.map((a) => a.labels?.["crew.role"]).filter(Boolean));
    const waiting = roster.filter((r) => !taken.has(r));
    const task = leads.map((l) => l.labels?.["crew.task"]).find(Boolean);

    const byLane = Object.fromEntries(LANES.map((l) => [l.id, []]));
    for (const a of agents) byLane[agentLane(a)].push({ kind: "agent", t: a });
    for (const k of tasks.values()) byLane[taskLane(k.t, k.helpers)].push({ kind: "task", ...k });
    for (const l of LANES) byLane[l.id].sort((a, b) => (b.t.status_ms ?? b.t.created_ms ?? 0) - (a.t.status_ms ?? a.t.created_ms ?? 0));
    for (const r of waiting) byLane.todo.push({ kind: "role", role: r });
    const blocked = agents.filter((a) => a.state === "live" && statusWord(a) === "blocked").length;
    const shown = panes().find((p) => p.focused)?.terminal;

    const header = h_flex().h(40).px(14).flex_none().items_center().gap(8)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child("Crew Board"))
      .when(Boolean(task), (el) => el.child(div().text_size(12).text_color(t.muted).child(task)))
      .child(div().text_size(12).text_color(t.dim).child(
        roster.length || agents.length ? `${agents.length}/${Math.max(roster.length, agents.length)} started` : tasks.size ? `${tasks.size} task${tasks.size === 1 ? "" : "s"}` : ""))
      .child(div().flex_1())
      .when(blocked > 0, (el) => el.child(div().px(6).h(18).flex().items_center().rounded(5).bg(t.blocked + "26")
        .text_color(t.blocked).text_size(10.5).font_semibold().child(`${blocked} need${blocked === 1 ? "s" : ""} you`)))


    const empty = !agents.length && !tasks.size && !roster.length;
    const lane = (l) => {
      const cards = byLane[l.id];
      const tint = l.id === "working" ? t.working : l.id === "done" ? t.done : t.dim;
      return v_flex().id(`lane-${l.id}`).flex_1().min_w(0).h_full().rounded(9)
        .bg(t.chrome ?? t.surface).border(1).border_color(t.border).p(8).gap(8)
        .child(h_flex().h(22).px(4).gap(7).items_center().flex_none()
          .child(div().size(8).rounded_full().bg(tint))
          .child(div().text_size(12).font_semibold().text_color(t.foreground).child(l.title))
          .child(div().text_size(11.5).text_color(t.dim).child(`${cards.length}`)))
        .child(div().h(2).flex_none().rounded(1).bg(tint).opacity(0.6))
        .child(v_flex().id(`lane-${l.id}-cards`).flex_1().min_h(0).gap(6).overflow_y_scrollbar()
          .children(cards.length ? cards.map((c) => c.kind === "role" ? this.roleCard(c.role, t)
              : c.kind === "task" ? this.taskCard(c.t, c.helpers, t) : this.agentCard(c.t, c.t.address === shown, t))
            : [this.laneEmpty(l.id, empty, t)]));
    };

    return v_flex().id("crew-board").size_full().bg(t.background).text_size(12.5)
      .child(header)
      .child(h_flex().flex_1().min_h(0).px(10).pb(10).gap(10).children(LANES.map(lane)));
  }

  open(term) {
    if (this.openIde(term)) return;
    const pane = panes().find((p) => p.terminal === term.address);
    if (pane) {
      const home = spaces().find((x) => (x.tabs ?? []).some((tb) => tb.id === pane.tab));
      if (home && !home.active) run("space.select", { id: home.id });
      run("tab.select", { id: pane.tab });
    } else if (term.state === "live") run("terminal.keep", { terminal: term.address, place: "tab" });
  }

  // An Implementer or Tester opens in the Developer IDE layout (assadf/herdr's developer-ide), when
  // it is installed: its ide-bar takes the request, shows the agent's tab with an editor, and its
  // "← Crew Board" comes back here, to this space and tab.
  openIde(term, mode = "agent") {
    if (mode !== "lead" && !IDE_ROLES.has(term.labels?.["crew.role"])) return false;
    if (term.state !== "live" || !layouts().includes(IDE)) return false;
    const space = activeSpace();
    const back = { layout: shared("layout") ?? "agent-crew-board", space: space?.id ?? null, tab: (space?.tabs ?? []).find((x) => x.active)?.id ?? null };
    setShared("developer-ide.open", { terminal: term.address, mode, back, at: Date.now() });
    run("layout.switch", { name: IDE });
    return true;
  }

  // This space's Lead: the one the /team skill labelled, else the agent in the chat the board sits
  // beside (the shown tab), else the first live Lead.
  leadFor(leads) {
    const live = leads.filter((l) => l.state === "live");
    const labelled = live.find((l) => l.labels?.["crew.lead"]);
    if (labelled) return labelled;
    const tab = (activeSpace()?.tabs ?? []).find((x) => x.active);
    const here = tab ? panes().filter((p) => p.tab === tab.id && p.terminal) : [];
    const p = here.find((x) => x.status) ?? here.find((x) => x.focused) ?? here[0];
    const t = p && terminals().find((x) => x.address === p.terminal);
    return t?.state === "live" ? t : live[0] ?? null;
  }

  // A tab the Developer IDE laid out (an editor beside the chat) shows here as its chat alone:
  // the agent's pane is zoomed, once a tab while the board is up. The IDE unzooms it.
  zoomChat(cx) {
    const tab = (activeSpace()?.tabs ?? []).find((x) => x.active)?.id;
    if (!tab || this.zoomedTabs?.has(tab)) return;
    const here = panes().filter((p) => p.tab === tab);
    if (!here.some((p) => p.mod === "file-editor") || here.some((p) => p.zoomed)) return;
    const byAddr = (a) => terminals().find((x) => x.address === a);
    const chat = here.find((p) => p.terminal && (byAddr(p.terminal)?.labels?.["crew.role"] || byAddr(p.terminal)?.labels?.["crew.lead"]))
      ?? here.find((p) => p.terminal && p.status);
    if (!chat) return;
    (this.zoomedTabs ??= new Set()).add(tab);
    run("pane.zoom", { pane: chat.pane });
  }

  // The agent the agent block shows, else the focused pane's: in the IDE, if it is an Implementer or Tester.
  // Both parts take the command; only one opens it (the request is the same for a moment).
  openFocused() {
    const f = focused(), byAddr = (a) => (a ? terminals().find((x) => x.address === a) : null);
    const pane = panes().find((p) => p.focused)?.terminal;
    const term = [f?.agent, f?.terminal, pane].map(byAddr).find((x) => x && IDE_ROLES.has(x.labels?.["crew.role"])) ?? byAddr(f?.agent);
    if (!term) return notify({ title: "No agent focused" });
    const last = shared("developer-ide.open");
    if (last?.terminal === term.address && Date.now() - last.at < 1000) return;
    if (!this.openIde(term)) notify({ title: "Not opened in the IDE", body: "Only an Implementer or Tester opens there, with the developer-ide layout installed." });
  }

  agentCard(term, selected, t) {
    const role = roleOf(term);
    const status = statusWord(term);
    const model = modelOf(term);
    const msg = statusMsg(term);
    const meta = [term.program?.name, model].filter(Boolean).join(" · ");
    const exited = term.state !== "live";
    const done = term.labels?.["crew.state"] === "done";
    const hasTab = panes().some((p) => p.terminal === term.address);
    return v_flex().id(`card-${term.address}`).gap(5).p(9).rounded(8).flex_none()
      .bg(t.background).border(1).border_color(selected ? t.accent : status === "blocked" ? t.blocked : t.border)
      .when(exited, (el) => el.opacity(0.65))
      .when(!exited || hasTab, (el) => el.hover((s) => s.border_color(t.accent)).on_click(() => this.open(term)))
      .tooltip(exited ? "Finished" : IDE_ROLES.has(term.labels?.["crew.role"]) && layouts().includes(IDE) ? "Open in the Developer IDE" : hasTab ? "Go to its tab" : "Open as a tab")
      .child(h_flex().gap(8).items_center()
        .child(roleTile(role, t))
        .child(v_flex().flex_1().min_w(0)
          .child(div().font_semibold().text_color(t.foreground).truncate().child(role.label))
          .when(Boolean(term.name), (el) => el.child(div().text_size(11).text_color(t.dim).truncate().child(term.name))))
        .child(v_flex().items_end().gap(2).flex_none()
          .child(mark(t, exited || done ? "done" : status))
          .child(div().text_size(10.5).text_color(t.dim).child(age(term.status_ms ?? term.created_ms)))))
      .child(h_flex().gap(5).items_center()
        .child(programIcon(term.program, t) ?? div())
        .child(div().text_size(11.5).text_color(t.muted).truncate().child(meta || term.address)))
      .when(Boolean(msg) || status === "blocked" || exited, (el) => el.child(
        div().text_size(11.5).truncate().text_color(status === "blocked" ? t.blocked : t.dim)
          .child(exited ? `Exited${term.exit_code != null ? ` (${term.exit_code})` : ""}` : msg ?? "Needs you")));
  }

  // A role on the roster that the Lead hasn't started yet.
  roleCard(name, t) {
    const role = roleOf({ labels: { "crew.role": name }, address: name });
    return v_flex().id(`role-${name}`).gap(5).p(9).rounded(8).flex_none()
      .border(1).border_dashed().border_color(t.border)
      .tooltip("Provisioned in the plan; the Lead hasn't started it yet")
      .child(h_flex().gap(8).items_center()
        .child(div().opacity(0.75).child(roleTile(role, t)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().font_semibold().text_color(t.muted).truncate().child(role.label))
          .child(div().text_size(11).text_color(t.dim).child("Waiting to start"))));
  }

  // A task the Lead handed to its own space: name, branch, its agents. Click: go to that space.
  taskCard(lead, helpers, t) {
    const l = lead.labels ?? {};
    const space = l["herdr.space"];
    const known = space && spaces().some((x) => x.id === space);
    const count = (lane) => helpers.filter((h) => agentLane(h) === lane).length;
    const blocked = helpers.filter((h) => h.state === "live" && statusWord(h) === "blocked").length + (statusWord(lead) === "blocked" ? 1 : 0);
    const parts = [helpers.length ? `${helpers.length} agent${helpers.length === 1 ? "" : "s"}` : "no agents yet",
      count("working") ? `${count("working")} working` : null, count("done") ? `${count("done")} done` : null].filter(Boolean).join(" · ");
    return v_flex().id(`task-${lead.address}`).gap(5).p(9).rounded(8).flex_none()
      .bg(t.background).border(1).border_color(blocked ? t.blocked : t.border)
      .when(lead.state !== "live", (el) => el.opacity(0.65))
      .when(Boolean(known), (el) => el.hover((s) => s.border_color(t.accent)).on_click(() => run("space.select", { id: space })))
      .tooltip(known ? `Go to task ${l["crew.task"]}` : "Its space is closed")
      .child(h_flex().gap(8).items_center()
        .child(roleTile(roleOf(lead), t))
        .child(v_flex().flex_1().min_w(0)
          .child(div().font_semibold().text_color(t.foreground).truncate().child(l["crew.task"] ?? lead.name ?? lead.address))
          .child(div().text_size(11).text_color(t.dim).truncate().child(l["crew.branch"] ?? "")))
        .child(div().text_size(10.5).text_color(t.dim).flex_none().child(age(lead.status_ms ?? lead.created_ms))))
      .child(div().text_size(11.5).text_color(blocked ? t.blocked : t.muted).truncate()
        .child(blocked ? `${blocked} need${blocked === 1 ? "s" : ""} you · ${parts}` : parts));
  }

  laneEmpty(id, empty, t) {
    const box = v_flex().gap(6).p(10).rounded(8).border(1).border_dashed().border_color(t.border)
      .text_size(11.5).text_color(t.dim);
    if (id === "todo" && empty) {
      return box
        .child(div().child("No crew yet. In the lead chat, run /team with your story or issue:"))
        .child(div().text_color(t.muted).child("/team owner/repo#123"))
        .child(div().child("The roles its plan provisions appear here, then move to Working and Done."));
    }
    return box.child(div().child(id === "working" ? "Nobody working" : id === "done" ? "Nothing finished yet" : "None waiting"));
  }

  // ---- Terminal bar: one shell per space ----
  // An hc terminal labelled crew.shell=<space id> (no herdr.space label, so it is never a tab),
  // started on first use in the agents' folder; shown in the {agent: "focused"} block under the bar.

  shellFor(space) {
    return space ? terminals().find((x) => x.labels?.["crew.shell"] === space.id && x.state === "live") ?? null : null;
  }

  showShell(cx) {
    const space = activeSpace();
    if (!space || checking()) return;
    cx.spawn(async (cx) => {
      let address = this.shellFor(space)?.address;
      if (!address) {
        if (this.starting === space.id) return;
        this.starting = space.id;
        try {
          const args = ["run", "--bg", "--keep", "--no-parent", "--label", `crew.shell=${space.id}`, "--json"];
          if (space.machine) args.push("--on", space.machine);
          const cwd = agentFolder(space);
          if (cwd) args.push("--cwd", cwd);
          address = JSON.parse((await hc(args)).stdout).address;
          for (let i = 0; i < 40 && !terminals().some((x) => x.address === address); i++) await cx.sleep(50);
        } catch { return; } finally { this.starting = null; }
      }
      run("agent.focus", { terminal: address });
    });
  }

  sweepShells() {
    if (machines().find((m) => m.name === null)?.layout !== "ready") return;
    const local = new Set(spaces().filter((x) => !x.machine).map((x) => x.id));
    for (const x of terminals()) {
      const id = x.labels?.["crew.shell"];
      if (id && x.state === "live" && !x.address.includes("/") && !local.has(id)) run("terminal.kill", { terminal: x.address });
    }
  }

  toAgentFolder(cx) {
    const space = activeSpace();
    const sh = space && this.shellFor(space);
    const there = space && agentFolder(space);
    if (!sh || !there || !SHELLS.has(sh.foreground?.name ?? sh.agent)) return;
    cx.spawn(async () => { try { await hc(["send", sh.address, ` cd -- ${quote(there)}`]); } catch {} });
  }

  renderTerminalBar(cx) {
    const t = theme();
    const space = activeSpace();
    const sh = this.shellFor(space);
    const shown = focused()?.agent;
    const want = `${space?.id}:${sh?.address ?? "none"}`;
    // Follow the space you're in; start its shell when it has none (or after `exit`).
    if (shown !== sh?.address && this.wanted !== want) { this.wanted = want; this.showShell(cx); }
    const here = sh?.foreground?.cwd ?? sh?.cwd ?? "";
    const there = space ? agentFolder(space) : null;
    const idle = sh && SHELLS.has(sh.foreground?.name ?? sh.agent);
    const can = Boolean(idle && there && there !== here);
    const tip = !there ? "No agent folder known" : !idle ? "The shell is busy" : there === here ? "Already in the agents' folder" : `Go to the agents' folder: ${there}`;
    return h_flex().id("crew-terminal-bar").size_full().px(10).gap(8).items_center()
      .bg(t.background).border_b(1).border_color(t.border).text_size(12)
      .child(div().font_semibold().text_color(t.foreground).flex_none().child("Terminal"))
      .child(div().flex_1().min_w(0).text_size(11.5).text_color(t.dim).truncate().child(sh ? here : "starting…"))
      .child(div().id("btn-to-agent").flex_none().p(3).rounded(5).tooltip(tip)
        .when(can, (el) => el.hover((st) => st.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); this.toAgentFolder(cx); }))
        .child(svg("mods/crew-board/to-agent.svg").size(13).text_color(can ? t.muted : t.border)));
  }
}
