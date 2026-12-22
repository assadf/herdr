# Developer IDE

A VS Code-like layout for working alongside one coding agent. It has an explorer, search and git on the left, an editor with a shell under it in the middle, the agent's chat on the right, and References along the bottom. The Agent Crew Board opens it when you click an Implementer or Tester card. "← Crew Board" takes you back to the space and tab you came from.

![Developer IDE](preview.png)

## What you see

- **Top bar** (40 px, `chrome`, drags the window, 84 px left inset for the macOS window buttons):
  - a bordered "← Crew Board" button
  - "Developer IDE" in semibold
  - the agent's role, with a dot in the role's colour (Implementer `#3b82f6`, Tester `#22a55e`)
  - its task as a chip
  - the git branch with a branch glyph
  - "Setting up…" on the right while the tab is being laid out
- **Left sidebar** (320 px, 200–700): a 34 px strip of three tabs (Explorer, Search, Git; the shown one is on `selected`) over a stack of `file-explorer`, `project-search` and `git-panel`.
- **Middle** (at least 480 px), top 72 %: the shown tab. Its panes are laid out on the first visit:
  - the editor (`file-editor`) on the left, with a shell under it in the agent's folder
  - the agent's own terminal (its chat) on the right
  - git diffs split into this tab when a change is clicked
- **Middle**, bottom 28 % (at least 110 px): the References panel (`file-reference`).

## How it behaves

1. The Crew Board opens the IDE for an agent by setting the shared value `developer-ide.open` = `{ terminal, back: { layout, space, tab }, at }`, then running `layout.switch {name: "developer-ide"}`.
2. The top bar (`ide-bar`) takes that request once, within 15 s:
   - It shows the agent's tab. If the agent has no tab, `terminal.keep {place: "tab"}` gives it one first.
   - If that tab has no editor yet, it lays the tab out:
     1. It sets `file-editor.open` to the first changed file in the agent's folder (`git diff --name-only HEAD`, then untracked files, then the README).
     2. It splits the agent pane to the right with `file-editor` and swaps the two panes.
     3. It splits the editor down with a login shell started in the agent's folder (`crew.worktree`, else the pane's cwd) and grows that shell by 120 px.
   - Before focusing the editor, it focuses a terminal of the tab for 250 ms, so Files and Search pick up the agent's folder.
   - A later visit finds the tab as it was left. A zoomed pane in the tab (the Crew Board zooms the chat) is unzoomed first.
   - With `mode: "lead"` (the Crew Board's IDE button), the agent is the Lead and the bar says "Lead". The Lead's own tab is laid out the same way. The request is kept in the shared value `developer-ide.current` = `{ terminal, mode }`.
3. "← Crew Board", the command `ide-bar.back` or Cmd+Alt+B switches back to `back.layout` (else `agent-crew-board`, else `main`) and selects `back.space` and `back.tab`.
4. On the Crew Board, Cmd+Alt+I (`crew-board.open-ide`) opens the focused Implementer or Tester the same way, and Cmd+Alt+L (`crew-board.open-lead-ide`, the board's IDE button) opens the Lead.

## Built from

- `layouts/developer-ide.json`:
  - a root column holding `ide-bar` (block), then `ide-body` (a row), then `search-keys` (a 0 px `project-search` with `{keys: true, show}`, so its shortcuts work)
  - `ide-body`: the `ide-side` column (`ide-side-tabs`, which is `ide-bar` with `{part: "side-tabs", stack: "ide-side-body"}`, over the stack `ide-side-body` of `files`, `search` and `changes`), then the `ide-center` column (`main` `{tab: "active"}`, then `refs`)
  - root: `"titlebar": "none"`, `"traffic_lights": [12, 14]`
- `mods/ide-bar/`: the bar and the side tabs. It uses `focused`, `panes`, `terminals`, `spaces`, `layout`, `layouts`, `shared`, `setShared`, `exec` (git, in the agent's folder), `run` (`terminal.keep`, `space.select`, `tab.select`, `pane.split`, `pane.swap`, `pane.resize`, `pane.focus`, `layout.switch`, `layout.select`) and `nextCommand`.
- It needs these mods:
  - **Herdr Power Tools** (stefanoginella/herdr-powertools): `file-explorer`, `project-search`, `git-panel`, `git-diff`, `file-editor`, and `sheet-pane` for pane headers
  - **References**: `packages/file-reference` in this repo
  - the agent-crew-board's `crew-board` mod, for the way in
- The agents and their labels (`crew.role`, `crew.task`, `crew.worktree`) come from the `/team` skill (assadf/agent-engineering-roles).

## Watch out

- A layout covers the whole window. While the IDE is shown, every space is seen through it.
- Files and Search follow the terminal focused last in the tab. If an editor is focused before any terminal of the tab, they stay on the last project. That is why focus passes through a terminal first.
- The editor and the diff belong to a tab (`props.tab`), so they live in the agent's tab, not in layout blocks. That keeps them across layout switches, and the Crew Board's own tab block shows the Lead's tab again after "back".
- An agent block (`{agent: "focused"}`) that shows a terminal also selects that terminal's tab. So the Lead's chat can't sit in an agent block beside another tab, and its own tab is laid out instead. A `{terminal}` block would need a `layout.set`, which rewrites the layout file.
- `pane.split` only goes right or down, and takes no folder. The new shell starts in the space's folder (where the space was made, often another project) and then `cd`s into the agent's. The Files panel keeps the folder of the terminal focused last while the editor has the keyboard. So the set-up step waits, up to 3 s, for a terminal of the tab that is really in the agent's folder, and focuses it before the editor. Focusing the shell too early left Files showing the space's folder. The editor is split to the right and then swapped, to end up left of the agent.
- A stack's `header` is not a plain string. The side tabs are a mod part instead.

## Done when

- Clicking an Implementer card on the Crew Board switches to the IDE:
  - The agent's tab has its changed file open on the left, a shell in its worktree below, and its chat on the right.
  - Explorer shows the worktree, with changed folders dotted.
  - References lists what the file defines.
- "← Crew Board" returns to the Lead's tab on the Crew Board.
- Opening the same agent again doesn't add panes.
- A Tester opens the same way, in its own tab.
- `herdr-app check mods/ide-bar` passes, and `herdr-app status` shows no layout errors.
