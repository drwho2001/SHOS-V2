import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel) => readFileSync(path.join(process.cwd(), rel), "utf8");
const MEDS = read("src/calculations/medicationReminderSync.js");
const REFILL = read("src/calculations/refillReminderSync.js");
const APP = read("src/App.jsx");

describe("native due-now notifications cannot re-arm themselves", () => {
  it("both due-now syncs reserve an announcement by signature", () => {
    for (const [label, src, key, signature] of [
      ["meds", MEDS, "meds", "buildMedsSignature(due)"],
      ["refill", REFILL, "refill", "buildRefillSignature(needsRefill)"],
    ]) {
      expect(src, label).toMatch(/shouldAnnounceDue/);
      expect(src, label).toMatch(/markDueAnnounced/);
      expect(src, label).toMatch(/clearDueAnnounced/);
      expect(src, label).toContain(signature);
      expect(src, label).toContain(`"${key}"`);
    }
  });

  it("clears the reservation when the due state goes away", () => {
    expect(MEDS).toMatch(/if \(due\.length === 0\) clearDueAnnounced\("meds"\)/);
    expect(REFILL).toMatch(/clearDueAnnounced\("refill"\)/);
  });

  it("keeps a snoozed refill alarm alive instead of cancelling it", () => {
    expect(REFILL).toMatch(/hasActiveRefillSnooze\(prefs\)/);
    expect(REFILL).toMatch(/if \(!snoozed\) await cancelNotification\(NOTIFICATION_IDS\.refillReminder\)/);
    expect(read("src/repositories/medicationPreferencesRepository.js")).toMatch(/export function hasActiveRefillSnooze/);
  });

  it("still records real deliveries while gating the re-check", () => {
    expect(APP).toMatch(/if \(shouldRecheckOnDelivery\(notification\)\) checkDueMeds\(\)/);
    expect(APP).toMatch(/NotificationHistoryRepository\.record\(/);
  });
});
