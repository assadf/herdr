// Languages: which files a symbol is looked for in, and which lines define one.
//
// No language server: a definition is a line that one of the language's patterns matches with
// the symbol in its capture group. NAME stands for the symbol in a pattern; outline() puts an
// identifier pattern there to list what a file defines, definitionPattern() the symbol itself.
// The patterns are JavaScript regular expressions, applied to one line at a time.

const NAME = "NAME";

export const LANGS = {
  javascript: {
    name: "JavaScript / TypeScript",
    exts: ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts", "vue", "svelte", "astro"],
    ident: "[A-Za-z_$][\\w$]*",
    defs: [
      "\\b(?:function\\*?|class|interface|type|enum|namespace|module)\\s+(NAME)\\b",
      "\\b(?:const|let|var)\\s+(NAME)\\s*(?::[^=]+)?=",
      "^\\s*(?:export\\s+)?(?:default\\s+)?(?:public\\s+|private\\s+|protected\\s+)?(?:static\\s+)?(?:async\\s+)?(?:get\\s+|set\\s+)?\\*?(NAME)\\s*(?:<[^>]*>)?\\([^)]*\\)\\s*(?::\\s*[^{=]+)?\\{\\s*$",
      "^\\s*(NAME)\\s*[:=]\\s*(?:async\\s*)?(?:function\\b|\\([^)]*\\)\\s*=>|[A-Za-z_$][\\w$]*\\s*=>)",
    ],
    keywords: ["if", "for", "while", "switch", "catch", "return", "function", "constructor", "super"],
  },
  python: {
    name: "Python",
    exts: ["py", "pyi", "pyw"],
    ident: "[A-Za-z_]\\w*",
    defs: [
      "^\\s*(?:async\\s+)?def\\s+(NAME)\\b",
      "^\\s*class\\s+(NAME)\\b",
      "^(NAME)\\s*(?::[^=]+)?=(?!=)",
    ],
  },
  go: {
    name: "Go",
    exts: ["go"],
    ident: "[A-Za-z_]\\w*",
    defs: [
      "^func\\s+(?:\\([^)]*\\)\\s*)?(NAME)\\s*[\\[(]",
      "^\\s*type\\s+(NAME)\\b",
      "^\\s*(?:var|const)\\s+(NAME)\\b",
    ],
  },
  rust: {
    name: "Rust",
    exts: ["rs"],
    ident: "[A-Za-z_]\\w*",
    defs: [
      "\\b(?:fn|struct|enum|trait|type|mod|const|static|union)\\s+(NAME)\\b",
      "\\bmacro_rules!\\s*(NAME)\\b",
    ],
  },
  jvm: {
    name: "Java / Kotlin / Scala",
    exts: ["java", "kt", "kts", "scala", "groovy"],
    ident: "[A-Za-z_$][\\w$]*",
    defs: [
      "\\b(?:class|interface|enum|record|object|trait|fun|def|val|var|typealias)\\s+(NAME)\\b",
      "^\\s*(?:@\\w+\\s+)*(?:(?:public|private|protected|static|final|abstract|synchronized|native|default|override|open|suspend|inline|internal)\\s+)+[\\w<>\\[\\],.?\\s]*?\\b(NAME)\\s*\\(",
    ],
    keywords: ["if", "for", "while", "switch", "catch", "return", "new"],
  },
  csharp: {
    name: "C#",
    exts: ["cs"],
    ident: "[A-Za-z_]\\w*",
    defs: [
      "\\b(?:class|interface|enum|record|struct|namespace|delegate)\\s+(NAME)\\b",
      "^\\s*(?:\\[[^\\]]*\\]\\s*)*(?:(?:public|private|protected|internal|static|virtual|override|abstract|sealed|async|partial|extern|unsafe|new)\\s+)+[\\w<>\\[\\],.?\\s]*?\\b(NAME)\\s*[(<{]",
    ],
    keywords: ["if", "for", "foreach", "while", "switch", "catch", "return", "new", "get", "set"],
  },
  swift: {
    name: "Swift",
    exts: ["swift"],
    ident: "[A-Za-z_]\\w*",
    defs: ["\\b(?:class|struct|enum|protocol|extension|func|typealias|actor|let|var)\\s+(NAME)\\b"],
  },
  c: {
    name: "C / C++ / Objective-C",
    exts: ["c", "h", "cc", "cpp", "cxx", "hpp", "hh", "hxx", "m", "mm"],
    ident: "[A-Za-z_]\\w*",
    defs: [
      "^\\s*#\\s*define\\s+(NAME)\\b",
      "\\b(?:struct|class|enum|union|namespace)\\s+(NAME)\\b(?!\\s*;)",
      "\\btypedef\\b[^;]*\\b(NAME)\\s*;",
      "^(?!\\s*(?:return|else|if|while|for|switch)\\b)[\\w:*&<>,~\\s]*?\\b(NAME)\\s*\\([^;]*\\)\\s*(?:const\\s*)?(?:\\{\\s*)?$",
    ],
    keywords: ["if", "for", "while", "switch", "return", "sizeof", "defined"],
  },
  ruby: {
    name: "Ruby",
    exts: ["rb", "rake", "gemspec"],
    ident: "[A-Za-z_]\\w*[?!]?",
    defs: [
      "^\\s*def\\s+(?:self\\.)?(NAME)",
      "^\\s*(?:class|module)\\s+(?:[A-Z]\\w*::)*(NAME)\\b",
      "^\\s*(NAME)\\s*=(?!=)",
    ],
  },
  php: {
    name: "PHP",
    exts: ["php"],
    ident: "[A-Za-z_]\\w*",
    defs: ["\\b(?:function|class|interface|trait|enum)\\s+(NAME)\\b", "\\bconst\\s+(NAME)\\b"],
  },
  shell: {
    name: "Shell",
    exts: ["sh", "bash", "zsh", "fish", "ksh"],
    ident: "[A-Za-z_][\\w-]*",
    defs: ["^\\s*(?:function\\s+)?(NAME)\\s*\\(\\s*\\)", "^\\s*function\\s+(NAME)\\b", "^\\s*(?:export\\s+|local\\s+|readonly\\s+)?(NAME)="],
  },
  lua: {
    name: "Lua",
    exts: ["lua"],
    ident: "[A-Za-z_]\\w*",
    defs: ["\\bfunction\\s+(?:[\\w.]+[.:])?(NAME)\\s*\\(", "^\\s*local\\s+(NAME)\\s*=", "^\\s*(?:[\\w.]+\\.)?(NAME)\\s*=\\s*function\\b"],
  },
  elixir: {
    name: "Elixir",
    exts: ["ex", "exs"],
    ident: "[A-Za-z_][\\w?!]*",
    defs: ["^\\s*(?:def|defp|defmacro|defmacrop|defguard|defstruct|defprotocol)\\s+(NAME)\\b", "^\\s*defmodule\\s+(?:[A-Z]\\w*\\.)*(NAME)\\b"],
  },
  css: {
    name: "CSS",
    exts: ["css", "scss", "sass", "less"],
    ident: "-?[A-Za-z_][\\w-]*",
    defs: ["^\\s*[.#](NAME)\\b", "^\\s*(--NAME|\\$NAME|@NAME)\\s*:", "@mixin\\s+(NAME)\\b"],
  },
};

