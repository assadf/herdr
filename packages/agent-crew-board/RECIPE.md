# Agent Crew Board

A layout for leading a crew of coding agents on one story or issue. It works with the `/team` skill. The Lead's chat is on the right. In the middle are a Kanban of the agents the Lead provisioned (Not Started, Working, Done), and the plan with its checklist progress; a shell in the task's worktree is a "Terminal" tab beside the chat. Herdr's Spaces, Agents and Git Changes panels are on the left.

![Agent Crew Board](preview.png)

## What you see

- **Left sidebar** (380 px): Herdr's own panels:
  - Spaces: `sheet-side` with part `spaces`, weight 25
  - Agents: part `agents`, weight 32
  - Git Changes: `changes`, bare, weight 43
  - `sheet-side`'s top (46 px) and footer (32 px) parts around them
- **Top bar** (40 px, drags the window; crew-board part `bar`), laid out like the Developer IDE's bar: past the traffic lights (84 px in), a bordered "Developer IDE" button (26 px, `mods/crew-board/ide.svg`; greyed out until there's a Lead chat), a divider, "Crew Board" and the task chip. No tab strip runs across the board: the board and Task Plan are fixed panels, so no tab's × can close them.
- **Middle** (weight 58, at least 420 px):
  - **Crew Board** (weight 55).
    - **Header** (30 px, only while it has something to show): "3/5 started" (or "n tasks") and a `blocked` chip "n need(s) you" when an agent waits for you. "Crew Board" and the task are in the top bar, not here. Without the header the lanes get 10 px above them.
    - **Three lanes** side by side: Not Started (dot `dim`), Working (`working`), Done (`done`). Each lane is a rounded panel on `chrome` with its count and a 2 px rule in the lane's colour.
    - **Agent card**: the role's icon tile in its colour (Lead `#f59e0b`, Architect `#06b6d4`, Implementer `#3b82f6`, Tester `#22a55e`, Performance tester `#ec4899`, Code reviewer `#a855f7`, Security reviewer `#e5484d`), the role name, the terminal name, a status mark (spinner when working, `blocked` dot, `done` dot), age, and program · model.
    - **Waiting role**: a role the plan names that hasn't started is a dashed card, "Waiting to start".
  - **Task Plan** (weight 45): "Task Plan", where the plan came from, a progress bar with "2/5", "Attach file…", the context chips, a URL field ("Paste a reference URL and press Enter"), then the plan rendered as Markdown.
- **Right** (weight 42): Herdr's tab strip (`sheet-tabs`, 46 px, not resizable) over the shown tab: the Lead's chat, or the space's "Terminal" tab. The tabs belong to the chat column only: closing or adding a tab changes the chat, never the board. Panes have `sheet-pane` headers.
- A hidden `panel` stack holds Files and Changes.

## How it behaves

- **The board reads labels.** The skill's `scripts/herdr-crew.py` sets them; the board never writes them.
  - Lead: `crew.lead=1`, `crew.task`, `crew.roster=<role,…>`, `crew.plan`, `crew.context`, `crew.branch`, `crew.worktree`, `crew.state`
  - Agent: `crew.role`, `crew.task`, `crew.model`, `crew.state=done|working`
- **Who counts:**
  - Leads are the terminals in this space's panes that weren't started from this space.
  - The crew is their descendants. Exited terminals come from `hc ls --all` plus `hc get`, polled every 4 s while the window is visible.
  - Roles not on the roster never show.
- **Lanes:**
  - Not Started: a roster role with no agent yet, or an agent that hasn't taken a turn.
  - Working: busy, blocked, has taken a turn, or `crew.state=working`.
  - Done: `crew.state=done`, or exited.
- **Clicking a card:**
  - An agent card goes to the agent's tab (`tab.select`). If it has no tab, `terminal.keep {place: "tab"}` gives it one.
  - An Implementer or Tester card opens the Developer IDE instead, when the `developer-ide` layout is installed. It sets the shared value `developer-ide.open` = `{ terminal, back: { layout, space, tab }, at }` and runs `layout.switch`. The command `crew-board.open-ide` does the same for the focused agent.
  - The top bar's **Developer IDE** button (command `crew-board.open-lead-ide`, Cmd+Alt+L) opens the Developer IDE with this space's Lead as its chat. The Lead is the terminal labelled `crew.lead`, else the agent in the shown tab (the chat beside the board), else the first live Lead. It sends the same request with `mode: "lead"`.
  - A tab the IDE laid out (it has a `file-editor` pane) shows here as its chat alone. When the board shows such a tab, it zooms the agent's pane (`pane.zoom`) once per tab while the board is up, so the chat column shows just the Lead or agent. The IDE unzooms it.
  - A handed-off task (a crew member that is itself a Lead, with its own space) is one card. Clicking it selects that space.
