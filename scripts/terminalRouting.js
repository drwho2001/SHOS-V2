// terminalRouting.js — pure intent classification for scripts/shos-terminal.mjs.
//
// Management work must never accidentally fall through to a full-tools Builder.
// The old router put Builder last with an unmatched-input fallback, so phrases
// like "tidy the workspace" reached an agent that could edit files. This module
// makes the precedence explicit and testable:
//
//   explicit challenge -> explicit gate -> explicit code change -> management
//   -> documentation -> PLAN default
//
// Keeping this pure also means the tests exercise the real routing logic rather
// than a copied regex.

export const ROUTES = [
  {
    role: "challenger",
    label: "CHALLENGER",
    why: "read-only second opinion",
    pattern: /\b(challeng\w*|critiqu\w*|second opinion|is\b.{0,60}\b(still\s+)?(true|right|correct|safe|accurate)|vacuous|false claim|trust but|don'?t trust)\b/i,
  },
  {
    role: "tester",
    label: "TESTER",
    why: "runs the deterministic gate",
    pattern: /\b(run|execute|fire)\s+(the\s+)?(gate|tests?|lint|smoke|verify)\b|^\s*(gate|lint|verify|smoke)\s*(run|status)?\s*[?!]?\s*$/i,
  },
  {
    role: "builder",
    label: "BUILDER",
    why: "implements an explicit code change",
    pattern: /\b(implement|fix|refactor|patch|wire|debug|write code|edit code|change code|update code|add test|build the app|ship the code|code fix)\b/i,
  },
  {
    role: "plan",
    label: "PLAN",
    why: "management work needs plan and challenge before build",
    pattern: /\b(consider|plan|planning|replan|audit|review|tidy|tiding|consolidate|consolidation|workspace|publish|release|share|download|find from cold|beta testing|admin|documentation backend|organis\w*|organiz\w*|cleanup|clean up|what next|next steps|provider policy|security config)\b/i,
  },
  {
    role: "docs",
    label: "DOCS",
    why: "scoped to documentation",
    pattern: /\b(document|docs?|readme|changelog|explain|write up)\b/i,
  },
];

export const DEFAULT_ROUTE = {
  role: "plan",
  label: "PLAN",
  why: "no specific route matched; planning is the safe default",
};

export function classifyIntent(message) {
  const text = String(message || "");
  for (const route of ROUTES) {
    if (route.pattern.test(text)) return route;
  }
  return DEFAULT_ROUTE;
}
