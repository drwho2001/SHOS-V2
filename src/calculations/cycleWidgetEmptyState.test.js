// cycleWidgetEmptyState.test.js
//
// Owner decision 3 Dec 2026, after plan -> challenge -> replan -> rechallenge.
//
// The home-screen Cycle tile read "Tracking - Menstrual" even when the owner
// (who does not use menstrual tracking) had no data and every other data widget
// was blank. Two causes, neither a wrong label:
//
//   1. cycleWidgetSync.js returned before calling the bridge when there was no
//      usable cycle day, so Java never saw the tier change. The last Redacted
//      line stayed on screen at Full and Off.
//   2. The pusher never read menstrualTrackingEnabled, so demo-seeded cycles
//      produced a real-looking "Cycle Day 2 / Menstrual" on a default install
//      where tracking is off.
//
// This guard asserts the corrected shape at source level: the toggle is read,
// the no-data path still pushes, the empty payload carries no user data, the
// Java empty copy is explicit, and flipping the toggle re-pushes the widgets.
// It deliberately does NOT assert a generic "no pusher may ever return" rule -
// liveSessionWidgetSync.js has a legitimate early return.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SYNC = join(ROOT, "src/calculations/cycleWidgetSync.js");
const PROVIDER = join(
  ROOT,
  "android/app/src/main/java/com/shos/app/widget/CycleWidgetProvider.java",
);
const SETTINGS = join(
  ROOT,
  "src/modules/settings/HealthcareSettingsScreen.jsx",
);

const read = (p) => readFileSync(p, "utf8");
const code = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

/** Brace-balanced body of the first block following `anchor`. */
function blockAfter(src, anchor) {
  const at = src.indexOf(anchor);
  if (at < 0) return "";
  const open = src.indexOf("{", at);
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

const src = code(read(SYNC));
const start = src.indexOf("export async function updateCycleWidget()");
const end = src.indexOf("export default updateCycleWidget", start);
const body = start >= 0 && end > start ? src.slice(start, end) : "";

describe("cycleWidgetSync pushes an honest empty state", () => {
  it("the pusher exists and reads the menstrual tracking preference", () => {
    expect(body, "updateCycleWidget body found").not.toBe("");
    expect(body, "preferences are read").toMatch(
      /AppPreferencesRepository\.getPreferences\(\)/,
    );
    expect(body, "the tracking toggle gates the cycle read").toMatch(
      /prefs\.menstrualTrackingEnabled/,
    );
  });

  it("the no-data path still issues exactly one bridge call", () => {
    expect(body, "the old early return is gone").not.toMatch(
      /cycleDay\s*===\s*null\s*\)\s*return/,
    );
    const calls = body.match(/sendWidgetUpdate\(/g) || [];
    expect(calls, "one push for both the data and empty paths").toHaveLength(1);
    expect(body, "the cycle bridge method is used").toMatch(
      /sendWidgetUpdate\(bridge,\s*"cycle",\s*"updateCycle",\s*\{/,
    );
  });

  it("the empty payload carries no cycle facts", () => {
    expect(body, "day starts at zero").toMatch(/let day = 0;/);
    expect(body, "phase starts empty").toMatch(/let phase = null;/);
    expect(body, "the empty day and phase are what get sent").toMatch(
      /\bday,\s*phase,/,
    );
    expect(body, "redacted line still comes from the pure builder").toMatch(
      /cycleRedactedLine\(phase\)/,
    );
  });

  it("the Java empty copy is explicit, not a fault-sounding phrase", () => {
    const provider = code(read(PROVIDER));
    expect(provider).toMatch(/"No cycle data"/);
    expect(provider, "the old ambiguous copy is gone").not.toMatch(
      /"Tracking off or no data"/,
    );
  });

  it("flipping the toggle re-pushes widgets immediately", () => {
    const settings = code(read(SETTINGS));
    expect(settings, "the toggle card still exists").toMatch(
      /function MenstrualTrackingToggleCard/,
    );
    const card = settings.indexOf("function MenstrualTrackingToggleCard");
    const toggle = blockAfter(settings.slice(card), "const toggle = async () =>");
    expect(toggle, "toggle body found").not.toBe("");
    expect(toggle, "the preference is written").toMatch(
      /AppPreferencesRepository\.update\(\{\s*menstrualTrackingEnabled:/,
    );
    expect(toggle, "widgets are re-pushed after the write").toMatch(
      /syncAllWidgets\(\)/,
    );
    const write = toggle.indexOf("AppPreferencesRepository.update");
    const sync = toggle.indexOf("syncAllWidgets()");
    expect(sync, "the push happens after the preference write").toBeGreaterThan(
      write,
    );
  });
});
