// notificationSnoozeAndOnceGuard.test.js — 4 Dec 2026, owner-approved fixes.
//
// Two device-real bugs found in the pre-publish static audit:
//  1. An overdue vaccination was re-armed at now+3s on every 60s poll because
//     it had no "announce once" guard (meds and refill already had one).
//  2. Snoozes for testing, clinic visits and vaccinations were overwritten by
//     the next sync, because only the banner's due-state read honoured them;
//     the scheduler cancelled the id the snooze had just armed.
// This guard asserts the source-level wiring so neither can silently regress.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

const VACCINATION = code(read("src/calculations/vaccinationReminderSync.js"));
const TESTING = code(read("src/calculations/testingReminderSync.js"));
const CLINIC = code(read("src/calculations/clinicVisitReminderSync.js"));

function body(src, signature) {
  const at = src.indexOf(signature);
  if (at < 0) return "";
  const open = src.indexOf("{", at);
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

describe("snoozed reminders keep their alarm", () => {
  const cases = [
    ["testing", TESTING, "export async function syncTestingReminder", "isTestingSnoozed(prefs)"],
    ["clinic visits", CLINIC, "export async function syncClinicVisitReminders", "isClinicVisitSnoozed(prefs)"],
    ["vaccination", VACCINATION, "export async function syncVaccinationReminders", "isVaccinationSnoozed(prefs)"],
  ];
  for (const [name, src, signature, check] of cases) {
    it(`${name} leaves a pending snooze alone`, () => {
      const b = body(src, signature);
      expect(b, `${name} sync body found`).not.toBe("");
      expect(b, `${name} checks its snooze`).toContain(check);
      expect(b, "returns before scheduling").toMatch(/snoozed: true/);
      // A cancel in the "reminders disabled" branch is correct and may come
      // first; what matters is that an active snooze returns before any of the
      // later due/soonest cancels can clear its alarm.
      expect(b).toMatch(/return \{ scheduled: false, snoozed: true \};/);
    });
  }
});

describe("an overdue vaccination is announced once per process", () => {
  const b = body(VACCINATION, "export async function syncVaccinationReminders");

  it("uses the shared once-per-process helper", () => {
    expect(VACCINATION).toMatch(
      /import \{ shouldAnnounceDue, markDueAnnounced, clearDueAnnounced \} from "\.\/dueNotificationOnce"/,
    );
    expect(b).toMatch(/shouldAnnounceDue\("vaccination", signature\)/);
    expect(b).toMatch(/markDueAnnounced\("vaccination", signature\)/);
  });

  it("the guard sits before the schedule call", () => {
    const guard = b.indexOf('shouldAnnounceDue("vaccination"');
    const schedule = b.indexOf("scheduleNotification(");
    expect(guard, "guard found").toBeGreaterThan(-1);
    expect(schedule, "schedule found").toBeGreaterThan(-1);
    expect(guard).toBeLessThan(schedule);
  });
});
