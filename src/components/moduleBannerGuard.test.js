// moduleBannerGuard.test.js — BACKLOG 0b (24 Nov 2026).
//
// The audit found the Medication banner was already the standard, but the
// structure lived as a copy in that one file. This guard locks the shared
// component's contract so the next module cannot quietly reintroduce a
// local banner with a different icon order or a missing safe-area pair:
//
//   Search -> Select -> module-specific actions -> Settings -> Quick Exit
//
// It also asserts the two modules migrated in the first staged pass really
// use it, and that the shared per-tab header takes its offset from the one
// STICKY_SUBHEADING_TOP token rather than retyping it.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel) => readFileSync(path.join(process.cwd(), rel), "utf8");
const BANNER = read("src/components/ModuleBanner.jsx");
const TABS = read("src/components/TabStickyHeader.jsx");
const MED = read("src/modules/SHOS_Medication_Dashboard_Prototype.jsx");
const CONTACTS = read("src/modules/SHOS_Contacts_Prototype.jsx");
const ENCOUNTERS = read("src/modules/SHOS_Encounters_Prototype.jsx");
const HEALTHCARE = read("src/modules/SHOS_Healthcare_Prototype.jsx");

describe("BACKLOG 0b shared module banner", () => {
  it("owns the icon order: Search, Select, module extras, Settings, Quick Exit", () => {
    const at = (token) => {
      const i = BANNER.indexOf(token);
      expect(i, `missing ${token}`).toBeGreaterThan(-1);
      return i;
    };
    expect(at("{onSearch && ("))
      .toBeLessThan(at("{select}"));
    expect(at("{select}"))
      .toBeLessThan(at("{extras}"));
    expect(at("{extras}"))
      .toBeLessThan(at("{settings}"));
    expect(at("{settings}"))
      .toBeLessThan(at("{onQuickExit && <QuickExitButton"));
  });

  it("gives the banner Search a real button contract, not a decorative icon", () => {
    expect(BANNER).toMatch(/role="button"/);
    expect(BANNER).toMatch(/tabIndex=\{0\}/);
    expect(BANNER).toMatch(/aria-label=\{searchLabel\}/);
    expect(BANNER).toMatch(/onKeyDown=\{\(e\) =>/);
    expect(BANNER).toMatch(/e\.key === "Enter" \|\| e\.key === " "/);
  });

  it("keeps the tab row inside the same sticky wrapper when supplied", () => {
    expect(BANNER).toMatch(/\{children && <div style=\{\{ background: bg/);
    expect(MED).toMatch(/<ModuleBanner[\s\S]*?role="tablist"[\s\S]*?<\/ModuleBanner>/);
  });

  it("converted modules render the shared banner with their own accents", () => {
    for (const [src, accent] of [
      [MED, "accent={T.medsBlue}"],
      [CONTACTS, "accent={T.contactsBanner}"],
      [ENCOUNTERS, "accent={T.encountersPink}"],
    ]) {
      expect(src).toMatch(/import ModuleBanner/);
      expect(src).toMatch(/<ModuleBanner\b/);
      expect(src.includes(accent)).toBe(true);
      expect(src).toMatch(/onSearch=/);
      expect(src).toMatch(/onQuickExit=\{onQuickExit\}/);
    }
  });

  it("converted modules' banner Search focuses the real field, not a duplicate", () => {
    for (const [src, ref, placeholder] of [
      [CONTACTS, "contactSearchInputRef", 'placeholder="Search contacts"'],
      [ENCOUNTERS, "encounterSearchInputRef", 'placeholder="Search encounters"'],
    ]) {
      expect(src).toMatch(new RegExp(`const ${ref} = useRef\\(null\\)`));
      expect(src).toMatch(new RegExp(`${ref}\\.current\\?\\.focus\\(\\)`));
      expect(src).toMatch(new RegExp(`<input ref=\\{${ref}\\}`));
      expect(src).toMatch(new RegExp(placeholder.replace(/"/g, '\\"')));
    }
  });

  it("Encounters migrated its action bar into the shared TabStickyHeader", () => {
    expect(ENCOUNTERS).toMatch(/import TabStickyHeader/);
    expect(ENCOUNTERS).toMatch(/<TabStickyHeader\b/);
    expect(ENCOUNTERS).toMatch(/<\/TabStickyHeader>/);
    // The detail header is deliberately not a module banner: it keeps its
    // own in-flow shape and must not be converted to ModuleBanner.
    expect(ENCOUNTERS.match(/<ModuleBanner\b/g) || []).toHaveLength(1);
  });

  it("ModuleBanner exposes the measurement escape hatches without changing its defaults", () => {
    expect(BANNER).toMatch(/ref=\{headerRef\}/);
    expect(BANNER).toMatch(/\.\.\.outerStyle/);
    expect(BANNER).toMatch(/\{notchBand\}/);
    expect(BANNER).toMatch(/padding: childrenPadding/);
    expect(BANNER).toMatch(/gap: actionsGap/);
    expect(BANNER).toMatch(/childrenPadding = "6px 16px 0"/);
    expect(BANNER).toMatch(/actionsGap = 14/);
  });

  it("Healthcare keeps its measured two-band header geometry", () => {
    expect(HEALTHCARE).toMatch(/import ModuleBanner/);
    expect(HEALTHCARE).toMatch(/<ModuleBanner\b/);
    expect(HEALTHCARE.match(/<ModuleBanner\b/g) || []).toHaveLength(1);
    // The ref must stay on the element whose offsetHeight is written to
    // --shos-sticky-header-h; six embedded detail bars read that variable.
    expect(HEALTHCARE).toMatch(/headerRef=\{healthcareHeaderRef\}/);
    // No default border/radius/overflow: they would change the measured
    // height and clip the absolutely-positioned More menu.
    expect(HEALTHCARE).toMatch(/outerStyle=\{\{ borderBottom: "none", borderRadius: "0", overflow: "visible" \}\}/);
    // Original inner DOM, padding and icon gap, preserved byte for byte.
    expect(HEALTHCARE).toMatch(/childrenPadding="0"/);
    expect(HEALTHCARE).toMatch(/actionsGap=\{4\}/);
    expect(HEALTHCARE).toMatch(/<div style=\{\{ padding: "8px 16px 8px" \}\}>/);
    expect(HEALTHCARE).toMatch(/data-notch-band="1"/);
    expect(HEALTHCARE).toMatch(/role="tablist"/);
    expect(HEALTHCARE).toMatch(/More ▾/);
    // Healthcare has no module-wide search; a banner Search would be
    // decoration that duplicates the sub-tab-local filters.
    expect(HEALTHCARE).not.toMatch(/onSearch=/);
  });

  it("TabStickyHeader takes its offset from the one shared token", () => {
    expect(TABS).toMatch(/import \{ STICKY_SUBHEADING_TOP \} from "\.\.\/calculations\/designTokens"/);
    expect(TABS).toMatch(/top: `calc\(var\(--shos-top-banner-h, 0px\) \+ var\(--shos-sticky-subheading-h, \$\{STICKY_SUBHEADING_TOP\}\)\)`/);
    expect(TABS).not.toMatch(/\+ 58px/);
    expect(TABS).toMatch(/padding = "10px 16px 4px"/);
  });

  it("every module banner paints its accent under the notch", () => {
    // 30 Nov device finding: only Healthcare had the band above its banner,
    // so the other three modules left a dark strip above their title colour.
    for (const [label, src] of [
      ["Medication", MED], ["Contacts", CONTACTS],
      ["Encounters", ENCOUNTERS], ["Healthcare", HEALTHCARE],
    ]) {
      expect(src, `${label}: notch band`).toMatch(/data-notch-band="1"/);
      // The band is absolutely positioned above the banner box; without an
      // overflow-visible outer wrapper it is clipped and invisible.
      expect(src, `${label}: band must not be clipped`).toMatch(/overflow: "visible"/);
    }
    // Tightening ordinary icon padding for Contacts must not shrink the
    // safety control: Quick Exit stays a 44px target on every screen.
    const quickExit = read("src/components/QuickExitButton.jsx");
    expect(quickExit).toMatch(/size=\{24\}/);
    // 3 Dec owner fix: the horizontal margin is negative on ALL sides so its
    // visual footprint matches the other four header icons (24px) while the
    // 44px touch target is unchanged. "-10px 0" left a 44px footprint and
    // made the gaps uneven.
    expect(quickExit).toMatch(/padding: 10, margin: "-10px"/);
  });

  it("Contacts header icons share one visual footprint", () => {
    // Owner flagged 3 Dec: measured centre gaps were 71/94/116/121px because
    // Search and Download used negative margins on all sides while Profile,
    // Settings and Quick Exit only negated the vertical ones. All five now
    // use all-side negative margins: 24px visual footprint, 40/44px hit area.
    const banner = read("src/components/ModuleBanner.jsx");
    const contacts = read("src/modules/SHOS_Contacts_Prototype.jsx");
    expect(banner, "banner Search uses all-side negative margins").toMatch(
      /marginTop: -8, marginRight: -8, marginBottom: -8, marginLeft: -8/,
    );
    expect(contacts, "Download uses all-side negative margins").toMatch(
      /marginTop: -8, marginRight: -8, marginBottom: -8, marginLeft: -8/,
    );
    const negativeMarginIcons = contacts.match(/margin: "-8px"/g) || [];
    expect(negativeMarginIcons.length, "Profile and Settings both changed").toBe(2);
    expect(contacts, "no vertical-only margin remains on the header icons").not.toMatch(
      /margin: "-8px 0"/,
    );
  });

  it("Select matches the compact Filter pill beside it", () => {
    const contacts = read("src/modules/SHOS_Contacts_Prototype.jsx");
    const filterAt = contacts.indexOf("Filter{activeFilterCount");
    const selectAt = contacts.indexOf("selectMode ? tr(\"common.done\"");
    expect(filterAt, "Filter pill found").toBeGreaterThan(-1);
    expect(selectAt, "Select control found").toBeGreaterThan(filterAt);
    const row = contacts.slice(filterAt - 900, selectAt + 200);
    const pills = row.match(/padding: "4px 8px"/g) || [];
    expect(pills.length, "both controls use the same compact padding").toBeGreaterThanOrEqual(2);
    expect(row.slice(row.indexOf("selectMode ? tr(\"common.done\"") - 600)).not.toMatch(
      /minHeight: 44/,
    );
  });
});
