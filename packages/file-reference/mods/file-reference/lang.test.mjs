// node --test packages/file-reference/mods/file-reference/
import test from "node:test";
import assert from "node:assert/strict";
import { languageOf, definesAt, outline, isSymbol, isComment, globsOf } from "./lang.js";

test("language by extension", () => {
  assert.equal(languageOf("/a/b/app.tsx"), "javascript");
  assert.equal(languageOf("main.go"), "go");
  assert.equal(languageOf("x/y/model.PY"), "python");
  assert.equal(languageOf("Makefile"), null);
  assert.equal(languageOf(".bashrc"), null);
  assert.ok(globsOf("rust").includes("*.rs"));
});

test("symbols", () => {
  assert.ok(isSymbol("useState", "javascript"));
  assert.ok(isSymbol("$el", "javascript"));
  assert.ok(isSymbol("empty?", "ruby"));
  assert.ok(!isSymbol("foo.bar", "javascript"));
  assert.ok(!isSymbol("", "go"));
});

test("definitions: JavaScript / TypeScript", () => {
  const js = (line, w) => definesAt(line, w, "javascript") >= 0;
  assert.ok(js("export function render(cx) {", "render"));
  assert.ok(js("export default class CrewBoard extends View {", "CrewBoard"));
  assert.ok(js("const quote = (p) => p;", "quote"));
  assert.ok(js("export const MOST: number = 2000;", "MOST"));
  assert.ok(js("  async agentCard(term, selected, t) {", "agentCard"));
  assert.ok(js("interface Props {", "Props"));
  assert.ok(js("type Lane = 'todo';", "Lane"));
  assert.ok(js("  open: function (x) {", "open"));
  assert.ok(!js("    this.open(term);", "open"));
  assert.ok(!js("    if (open(term)) {", "open"));
  assert.ok(!js("import { render } from './x.js';", "render"));
});

test("definitions: other languages", () => {
  assert.ok(definesAt("def parse(out, word):", "parse", "python") >= 0);
  assert.ok(definesAt("class Crew(Base):", "Crew", "python") >= 0);
  assert.ok(definesAt("MOST = 10", "MOST", "python") >= 0);
  assert.ok(definesAt("    if MOST == 10:", "MOST", "python") < 0);
  assert.ok(definesAt("func (s *Server) Serve(l net.Listener) error {", "Serve", "go") >= 0);
  assert.ok(definesAt("type Server struct {", "Server", "go") >= 0);
  assert.ok(definesAt("pub fn spawn(role: &str) -> Result<()> {", "spawn", "rust") >= 0);
  assert.ok(definesAt("    public static List<String> roles(int n) {", "roles", "jvm") >= 0);
  assert.ok(definesAt("    roles(3);", "roles", "jvm") < 0);
  assert.ok(definesAt("public async Task<int> Count() {", "Count", "csharp") >= 0);
  assert.ok(definesAt("static int count(const char *s) {", "count", "c") >= 0);
  assert.ok(definesAt("  return count(s);", "count", "c") < 0);
  assert.ok(definesAt("#define MAX 3", "MAX", "c") >= 0);
  assert.ok(definesAt("  def self.build", "build", "ruby") >= 0);
  assert.ok(definesAt("shown_tab() {", "shown_tab", "shell") >= 0);
});

test("comments", () => {
  assert.ok(isComment("  // render the board"));
  assert.ok(isComment("# a note"));
  assert.ok(!isComment("#define MAX 3"));
  assert.ok(!isComment("const a = 1; // trailing"));
});

test("outline lists what a file defines", () => {
  const src = [
    "import { x } from 'y';",
    "const LANES = [];",
    "function crew(finished = []) {",
    "  if (a) {",
    "  for (const t of all) {",
    "}",
    "export default class CrewBoard extends View {",
    "  init(_props, cx) {",
    "  render(cx) {",
    "    return this.renderBoard();",
    "  }",
    "}",
  ].join("\n");
  const names = outline(src, "javascript").map((s) => `${s.name}:${s.line}`);
  assert.deepEqual(names, ["LANES:2", "crew:3", "CrewBoard:7", "init:8", "render:9"]);
});

test("outline in C leaves keywords out", () => {
  const src = "int main(int argc, char **argv) {\n  if (argc > 1) {\n    while (x) {\n  return run(argv);\n}\n";
  assert.deepEqual(outline(src, "c").map((s) => s.name), ["main"]);
});