const BY_EXT = new Map(Object.entries(LANGS).flatMap(([id, l]) => l.exts.map((e) => [e, id])));

export const extOf = (path) => {
  const name = (path ?? "").slice((path ?? "").lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

// The language a file is written in, by its extension: an id of LANGS, or null.
export const languageOf = (path) => BY_EXT.get(extOf(path)) ?? null;

// ripgrep globs for the files of a language.
export const globsOf = (id) => (LANGS[id] ? LANGS[id].exts.map((e) => `*.${e}`) : []);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Is `word` a symbol of the language (so it is looked for as a whole word)?
export function isSymbol(word, id) {
  const ident = LANGS[id]?.ident ?? "[A-Za-z_$][\\w$]*";
  return new RegExp(`^(?:${ident})$`).test(word ?? "");
}

// The regular expressions that say a line defines `word`.
export function definitionPatterns(word, id) {
  const l = LANGS[id];
  if (!l || !word) return [];
  return l.defs.map((d) => new RegExp(d.split(NAME).join(escape(word))));
}

// Does the line define `word`? Then where the name starts in it, else -1.
export function definesAt(line, word, id) {
  for (const re of definitionPatterns(word, id)) {
    const m = re.exec(line);
    if (m && m[1] !== undefined) {
      const at = line.indexOf(m[1], m.index);
      if (at >= 0) return at;
    }
  }
  return -1;
}

// A line that is only a comment, for the languages' usual comment marks.
export function isComment(line) {
  const s = line.trimStart();
  return s.startsWith("//") || s.startsWith("/*") || s.startsWith("* ") || s === "*" || s.startsWith("#!")
    || (s.startsWith("#") && !/^#\s*(?:define|include|if|ifdef|ifndef|else|endif|pragma|import)\b/.test(s))
    || s.startsWith("--") || s.startsWith("<!--");
}

// What a file defines, in order: [{ name, line (from 1), col (from 0) }]. One entry a name and
// line; keywords a pattern can catch (`if (` in a C-like language) are left out.
export function outline(text, id, most = 500) {
  const l = LANGS[id];
  if (!l || typeof text !== "string") return [];
  const res = l.defs.map((d) => new RegExp(d.split(NAME).join(l.ident)));
  const skip = new Set(l.keywords ?? []);
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length && out.length < most; i++) {
    const line = lines[i];
    if (line.length > 400 || isComment(line)) continue;
    const seen = new Set();
    for (const re of res) {
      const m = re.exec(line);
      const name = m?.[1];
      if (!name || skip.has(name) || seen.has(name)) continue;
      seen.add(name);
      out.push({ name, line: i + 1, col: Math.max(0, line.indexOf(name, m.index)) });
    }
  }
  return out;
}
