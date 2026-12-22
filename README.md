# herdr

My mods and layouts for [Herdr](https://herdr.dev). Each folder under `packages/` is one piece, laid out like `~/.config/herdr-app`: its `mods/<name>/`, a `layouts/<name>.json` for a layout, its `keys.json` shortcuts, a `RECIPE.md` (the brief to rebuild it from scratch) and a `preview.png`.

| Package | What it is |
|---|---|
| [`agent-crew-board`](packages/agent-crew-board/RECIPE.md) | **Agent Crew Board**: a layout for leading a crew of coding agents with the [`/team` skill](https://github.com/assadf/agent-engineering-roles). It has the Lead's chat, a Kanban of the provisioned agents (Not Started, Working, Done), the Task Plan with its progress and your context, and a shell in the task's worktree. |
| [`file-reference`](packages/file-reference/RECIPE.md) | **References**: a panel that finds where a symbol is defined and used. It works out the language from the editor's file and has an outline of the file. Results open in the editor. |
| [`developer-ide`](packages/developer-ide/RECIPE.md) | **Developer IDE**: a VS Code-like layout for one coding agent, opened from the Agent Crew Board's Implementer and Tester cards. It has an explorer, search and git, the editor with a shell, the agent's chat, and References. |

The Agent Crew Board's Implementer and Tester cards open the Developer IDE. The IDE uses mods from [Herdr Power Tools](https://github.com/stefanoginella/herdr-powertools) (file-explorer, project-search, git-panel, git-diff, file-editor).

## Install

Ask your agent to add a package: "add `packages/file-reference` from github.com/assadf/herdr to my Herdr". Or copy it by hand: each `mods/<name>/` into `~/.config/herdr-app/mods/`, each `layouts/*` into `~/.config/herdr-app/layouts/`, and merge its `keys.json` into yours. The Crew Board needs `hc` (herdr-core) and the `/team` skill. The Developer IDE and References need `rg` ([ripgrep](https://github.com/BurntSushi/ripgrep)) and `git`.

My dotfiles pull this repo with chezmoi and link the folders in place.

## Test

```sh
npm test                                   # node --test, needs Node 22+
herdr-app check packages/agent-crew-board/mods/crew-board
herdr-app check packages/agent-crew-board/mods/task-plan
herdr-app check packages/file-reference/mods/file-reference
herdr-app check packages/developer-ide/mods/ide-bar
```
