// AboutScreen — extracted verbatim from src/modules/SHOS_Settings_Prototype.jsx
// (24 Sep 2026 settings split). Behavior unchanged; only the file moved.
import React, { useRef, useEffect } from "react";
import packageJson from "../../../package.json";
const APP_VERSION = packageJson.version;
import { FONT_FAMILY, NEUTRAL_DARK as DARK } from "../../calculations/designTokens";
import { CaretLeftIcon as ChevronLeft } from "@phosphor-icons/react";
import { ACCENTS, NEUTRAL, RADIUS, TYPE, resolveDarkAccent } from "../../calculations/designTokens";
import { useDarkModePreference } from "../../calculations/darkModePreference";
import { useIsDesktopWidth } from "../../calculations/responsive";
import { useTranslation } from "../../i18n/index.js";
import { useEscapeToClose } from "../../components/useEscapeToClose";

export function AboutScreen({ onClose }) {
  const { t } = useTranslation();
  const [darkMode] = useDarkModePreference();
  const dialogRef = useRef(null);
  useEffect(() => { dialogRef.current?.focus(); }, []);
  // AX2 (25 Nov): Escape closes this read-only dialog; the shared hook owns
  // topmost-only handling so a stacked confirm still wins over this screen.
  useEscapeToClose(onClose);
  // ADDED — real audit finding (desktop full-width sweep): this
  // screen's minimal content (one short card + a couple of centered
  // lines) has nothing to grid or column — a maxWidth cap + center is
  // the appropriate treatment here, same as Guide/Glossary's own
  // measure-cap precedent.
  const isDesktopWidth = useIsDesktopWidth();

  return (
    <div ref={dialogRef} role="dialog" aria-label={t("about.title", "About")} tabIndex={0} style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", paddingBottom: "calc(80px + env(safe-area-inset-bottom))", background: darkMode ? DARK.bg : NEUTRAL.bg, zIndex: 220, overflowY: "auto", fontFamily: FONT_FAMILY }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 16, position: "sticky", top: 0, background: darkMode ? DARK.bg : NEUTRAL.bg, borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}><div aria-hidden="true" data-notch-band="1" style={{ position: "absolute", left: 0, right: 0, bottom: "100%", height: "env(safe-area-inset-top)", background: darkMode ? DARK.bg : NEUTRAL.bg, pointerEvents: "none" }} />
        <ChevronLeft size={22} color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} style={{ cursor: "pointer" }} onClick={onClose} role="button" tabIndex={0} aria-label={t("common.back", "Back")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} />
        <h1 style={{ ...TYPE.subScreenTitle, margin: 0, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{t("about.title", "About")}</h1>
      </div>
      <div style={isDesktopWidth ? { padding: 16, maxWidth: 480, margin: "0 auto" } : { padding: 16 }}>
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          {/* ADDED 18 Nov 2026 (owner): the real app icon above the name — same
              pwa-512.png the PWA/favicon/onboarding use, not a second drawing. */}
          <img src={`${import.meta.env.BASE_URL}pwa-512.png`} alt="" aria-hidden="true"
            style={{ width: 72, height: 72, borderRadius: 18, margin: "0 auto 12px", display: "block" }} />
          <div style={{ ...TYPE.recordTitle, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, marginBottom: 4 }}>{t("about.appName", "SHOS")}</div>
          {/* Expansion deliberately left open (owner preference) — do not spell
              out "sexual" in the registered-name-style line. */}
          <div style={{ fontSize: 12, color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled }}>{t("about.appSubtitle", "Sexual Health Operating System")}</div>
        </div>
        {/* ADDED 16 Nov 2026 — the tour's About step opens THIS screen, so
            its spotlight must anchor here. It used to target the "About" row
            in the Settings list underneath, which is hidden once the screen
            opens — the ring landed on an empty box with nothing in it. */}
        <div data-tour="about-screen" style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), borderRadius: RADIUS.md, overflow: "hidden" }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}>
            <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.version", "Version")}</span>
            {/* CHANGED — real ask: was hardcoded placeholder, now reads
                the actual version from package.json rather than a
                second, easy-to-forget copy of the same number. */}
            <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, fontWeight: 600 }}>{APP_VERSION}</span>
          </div>
          {/* ADDED — real ask: "getting version back to fixes already
              done" — package.json's version had genuinely never been
              bumped since the first commit, so this row alone couldn't
              tell you which of many real builds was installed. Build
              (the actual short commit SHA, baked in automatically at
              build time via vite.config.js — see its own comment)
              never goes stale the way a manually-remembered version
              bump would. */}
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}>
            <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.build", "Build")}</span>
            <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, fontWeight: 600, fontFamily: "'JetBrains Mono', monospace" }}>
              {typeof __BUILD_SHA__ !== "undefined" ? __BUILD_SHA__ : "dev"}
              {typeof __BUILD_DATE__ !== "undefined" && (
                <span style={{ display: "block", fontSize: 11, fontWeight: 400, color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled, fontFamily: FONT_FAMILY }}>
                  {new Date(__BUILD_DATE__).toLocaleString()}
                </span>
              )}
            </span>
          </div>
          {/* ADDED Phase 3 — streamlined download/update: install / open
              entry point. Points at the platform-aware landing page
              (public/landing.html, served by the GitHub Pages deploy) so
              new users have one clear install path and existing users have
              a direct "go get it" route from Settings > About. Debug builds
              stay off this page by design (direct releases link only). */}
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}>
            <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.install", "Install / open on this device")}</span>
            <a href="https://drwho2001.github.io/SHOS-V2/landing.html" target="_blank" rel="noreferrer" style={{ fontSize: TYPE.control.fontSize, color: darkMode ? resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5") : ACCENTS.medication, fontWeight: 600 }}>
              {t("about.installCta", "Get the app")}
            </a>
          </div>
          {/* CHANGED — real fix: pointed at the old private repo this
              project moved off of — the public repo everyone's actual
              builds/releases now come from is SHOS-V2. */}
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}>
            <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.repository", "Repository")}</span>
            <a href="https://github.com/drwho2001/SHOS-V2" target="_blank" rel="noreferrer" style={{ fontSize: TYPE.control.fontSize, color: darkMode ? resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5") : ACCENTS.medication, fontWeight: 600 }}>
              {t("about.github", "GitHub")}
            </a>
          </div>
          {/* ADDED — real ask: link the no-install web version alongside
              the native app's own version/repo info, for anyone on iOS
              or a computer who can't install the APK. */}
           <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px" }}>
             <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.webApp", "Web app (iPhone / computer)")}</span>
             <a href="https://drwho2001.github.io/SHOS-V2/" target="_blank" rel="noreferrer" style={{ fontSize: TYPE.control.fontSize, color: darkMode ? resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5") : ACCENTS.medication, fontWeight: 600 }}>
               {t("about.open", "Open")}
             </a>
           </div>
           <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderTop: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}>
             <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.checkUpdates", "Check for updates")}</span>
             <a href="https://github.com/drwho2001/SHOS-V2/releases/download/latest/SHOS.apk" target="_blank" rel="noreferrer" style={{ fontSize: TYPE.control.fontSize, color: darkMode ? resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5") : ACCENTS.medication, fontWeight: 600 }}>
               {t("about.latest", "Latest")}
             </a>
           </div>
           
         </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderTop: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), marginTop: 8, marginBottom: 8 }}>
          <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{t("about.sendFeedback", "Report a problem / send feedback (email)")}</span>
          <a href="mailto:adminshos@gmail.com?subject=SHOS%20feedback" style={{ fontSize: TYPE.control.fontSize, color: darkMode ? resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5") : ACCENTS.medication, fontWeight: 600 }}>
            {t("about.email", "Email")}
          </a>
        </div>
        <div style={{ fontSize: 11, color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled, textAlign: "center", marginTop: 16 }}>
          {t("about.footer", "Local-first — health records stay on this device. Network features are disclosed in Settings.")}
        </div>
      </div>
    </div>
  );
}

// ADDED 22 Sep 2026 — Home-screen widgets with per-widget privacy tiers
// (Full / Redacted / Off). Widgets show on lock screen so default is
// Redacted (counts + "Next: 08:00" only, no names). Full tier shows
// medication/appointment names; Off disables the widget entirely.

export default AboutScreen;
