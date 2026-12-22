// The /team skill's roles: id (label crew.role) -> name and colour; icon in roles/<id>.svg.
// Keep in step with the skill's references/role-*.md.
export const ROLES = {
  "lead":               { label: "Lead",               color: "#f59e0b" },
  "architect":          { label: "Architect",          color: "#06b6d4" },
  "implementer":        { label: "Implementer",        color: "#3b82f6" },
  "tester":             { label: "Tester",             color: "#22a55e" },
  "performance-tester": { label: "Performance tester", color: "#ec4899" },
  "code-reviewer":      { label: "Code reviewer",      color: "#a855f7" },
  "security-reviewer":  { label: "Security reviewer",  color: "#e5484d" },
};

const title = (s) => s.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function roleOf(term) {
  const key = term.labels?.["crew.role"] ?? (term.labels?.["crew.lead"] ? "lead" : null);
  const known = key ? ROLES[key] : null;
  return {
    key,
    label: known?.label ?? (key ? title(key) : term.name ?? term.program?.name ?? term.address),
    color: known?.color ?? null,
    icon: known ? `mods/crew-board/roles/${key}.svg` : "mods/crew-board/roles/default.svg",
  };
}

// The model: the crew.model label, else --model/-m on the command line.
export function modelOf(term) {
  if (term.labels?.["crew.model"]) return term.labels["crew.model"];
  for (const argv of [term.foreground?.argv, term.argv]) {
    if (!Array.isArray(argv)) continue;
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a === "--model" || a === "-m") return argv[i + 1] ?? null;
      if (a.startsWith("--model=")) return a.slice(8);
    }
  }
  return null;
}