- **Task Plan:**
  - The plan is the Lead's `crew.plan` (a file path or URL), else the first attached Markdown file. A plan file is watched and re-rendered when it changes.
  - Attach file…, a dropped file, or a URL plus Enter adds context. It is stored as JSON in the Lead's `crew.context` label. Before a Lead exists it is kept per space in localStorage, and handed over when one appears. × removes a chip.
- **Terminal tab:**
  - There is one shell per space, in a tab named "Terminal" beside the Lead's chat. When the board first shows a space with no crew shell in a tab, it runs `tab.new {name: "Terminal", space, folder, focus: false}`. The tab goes last and the Lead's tab stays shown. The folder is the Lead's `crew.worktree`, else the pane's folder.
  - Its terminal is labelled `crew.shell=<space id>`, so it never counts as a Lead. An older paneless crew shell (from before the tab) is ended.
  - Close the tab and it stays closed until the board starts again.
  - The command `crew-board.to-agent-folder` `cd`s it back to the agents' folder.
- `layouts/agent-crew-board.json`:
  - built on Herdr's shipped `main` layout
  - root: `"titlebar": "none"`, `"traffic_lights": [12, 14]`, a column: the 40 px top bar over the old row, preview `layouts/agent-crew-board.svg`
  - its options (pane gaps, sidebar button, space marks, helpers) are those of `main`
- `mods/crew-board/`: `main.js`; `roles.js` (role names and colours, `modelOf`); `roles/<role>.svg`; `ide.svg`. Props `part`: `"board"` or `"bar"`.
- `mods/task-plan/`: `main.js`.
- It uses these Herdr shipped mods: `sheet-side`, `sheet-tabs`, `sheet-pane`, `changes`, `files`.
- It uses the herdr functions `terminals`, `panes`, `spaces`, `machines`, `focused`, `hc` (`ls`, `get`, `run`, `send`, `label`), `readTextFile`, `watchFolder`, `pickFiles`, `shared` / `setShared`, `layouts`, `nextCommand` and `run`.
- It runs `hc` only. It reads the plan file and any attached text files. It writes nothing but labels, through `hc label`.
- The agents come from the `/team` skill ([assadf/agent-engineering-roles](https://github.com/assadf/agent-engineering-roles)), installed where your coding agent finds skills.

## Watch out

- A Lead's agents are its descendants in `hc`. An agent started some other way (not by the Lead, or with `--no-parent`) isn't on the board.
- A shell or other terminal in the space's panes with no parent counts as a Lead with no roster, and adds nothing.
- Start agents in a tab without stealing focus: `herdr-crew.py spawn` saves the shown tab and restores it after `terminal.keep`. Otherwise Task Plan loses its Lead.
- After a task is handed to its own space, the first space shows that task as one card. The roster of a handed-off task must not also wait as placeholders in the first space.
- The plan's progress counts Markdown checkboxes (`- [ ]` and `- [x]`).

## Done when

- `herdr-crew.py roster --task demo --plan plan.md implementer tester` on the Lead shows two "Waiting to start" cards.
- `spawn tester …` moves the Tester into Not Started. `state <t> working` moves it to Working, and `state <t> done` moves it to Done.
- Task Plan shows the plan with "n/m" progress. A URL added there comes back from `herdr-crew.py context`.
- The Terminal tab opens in the Lead's worktree.
- With the Developer IDE installed, an Implementer card opens it. The top bar's Developer IDE button opens it with the Lead's own tab laid out: the editor and a shell on the left, the Lead's chat on the right. Back on the board, the Lead's pane is zoomed and the chat column shows only the Lead.
- `herdr-app check` passes for `mods/crew-board` and `mods/task-plan`.
