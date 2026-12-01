// liveSessionEmptyStateGuard.test.js
//
// Owner decision 1 Dec 2026 (after plan/challenge/replan/rechallenge x2).
//
// The Live Session widget used to hide ALL THREE of its TextViews whenever no
// session was active. At the Full tier that left a tile with no text at all -
// indistinguishable from a broken widget - and it also preempted the Redacted
// line, so Redacted + inactive was blank too.
//
// The approved batch:
//   1. Full + inactive  -> title VISIBLE with "No active session", other two GONE.
//   2. Full + active   -> all three VISIBLE with the real facts.
//   3. Redacted        -> title VISIBLE with the supplied redactedText (which
//                         already names active/inactive), other two GONE.
//   4. Off -> Full     -> restore widget_root VISIBLE, because blankWidget()
//                         hides it and no provider used to restore it.
//   5. Vaccination heading left-aligned instead of centred.
//
// The redacted-branch assertions are the important ones here. That view id is
// the `target` in widgetRedactedRender.test.js and is therefore EXEMPT from its
// own visibility check, so a wrong GONE/VISIBLE on it is invisible to every
// existing guard. This file closes that gap at the source level.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const JAVA = join(ROOT, "android/app/src/main/java/com/shos/app/widget/LiveSessionWidgetProvider.java");
const VACCINATION = join(ROOT, "android/app/src/main/res/layout/vaccination_widget.xml");
const LIVE_LAYOUT = join(ROOT, "android/app/src/main/res/layout/live_session_widget.xml");

const read = (p) => readFileSync(p, "utf8");
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

/** The brace-balanced body of the first block whose opening follows `anchor`. */
function blockFrom(src, anchor) {
  const start = src.indexOf(anchor);
  if (start < 0) return "";
  const open = src.indexOf("{", start);
  if (open < 0) return "";
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  return "";
}

const visible = (src, id) => new RegExp(`setViewVisibility\\(R\\.id\\.${id},\\s*View\\.VISIBLE\\)`).test(src);
const gone = (src, id) => new RegExp(`setViewVisibility\\(R\\.id\\.${id},\\s*View\\.GONE\\)`).test(src);
const text = (src, id) => new RegExp(`setTextViewText\\(R\\.id\\.${id},`).test(src);

describe("Live Session widget empty state", () => {
  const raw = read(JAVA);
  const src = code(raw);

  it("is not a vacuous guard: the three branch anchors are all present", () => {
    expect(src).toMatch(/if \(redacted\) \{/);
    expect(src).toMatch(/if \(!active\) \{/);
    expect(src).toMatch(/\} else \{/);
    expect(src).toMatch(/String redactedText = prefs\.getString\(KEY_REDACTED_TEXT/);
  });

  it("restores the widget root before either early return", () => {
    const at = src.indexOf("setViewVisibility(R.id.widget_root, View.VISIBLE)");
    expect(at, "widget_root is never restored").toBeGreaterThan(-1);
    for (const ret of ["return;"]) {
      const first = src.indexOf(ret);
      expect(first, "no early return found").toBeGreaterThan(-1);
      expect(at, "root restore must precede the early returns").toBeLessThan(first);
    }
    expect(
      src.indexOf("setOnClickPendingIntent(R.id.widget_root"),
      "tap target must still precede the early returns",
    ).toBeLessThan(src.indexOf("if (redacted) {"));
  });

  it("Redacted: title VISIBLE with the supplied redactedText, other two GONE", () => {
    const b = blockFrom(src, "if (redacted) {");
    expect(text(b, "live_session_title"), "redacted line is never rendered").toBe(true);
    expect(b).toMatch(/setTextViewText\(R\.id\.live_session_title,\s*redactedText\)/);
    expect(visible(b, "live_session_title"), "title left GONE at Redacted").toBe(true);
    expect(gone(b, "live_session_summary")).toBe(true);
    expect(gone(b, "live_session_details")).toBe(true);
    expect(b).toMatch(/appWidgetManager\.updateAppWidget\(appWidgetId, views\)/);
    expect(b).toMatch(/\breturn\b/);
  });

  it("Full + inactive: title VISIBLE with the empty-state label, other two GONE", () => {
    const b = blockFrom(src, "if (!active) {");
    expect(b).toMatch(/setTextViewText\(R\.id\.live_session_title,\s*"No active session"\)/);
    expect(visible(b, "live_session_title"), "title left GONE at Full + inactive").toBe(true);
    expect(gone(b, "live_session_summary")).toBe(true);
    expect(gone(b, "live_session_details")).toBe(true);
  });

  it("Full + active: all three VISIBLE with the real facts", () => {
    const b = blockFrom(src, "} else {");
    expect(b).toMatch(/setTextViewText\(R\.id\.live_session_title,\s*prefs\.getString\(KEY_TITLE/);
    expect(text(b, "live_session_summary")).toBe(true);
    expect(text(b, "live_session_details")).toBe(true);
    for (const id of ["live_session_title", "live_session_summary", "live_session_details"]) {
      expect(visible(b, id), `${id} left GONE at Full + active - RemoteViews recycling`).toBe(true);
    }
  });

  it("reuses the existing title view - no new view, no new bridge field", () => {
    const layout = read(LIVE_LAYOUT);
    const ids = [...layout.matchAll(/android:id="@\+id\/(\w+)"/g)].map((m) => m[1]).sort();
    expect(ids).toEqual([
      "live_session_details",
      "live_session_summary",
      "live_session_title",
      "widget_root",
    ]);
    expect(raw).not.toMatch(/KEY_EMPTY|KEY_NO_ACTIVE|KEY_STATE_LABEL/);
    expect(raw).not.toMatch(/redactedWidgetLine/);
  });

  it("Vaccination heading is left-aligned, not centred", () => {
    const layout = read(VACCINATION);
    const heading = layout.slice(
      layout.indexOf('android:id="@+id/widget_vaccine_name"'),
      layout.indexOf("/>", layout.indexOf('android:id="@+id/widget_vaccine_name"')),
    );
    expect(heading).toMatch(/android:layout_gravity="top\|start"/);
    expect(heading).toMatch(/android:gravity="start"/);
    expect(heading).not.toMatch(/android:gravity="center"/);
  });
});
