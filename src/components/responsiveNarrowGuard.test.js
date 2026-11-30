// responsiveNarrowGuard.test.js — RS2, 28 Nov 2026.
//
// Browser measurement at 360x780 found two real defects that the full-suite
// green could not see: the Medication module's root was 380px wide because
// `width:100%` sat beside `paddingRight:20` without border-box, so the whole
// screen could scroll sideways; and the shared banner's six-action row was
// 343px wide starting at x=114, clipping Settings and Quick Exit on Contacts.
// Both are one-line style contracts, guarded here so they cannot regress.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (f) => readFileSync(path.join(process.cwd(), f), "utf8");

describe("narrow-viewport layout", () => {
  it("Medication's width:100% root includes its own right padding", () => {
    const src = read("src/modules/SHOS_Medication_Dashboard_Prototype.jsx");
    const root = src.split("\n").find((l) => l.includes("paddingBottom: \"calc(90px + env(safe-area-inset-bottom) + 70px)\""));
    expect(root, "Medication root not found").toBeTruthy();
    expect(root).toMatch(/width: "100%"/);
    expect(root).toMatch(/boxSizing: "border-box"/);
    // 30 Nov: the right-only padding was pulling the banner and every
    // summary card short of the screen edge. boxSizing stays so the
    // full-width root cannot reintroduce the sideways scroll this guard
    // was written for.
    expect(root).not.toMatch(/paddingRight: 20/);
  });

  it("banner actions wrap instead of clipping Settings or Quick Exit", () => {
    const banner = read("src/components/ModuleBanner.jsx");
    const row = banner.split("\n").find((l) => l.includes("gap: actionsGap"));
    expect(row).toMatch(/display: "flex"/);
    expect(row).toMatch(/flexWrap: "wrap"/);
    expect(row).toMatch(/maxWidth: "100%"/);
    expect(row).toMatch(/justifyContent: "flex-end"/);
    // Icons are 44px hit boxes with -10px vertical margins, so a wrapped line
    // needs 20px of rowGap or the two lines' tap targets overlap.
    expect(row).toMatch(/rowGap: 20/);
    // Order still ends with Quick Exit, the safety affordance.
    expect(banner.indexOf("{settings}")).toBeLessThan(banner.indexOf("{onQuickExit && <QuickExitButton"));
  });
});
