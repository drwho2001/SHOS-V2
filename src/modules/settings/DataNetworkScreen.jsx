// DataNetworkScreen — extracted verbatim from src/modules/SHOS_Settings_Prototype.jsx
// (24 Sep 2026 settings split). Behavior unchanged; only the file moved.
import React, { useState, useEffect, useRef } from "react";
import { FONT_FAMILY, NEUTRAL_DARK as DARK } from "../../calculations/designTokens";
import { CaretLeftIcon as ChevronLeft } from "@phosphor-icons/react";
import { ACCENTS, NEUTRAL, RADIUS, TYPE } from "../../calculations/designTokens";
import { useDarkModePreference } from "../../calculations/darkModePreference";
import { useReducedMotion } from "../../calculations/useReducedMotion";
import { useLoadedState } from "../../calculations/loadedRepositoryState";
import { AppPreferencesRepository, DEFAULT_APP_PREFERENCES } from "../../repositories/appPreferencesRepository";
import { useTranslation } from "../../i18n/index.js";
import { useEscapeToClose } from "../../components/useEscapeToClose";

export function DataNetworkScreen({ onClose }) {
  const { t } = useTranslation();
  const [darkMode] = useDarkModePreference();
  const reducedMotion = useReducedMotion();
  const [prefs, setPrefs] = useLoadedState(() => AppPreferencesRepository.getPreferences(), [], DEFAULT_APP_PREFERENCES);
  const dialogRef = useRef(null);
  useEffect(() => { dialogRef.current?.focus(); }, []);
  // AX2 (25 Nov): Escape closes this settings dialog.
  useEscapeToClose(onClose);

  const toggleAddressLookup = async () => {
    setPrefs(await AppPreferencesRepository.update({ addressLookupEnabled: !prefs.addressLookupEnabled }));
  };
  const toggleUpdateCheck = async () => {
    setPrefs(await AppPreferencesRepository.update({ updateCheckEnabled: !prefs.updateCheckEnabled }));
  };
  // ADDED 16 Sep 2026 — real ask: a third disclosed exception, see
  // appPreferencesRepository.js's own errorReportEndpoint comment.
  // Local-only draft state so every keystroke doesn't write to
  // storage — committed onBlur, same pattern as every other free-text
  // preference field in this file.
  const [endpointDraft, setEndpointDraft] = useState(prefs.errorReportEndpoint);
  useEffect(() => { setEndpointDraft(prefs.errorReportEndpoint); }, [prefs.errorReportEndpoint]);
  const commitEndpoint = async () => {
    const trimmed = endpointDraft.trim();
    if (trimmed === prefs.errorReportEndpoint) return;
    setPrefs(await AppPreferencesRepository.update({ errorReportEndpoint: trimmed }));
  };

  const row = (label, enabled, onToggle, description) => (
    <div style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), borderRadius: RADIUS.md, padding: 16, marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{label}</span>
        <div onClick={onToggle} role="switch" tabIndex={0} aria-checked={enabled} aria-label={label}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
          style={{ width: 44, height: 26, borderRadius: 999, background: enabled ? ACCENTS.home : (darkMode ? DARK.border : NEUTRAL.border), position: "relative", cursor: "pointer", transition: reducedMotion ? "none" : "background 0.15s", flexShrink: 0 }}>
          <div style={{ width: 20, height: 20, borderRadius: "50%", background: "#FFFFFF", boxShadow: "0 1px 2px rgba(0,0,0,.4)", position: "absolute", top: 3, left: enabled ? 21 : 3, transition: reducedMotion ? "none" : "left 0.15s" }} />
        </div>
      </div>
      <div style={{ fontSize: 11, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary }}>{description}</div>
    </div>
  );

  return (
    <div ref={dialogRef} role="dialog" aria-label={t("dataNetwork.title", "Data & network")} tabIndex={0} style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", paddingBottom: "calc(80px + env(safe-area-inset-bottom))", background: darkMode ? DARK.bg : NEUTRAL.bg, zIndex: 220, overflowY: "auto", fontFamily: FONT_FAMILY }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 16, position: "sticky", top: 0, background: darkMode ? DARK.bg : NEUTRAL.bg, borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border) }}><div aria-hidden="true" data-notch-band="1" style={{ position: "absolute", left: 0, right: 0, bottom: "100%", height: "env(safe-area-inset-top)", background: darkMode ? DARK.bg : NEUTRAL.bg, pointerEvents: "none" }} />
        <ChevronLeft size={22} color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} style={{ cursor: "pointer" }} onClick={onClose} role="button" tabIndex={0} aria-label={t("common.back", "Back")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} />
        <h1 style={{ ...TYPE.subScreenTitle, margin: 0, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{t("dataNetwork.title", "Data & network")}</h1>
      </div>
      <div style={{ padding: 16 }}>
        <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 16 }}>
          {t("dataNetwork.intro", "Health records stay on this device. Three disclosed outbound paths are listed here: address lookup, update checks, and an optional problem-report endpoint. The first two are on by default; the report endpoint is blank until you set it.")}
        </div>
        {row(
          t("dataNetwork.addressLookup", "Address lookup"),
          prefs.addressLookupEnabled,
          toggleAddressLookup,
          t("dataNetwork.addressLookupDesc", "Address lookup is UK-focused. \u201cUse current location\u201d and address autocomplete (Contacts, My Profile, Clinic Visits, Encounters) send a typed address or your GPS coordinates to OpenStreetMap's free Nominatim service; a typed UK postcode may also be checked with the free postcodes.io service. Only the typed address, postcode or your coordinates are sent — no health data. Off: you can still type an address by hand, just without suggestions or auto-lookup.")
        )}
        {row(
          t("dataNetwork.updateCheck", "Check for app updates"),
          prefs.updateCheckEnabled,
          toggleUpdateCheck,
          t("dataNetwork.updateCheckDesc", "On Android and web/PWA, checks public release metadata for a newer build. Reveals your IP address to the release host, nothing else. Off: you can still check manually from About.")
        )}
        <div style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), borderRadius: RADIUS.md, padding: 16 }}>
          <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, marginBottom: 4 }}>{t("dataNetwork.sendReports", "Send problem reports")}</div>
          <div style={{ fontSize: 11, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 8 }}>
            {t("dataNetwork.sendReportsDesc", "Settings > Developer tools > Error log's own \"Report a problem\" box always saves your note on-device. If you set a URL here, tapping Send there ALSO sends just that typed text to it directly \u2014 no export step, no email client, and nothing else about you or your device. Leave blank to keep it local-only.")}
          </div>
          <input
            type="url"
            value={endpointDraft}
            onChange={(e) => setEndpointDraft(e.target.value)}
            onBlur={commitEndpoint}
            placeholder={t("dataNetwork.endpointPlaceholder", "https://\u2026")}
            style={{ width: "100%", boxSizing: "border-box", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, padding: 8, borderRadius: RADIUS.sm, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), background: darkMode ? DARK.bg : "#FFFFFF", color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}
          />
        </div>
      </div>
    </div>
  );
}

// ADDED 26 Aug 2026 — real ask: design/preferences section for colour
// scheme, ability to customize a module's base colour. See
// moduleColorRepository.js for the actual mechanism (merged into
// ACCENTS at load time) and its honest note on why a change here
// takes effect on next reload, not instantly.

export default DataNetworkScreen;
