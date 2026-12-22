# herdr

My mods and layouts for [Herdr](https://herdr.dev). Each folder under `packages/` is one piece, laid out like `~/.config/herdr-app`: its `mods/<name>/`, a `layouts/<name>.json` for a layout, its `keys.json` shortcuts, a `RECIPE.md` (the brief to rebuild it from scratch) and a `preview.png`.

| Package | What it is |
|---|---|
| [`file-reference`](packages/file-reference/RECIPE.md) | **References**: a panel that finds where a symbol is defined and used. It works out the language from the editor's file and has an outline of the file. Results open in the editor. |
| [`developer-ide`](packages/developer-ide/RECIPE.md) | **Developer IDE**: a VS Code-like layout for one coding agent, opened from the Agent Crew Board's Implementer and Tester cards. It has an explorer, search and git, the editor with a shell, the agent's chat, and References. |

The Developer IDE uses mods from [Herdr Power Tools](https://github.com/stefanoginella/herdr-powertools) (file-explorer, project-search, git-panel, git-diff, file-editor). It is opened by the `crew-board` mod in [assadf/dotfiles](https://github.com/assadf/dotfiles), whose agents come from the [`/team` skill](https://github.com/assadf/agent-engineering-roles).

## Install

Ask your agent to add a package: "add `packages/file-reference` from github.com/assadf/herdr to my Herdr". Or copy it by hand: each `mods/<name>/` into `~/.config/herdr-app/mods/`, each `layouts/*` into `~/.config/herdr-app/layouts/`, and merge its `keys.json` into yours. Both packages need `rg` ([ripgrep](https://github.com/BurntSushi/ripgrep)) and `git`.

My dotfiles pull this repo with chezmoi and link the folders in place.

## Test

```sh
npm test                                   # node --test, needs Node 22+
herdr-app check packages/file-reference/mods/file-reference
herdr-app check packages/developer-ide/mods/ide-bar
```
