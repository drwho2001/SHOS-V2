import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel) => readFileSync(path.join(process.cwd(), rel), "utf8");
const CONTACTS = read("src/modules/SHOS_Contacts_Prototype.jsx");
const APP = read("src/App.jsx");
const NOTIFICATIONS = read("src/storage/notificationService.js");
const REFILL = read("src/calculations/refillReminderSync.js");
const DOXY = read("src/calculations/doxyPepSync.js");

describe("Contacts banner Select moved to the list row", () => {
  it("no longer passes a Select slot to the shared banner", () => {
    const banner = CONTACTS.slice(CONTACTS.indexOf("<ModuleBanner"), CONTACTS.indexOf("</ModuleBanner>"));
    expect(banner).not.toMatch(/select=/);
    expect(banner).toMatch(/onSearch=\{openContactSearch\}/);
  });

  it("renders an accessible Select/Done control beside Filter", () => {
    expect(CONTACTS).toMatch(/contacts\.enterSelectMode/);
    expect(CONTACTS).toMatch(/contacts\.exitSelectMode/);
    expect(CONTACTS).toMatch(/common\.select/);
    expect(CONTACTS).toMatch(/selectMode \? exitSelectMode\(\) : setSelectMode\(true\)/);
    expect(CONTACTS).toMatch(/minHeight: 44/);
    for (const locale of ["en", "en-US"]) {
      const json = JSON.parse(read(`src/i18n/${locale}.json`));
      expect(json.contacts.enterSelectMode, locale).toBe("Enter selection mode");
      expect(json.contacts.exitSelectMode, locale).toBe("Exit selection mode");
    }
  });
});

describe("refill snooze is three days", () => {
  it("uses a matching notification action id and title", () => {
    expect(NOTIFICATIONS).toMatch(/snooze: "SNOOZE_REFILL_3D"/);
    expect(NOTIFICATIONS).toMatch(/id: REFILL_ACTIONS\.snooze, title: "Snooze 3 days"/);
    expect(NOTIFICATIONS).not.toMatch(/SNOOZE_REFILL_30/);
  });

  it("defaults both notification-tap paths to 4320 minutes", () => {
    expect(APP).toMatch(/const onRefillSnooze = async \(minutes = 4320, ids\)/);
    expect(REFILL).toMatch(/export async function handleSnoozeRefill\(minutes = 4320, ids = null\)/);
  });

  it("offers 2h, 1 day and 3 days for repeating meds; 3 days for PRN", () => {
    for (const minutes of ["120", "1440", "4320"]) {
      expect(APP, minutes).toMatch(new RegExp(`onRefillSnooze\\(${minutes}, repeatingRefillDue`));
    }
    expect(APP).toMatch(/onRefillSnooze\(4320, prnRefillDue/);
    expect(APP).toMatch(/>Snooze 3 days<\/button>/);
    expect(APP).not.toMatch(/onRefillSnooze\(30, prnRefillDue/);
  });

  it("leaves the time-critical DoxyPEP dose snooze at 30 minutes", () => {
    expect(DOXY).toMatch(/at: new Date\(Date\.now\(\) \+ 30 \* 60000\)/);
    expect(DOXY).toMatch(/return \{ minutes: 30 \}/);
    expect(NOTIFICATIONS).toMatch(/snooze: "SNOOZE_DOXY_30"/);
  });
});
