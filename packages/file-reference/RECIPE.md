# References

A panel that finds where a symbol is defined and where it is used, across the project. It works out the language of the file the editor shows from its extension. When nothing has been asked yet, it lists what that file defines. Click a name, or type one and press Enter, and the panel lists its definitions first, then every use file by file. A click opens the line in the editor with the symbol selected.

![References](preview.png)

## What you see

- A 32 px header: "References" on the left. On the right, in dim 12 px text, the language name and the editor's file name (`JavaScript / TypeScript · checkout.ts`). Then three 24 px icon buttons: a globe ("All files", tinted `selected` when on), refresh, and clear (× at 40 % opacity when there is nothing to clear).
- A 26 px query field ("Symbol, then ↩ for its definitions and uses"), with a 1 px `input` border and 6 px radius.
- One status line in dim 11.5 px text. Examples: "2 definitions, 5 uses in 3 files", "Looking for total…", "Not a language this panel knows: type a word to look for it in every file." An error shows in `blocked`.
- The list:
  - With no search: an "IN THIS FILE n" section, then one 24 px row per symbol (a code glyph, the name in the terminal font, its line number on the right).
  - After a search: a "DEFINITIONS n" section with one row per definition (a target glyph in `accent`, the line's text with the symbol on a `selection` background, and `file:line` on the right).
  - Then "REFERENCES n": a 26 px row per file (chevron, file name, dim folder, count badge) and, under it, the file's uses, indented 24 px. Comment lines are dimmed and come last in their file.
  - The file the editor shows comes first. 200 rows are drawn, then "Show more (n rows not shown)".

## How it behaves

- It follows the editor of the shown tab, through the shared value `file-editor.shown[tab]` = `{ path, on }`. The project is that file's git root (`git rev-parse --show-toplevel`), else its folder. With no file open, it uses the focused terminal's folder.
- The outline is re-read when the editor shows another file. The refresh button re-reads it.
- A search runs ripgrep on the project's own machine. A symbol (an identifier of the language) is searched as a whole word, with `--fixed-strings`, in that language's files only. The globe searches every file. Anything else, such as `foo.bar`, is searched as plain text. What git ignores is left out.
- A match is a definition when one of the language's patterns matches its line with the symbol in the capture group, within 2 columns of the match.
- Clicking a match puts `file-editor.open` = `{ tab, path, on, at, select: { line, start, end } }` in shared state and focuses the tab's editor pane. If the tab has none, it splits one in to the right of the focused pane.
- Commands:
  - `file-reference.focus`: puts the keyboard in the query field. With `props.show` = `{ stack, child, panel }`, it first shows the panel.
  - `file-reference.find`: takes the shared value `file-reference.ask` = `{ query, at }` (fresh for 10 s) and searches for it.
  - `file-reference.definition`: opens the first definition of the last search.
- Shortcuts (`keys.json`): Shift+F12 focuses the field. F12 opens the first definition.

## Built from

- `mods/file-reference/`:
  - `main.js`: the view.
  - `lang.js`: the languages, `languageOf`, `definesAt` and `outline`. Pure.
  - `refs.js`: the ripgrep arguments, the parsing of `rg --json` output, and `find(exec, root, on, word, lang)`. Pure apart from `find`.
  - Icons in the mod's folder.
- It needs **File Editor** (`file-editor`, from Herdr Power Tools) to open results. Without it, results show but don't open.
- It uses the herdr functions `focused`, `panes`, `shared`, `setShared`, `exec`, `readTextFile`, `run` (`pane.focus`, `pane.split`, `layout.select`, `layout.show`), `nextCommand`, `theme` and `settings`.
- It runs `git` and `rg`, through `sh -c` with a byte cap (`head -c`), on the space's machine. It reads only the editor's file. It never writes.
- Languages: JavaScript/TypeScript (with Vue, Svelte, Astro), Python, Go, Rust, Java/Kotlin/Scala, C#, Swift, C/C++/Objective-C, Ruby, PHP, shell, Lua, Elixir and CSS/SCSS/Less.
- Place: a block of its own, e.g. `{ "mod": "file-reference", "props": { "show": { "panel": "refs" } } }` under the editor.

## Watch out

- There is no language server. A definition is a pattern match: two functions with the same name in different files both count, and a method call written on its own line can look like a definition in C-like languages. The outline leaves out the keywords listed per language (`if (`, `for (`, …).
- The editor (`file-editor`) shares neither its cursor nor the word under it. That is why a symbol comes from the outline or the query field, not from the cursor. If it ever publishes its selection, read it in `place()`.
- ripgrep reports byte offsets. The column is found again in the line's text (UTF-16) near that offset.
- At most 2,000 matches and 4 MB of output are read. The status line says so when the list was cut.
- `rg` must be installed (`brew install ripgrep`). Without it, the status line says so.
- A later search must replace an earlier one even when the earlier one answers last (`turn`).

## Done when

- `node --test packages/file-reference/mods/file-reference/` passes. That includes a real ripgrep run on a temporary project: `total` is found in `a.ts` (its definition) and in `b.ts`, but not `totally`.
- Opening a `.ts` file in the editor lists its functions and constants under "In this file".
- Clicking one shows its definition first and its uses in the editor's file first. Clicking a use opens that line in the editor with the symbol selected.
- "All files" also finds the symbol in a `.md` file. Clear returns to the outline.
- `herdr-app check mods/file-reference` passes.
