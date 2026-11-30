// SHOS_Encounters_Prototype.jsx — "Activity" screens (Doc 1 nav label) for
// the Encounter domain object (Doc 3 B2, Doc 4 §3). Self-contained, same
// pattern as the Contacts and Medication prototype files — its own theme
// constants and form primitives. One real shared UI component now exists
// (src/components/ConfirmDeleteCard.jsx) — extracted 10 Sep 2026 once
// Contacts, MenstrualHealth, and Timeline had all independently built the
// same inline delete-confirm card, exactly the "discover abstractions
// after multiple modules exist" threshold this file's own convention
// always pointed at.
//
// Reads/writes ONLY through EncounterRepository + encounterCalculations.js.
// Attendee picking reads ContactRepository (read-only here — Encounters
// never writes to a Contact record; the link is one-directional storage,
// as documented in encounterRepository.js).

import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, lazy, Suspense } from "react";
import ConfirmDeleteCard from "../components/ConfirmDeleteCard";
import ModuleBanner from "../components/ModuleBanner";
import TabStickyHeader from "../components/TabStickyHeader";
import EmptyState from "../components/EmptyState";
import UndoToast from "../components/UndoToast";
import { FormTabs } from "../components/FormTabs";
// ADDED 9 Oct 2026 (t052) — the point-of-use explanation for "2-1-1" and for
// the role chips' Vers/Switch, which the Glossary defines but this form used
// bare. See JargonNote.jsx for why it is a tap-to-reveal bubble and not an
// always-on line.
import { JargonNote } from "../components/JargonNote";
// ADDED 19 Aug 2026 — draft autosave, real fix for in-progress edits
// being lost on refresh. See draftStorage.js for the full reasoning.
import { saveDraft, loadDraft, clearDraft } from "../storage/draftStorage";
import { PlusIcon as Plus, EyeIcon as Eye, EyeSlashIcon as EyeSlash, CaretLeftIcon as ChevronLeft, DotsThreeVerticalIcon as MoreVertical, XIcon as X, ArchiveIcon as Archive, UsersIcon as Users, MapPinIcon as MapPin, HeartIcon as Heart, CheckIcon as Check, ArrowsClockwiseIcon as RefreshCcw, TrashIcon as Trash2, CrosshairIcon as Crosshair, FireIcon as FlameSmall, CoffeeIcon as Coffee, BedIcon as Bed, DropIcon as SaunaDrop, DropSlashIcon as DropSlash, ConfettiIcon as Confetti, CalendarIcon as Calendar, ClockIcon as Clock, StarIcon as Star, GearIcon as SettingsIcon } from "@phosphor-icons/react";
import { getCurrentLocationPlace, summarizePlaceName } from "../storage/locationService";
import { useEditUndo } from "../calculations/editUndoHelpers";
import { optionValue, optionLabel } from "../calculations/optionShape";
import { syncDoxyPepAlert } from "../calculations/doxyPepSync";
import { syncAllWidgets } from "../calculations/syncAllWidgets";
import { nowAsDateTimeLocalString, nowAsStoredDateTime, formatStoredDate, formatStoredDateTime, inDaysAsStoredDate } from "../calculations/dateInputHelpers";
import { fuzzyIncludes } from "../calculations/fuzzyMatch";
import { useLoadedState, useLoadedMemo } from "../calculations/loadedRepositoryState";
import {
  EncounterRepository, DEFAULT_ENCOUNTER,
  ENCOUNTER_TYPE_OPTIONS, MY_POSITION_OPTIONS, CUM_LOCATION_OPTIONS, MY_ROLE_OPTIONS,
  PREP_COVERAGE_OPTIONS, WOULD_MEET_AGAIN_OPTIONS,
  PROTECTION_FAILURE_OPTIONS, AFTERCARE_OPTIONS,
} from "../repositories/encounterRepository";
import { TrashRepository } from "../repositories/trashRepository";
import { EpisodeRepository } from "../repositories/episodeRepository";
import { exportRecordAsFile } from "../storage/recordExportService";
import { timeOfDay, sortByDateDesc, formatRelativeDate } from "../calculations/encounterCalculations";
import { formatEncounterLocation } from "../calculations/encounterLocationLabel.js";
import { inferProtectionContext, findPrEPMedication, resolveDoxyPepDisplay } from "../calculations/encounterProtectionContext";
import { findDoxyPepMedication } from "../calculations/doxyPepCalculations";
import { MedicationRepository } from "../repositories/medicationRepository";
import { LogRepository } from "../repositories/logRepository";
import { ContactRepository } from "../repositories/contactRepository";
import { useAnonymiseMode, ANONYMISED } from "../calculations/anonymiseDisplay";
import { TestingRepository } from "../repositories/testingRepository";
// New 18 Aug 2026: real registries now exist for these fields — replaces
// the free-text TagField stubs used until this session.
import { KinkRegistry, KINK_ROLE_OPTIONS, resolveKinkSynonym, analyzeKinkEntry, getKinkRoleOptions, getKinkDetailPack } from "../registries/kinkRegistry";
// ADDED — real fix: same normalizeTag Contacts already uses, imported
// here rather than duplicated — it's a pure, generic text utility, not
// Contacts-specific, matching how other pure calculation helpers
// (formatRelativeDate etc.) are already shared cross-module in this
// codebase.
import { normalizeTag } from "../calculations/contactCalculations";
import { ChemsRegistry, resolveChemSynonym } from "../registries/chemsRegistry";
import { ProtectionRegistry } from "../registries/protectionRegistry";
import { SymptomsRegistry } from "../registries/symptomsRegistry";
import { LocationsRepository } from "../repositories/locationsRepository";
import { SessionRepository } from "../repositories/sessionRepository";
// ADDED — real bug report: Anonymise mode (see privacySettingsRepository.js)
// masked Contacts' own name/address/etc. but Encounters still showed the
// real linked-attendee name on cards and in the detail view — the same
// identity the mode exists to hide, just reachable from a different
// module. Scoped narrowly to attendee names, matching exactly what was
// reported (not location/kinks — those weren't part of the report and
// privacySettingsRepository.js's own base tier is Contact-field-specific).
import { PrivacySettingsRepository, DEFAULT_PRIVACY_SETTINGS } from "../repositories/privacySettingsRepository";
import { AppPreferencesRepository, DEFAULT_APP_PREFERENCES } from "../repositories/appPreferencesRepository";
const EncountersSettingsScreen = lazy(() => import("./settings/EncountersSettingsScreen"));
import { useEscapeToClose } from "../components/useEscapeToClose";
// CHANGED 20 Aug 2026 — real design-unification pass: values read
// from the shared designTokens.js source of truth instead of being
// retyped here, so this screen can't silently drift from every other
// module's "same" color/radius. See designTokens.js.
import { FONT_FAMILY, NEUTRAL, NEUTRAL_DARK, ACCENTS, ACTION, ACTION_TEXT_SAFE, RADIUS, TYPE, resolveDarkAccent } from "../calculations/designTokens";
import { collapseChips } from "../calculations/chipVisibility";
import { useDarkModePreference } from "../calculations/darkModePreference";
import { useTranslation } from "../i18n/index.js";
import { useIsDesktopWidth } from "../calculations/responsive";
import { groupConsecutive, monthLabel } from "../calculations/dateGrouping";
import { sessionTally, chronologicalSessionEncounters } from "../calculations/sessionTally";
import { useRegistryUsage, sortByUsage } from "../calculations/registryUsage";
import { hasBarrierMethod, isProtectionNonAnswer, canonicalProtectionNames, NO_BARRIER_LABEL } from "../calculations/protectionBarrier";
import { buildAnonymousContacts } from "../calculations/anonymousContacts";

// CHANGED 15 Sep 2026 — real bug found: these were plain module-level
// `const`s, baking in ACCENTS.encounters/ACTION.red/ACTION.green at
// IMPORT time — before App.jsx's own bootReady gate ever resolves the
// real ModuleColorRepository overrides (the colour-blind-safe palette
// toggle included). This is the exact same bug already found and fixed
// for Measurements/MenstrualHealth during the Phase 3 storageAdapter
// conversion (see CLAUDE.md's own "Phase 3" entry) — that sweep's own
// "no other instances" conclusion turned out to be wrong; this file was
// missed. Converted to functions, called fresh per-render (matching how
// `T` itself is already recomputed every render), same fix as those two
// files.
function buildLight() {
  return {
    ...NEUTRAL,
    encountersPink: ACCENTS.encounters, actionRed: ACTION.red, actionGreen: ACTION.green,
    medication: ACCENTS.medication,
    // ADDED 10 Sep 2026 — see Contacts.jsx's own comment: darker stand-ins
    // for actionRed/actionGreen-as-text-on-its-own-tint only (encountersPink
    // already clears 4.5:1 in that pattern and needs no variant).
    actionRedText: ACTION_TEXT_SAFE.red, actionGreenText: ACTION_TEXT_SAFE.green,
    navActive: ACCENTS.encounters, fabBg: ACCENTS.encounters, fabIcon: "#FFFFFF",
  };
}
// Dark mode, on Medication's DARK basis — see Contacts' own comment
// for the full reasoning. encountersPink (#8D3B7A) is a dark, fairly
// desaturated purple — good on white, too low-contrast as text/fills
// against a near-black dark surface, so brightened here specifically
// (same reason Medication's own accent needed a dark-mode variant).
// CHANGED — real ask: the previous brightened value (#C77BB5) read as
// too lilac/muted; user tried several neon-plum candidates and picked
// "#D370C7" as the new default.
// CHANGED AGAIN — real architecture fix: that was a fixed literal,
// completely ignoring a customised colour (ACCENTS.encounters/
// ACTION.red/ACTION.green) the moment dark mode was on.
// resolveDarkAccent() keeps this exact "#D370C7" default (and
// actionRed/actionGreen's own existing defaults) unless the user
// actually customises that colour — only then does dark mode switch
// to a live-derived brightened variant of their real choice. See
// designTokens.js's own comment for the full reasoning.
function buildDark() {
  return {
    ...NEUTRAL_DARK,
    encountersPink: resolveDarkAccent("encounters", ACCENTS.encounters, "#D370C7"),
    actionRed: resolveDarkAccent("actionRed", ACTION.red, "#FF7A7E"), actionGreen: resolveDarkAccent("actionGreen", ACTION.green, "#5FD9A4"),
    medication: resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5"),
    // Dark mode's resolved actionRed/actionGreen already have real
    // headroom against a near-black background — no separate darker text
    // variant needed, so these just reuse the same values as above.
    actionRedText: resolveDarkAccent("actionRed", ACTION.red, "#FF7A7E"), actionGreenText: resolveDarkAccent("actionGreen", ACTION.green, "#5FD9A4"),
    navActive: resolveDarkAccent("encounters", ACCENTS.encounters, "#D370C7"), fabBg: resolveDarkAccent("encounters", ACCENTS.encounters, "#D370C7"), fabIcon: "#FFFFFF",
  };
}
const radius = RADIUS;
const ENCOUNTER_EDIT_TABS = [
  { key: "basics", label: "Basics" },
  { key: "activity", label: "Activity & protection" },
  { key: "health", label: "Health & notes" },
];

function loadEncounters() {
  return EncounterRepository.getAll();
}
function loadContacts() {
  return ContactRepository.getAll();
}
function loadSessions() {
  return SessionRepository.getAll();
}
// FIXED 28 Sep 2026 — Anonymise mode. The local `MASKED` constant and its
// "not exported from there, so duplicated here" comment are gone: the shared
// `anonymiseDisplay` module now exports the placeholder and the name rule in
// one place, which is the whole point of it. That duplication is how the two
// original copies (Contacts' and this one) were able to drift.
function contactName(contacts, id, anonymise = false) {
  if (anonymise) return ANONYMISED;
  const c = contacts.find((c) => c.id === id);
  return c ? (c.nickname || c.name) : "Unknown";
}

// ── Shared primitives (same shapes as Contacts/Medication files) ──

function SectionCard({ title, T, children }) {
  return (
    <div style={{ border: `1px solid ${T.border}`, borderRadius: radius.md, background: T.surface, padding: "4px 14px 14px", marginTop: 14 }}>
      <div style={{ ...TYPE.sectionLabel, color: T.encountersPink, paddingTop: 12, marginBottom: 2 }}>{title}</div>
      {children}
    </div>
  );
}

function TextField({ label, value, onChange, T, placeholder, type = "text" }) {
  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 4 }}>{label}</div>
      <input type={type} value={value ?? ""} aria-label={label}
        onChange={(e) => onChange(type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
        placeholder={placeholder}
        style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box" }} />
    </div>
  );
}

function DateTimeField({ label, value, onChange, T }) {
  const { t: tr } = useTranslation();
  // CHANGED — real bug found and fixed: this used to round-trip
  // through `new Date(...)`, which is safe for a well-formed ISO
  // string with a "Z" suffix (display side) but genuinely wrong for
  // the RAW datetime-local value on input — a string like
  // "2026-08-01T02:30" has no timezone marker, so `new Date()`
  // interprets it as LOCAL time and `.toISOString()` then converts to
  // UTC, silently shifting the typed hour by the DST offset (tested:
  // typing 02:30 in BST was being stored as 01:30). The user's own
  // explicit, repeated principle: whatever time is typed is correct
  // for his geography at that moment and must never be adjusted for
  // BST/UTC/DST after the fact. Fixed by treating both directions as
  // plain string manipulation — no Date object, no local-timezone
  // interpretation anywhere in this component.
  const inputVal = value ? value.slice(0, 16) : "";
  // ADDED — show the day of the week for the selected date, so the user
  // can see "Monday 30 Oct" rather than just "30 Oct".
  const dayName = value ? (() => {
    try {
      const d = new Date(value);
      if (isNaN(d.getTime())) return "";
      return d.toLocaleDateString(undefined, { weekday: "long" });
    } catch { return ""; }
  })() : "";
  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 12, color: T.textSecondary }}>{label}{dayName ? ` — ${dayName}` : ""}</div>
        {/* ADDED — real ask: "Now" quick-fill, device's real local
            date AND time — uses the datetime variant of the same
            shared helper, same safe reasoning as the fix just above. */}
        <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => onChange(`${nowAsDateTimeLocalString()}:00.000Z`)} style={{ fontSize: 11, fontWeight: 700, color: T.encountersPink, cursor: "pointer" }}>{tr("common.now", "Now")}</span>
      </div>
      <input type="datetime-local" value={inputVal} aria-label="Date & time"
        onChange={(e) => onChange(e.target.value ? `${e.target.value}:00.000Z` : "")}
        style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box" }} />
    </div>
  );
}

function SelectField({ label, value, onChange, options, T }) {
  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 4 }}>{label}</div>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label}
        style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box" }}>
        <option value="">—</option>
        {options.map((opt) => (<option key={optionValue(opt)} value={optionValue(opt)}>{optionLabel(opt)}</option>))}
      </select>
    </div>
  );
}

const DETAIL_VALUE_KEYS = ["count", "durationMinutes", "notes", "topHands", "topDepth", "bottomFingers", "bottomDepth", "bottomWidth", "depth", "width"];

function hasUserDetail(detail) {
  return DETAIL_VALUE_KEYS.some((key) => {
    const value = detail?.[key];
    if (value === null || value === undefined || value === "") return false;
    return !(key === "count" && Number(value) === 0);
  });
}

function KinkDetailEditor({ detail, kinkName, role = "", contacts, onChange, T, anonymise = false }) {
  const pack = getKinkDetailPack(kinkName);
  const [open, setOpen] = useState(() => hasUserDetail(detail));
  const change = (key) => (value) => onChange({ [key]: value });
  const showMeasure = pack === "hands" || pack === "penetration";
  const showTop = pack === "hands" && (role === "Top" || role === "Vers" || !role);
  const showBottom = pack === "hands" && (role === "bottom" || role === "Vers" || !role);
  return (
    <div style={{ marginTop: 8, padding: 10, border: `1px solid ${T.border}`, borderRadius: radius.sm, background: T.surfaceVariant }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: T.textPrimary }}>{kinkName || "Activity details"}</div>
        <div role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpen((value) => !value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((value) => !value); } }} style={{ fontSize: 11, color: T.contactsTeal, cursor: "pointer", textDecoration: "underline", minHeight: 44, display: "flex", alignItems: "center" }}>
          {open ? "Hide details" : "Add details"}
        </div>
      </div>
      {!open && <div style={{ fontSize: 11, color: T.textSecondary, marginTop: 3 }}>Optional. Tap to add counts, timing or notes.</div>}
      {open && (
        <>
          <AttendeePicker
            value={detail.participantIds || []}
            onChange={change("participantIds")}
            T={T}
            contacts={contacts}
            anonymise={anonymise}
          />
          {showTop && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.textSecondary, marginBottom: 4 }}>Top (you)</div>
              <TextField label="Hands" value={detail.topHands} onChange={change("topHands")} T={T} type="text" />
              <TextField label="Depth" value={detail.topDepth} onChange={change("topDepth")} T={T} type="text" />
            </div>
          )}
          {showBottom && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.textSecondary, marginBottom: 4 }}>Bottom (you)</div>
              <TextField label="Fingers" value={detail.bottomFingers} onChange={change("bottomFingers")} T={T} type="text" />
              <TextField label="Depth" value={detail.bottomDepth} onChange={change("bottomDepth")} T={T} type="text" />
              <TextField label="Width" value={detail.bottomWidth} onChange={change("bottomWidth")} T={T} type="text" />
            </div>
          )}
          {pack !== "hands" && showMeasure && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <TextField label="Depth (you)" value={detail.depth} onChange={change("depth")} T={T} type="text" />
              <TextField label="Width (you)" value={detail.width} onChange={change("width")} T={T} type="text" />
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <TextField label="Count" value={detail.count} onChange={change("count")} T={T} type="text" />
            <TextField label="Minutes" value={detail.durationMinutes} onChange={change("durationMinutes")} T={T} type="text" />
          </div>
          <TextField label="Notes" value={detail.notes} onChange={change("notes")} T={T} />
        </>
      )}
    </div>
  );
}

function MultiSelectChips({ label, value, onChange, options, T }) {
  // Long chip sets collapse behind "more"; chosen chips stay visible.
  const [showAllChips, setShowAllChips] = useState(false);
  const { shown, hiddenCount } = collapseChips(options, value, 8, showAllChips, optionValue);
  // optionValue/optLabel on EVERY use of `opt`, not only on the render.
  //
  // Rendering an object as a React child throws React error #31, which is at
  // least loud. The quieter failure is the one this guards: `value.includes(opt)`
  // is false forever, so the chip never lights up, and onChange([...value, opt])
  // STORES THE OBJECT into a field every other reader expects to hold strings.
  // Normalising at the boundary means an object-valued option can never reach
  // the stored array at all.
  const toggle = (opt) => {
    const v = optionValue(opt);
    const has = value.includes(v);
    onChange(has ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {shown.map((opt) => {
          const active = value.includes(optionValue(opt));
          return (
            <div key={optionValue(opt)} onClick={() => toggle(opt)} role="button" tabIndex={0} aria-pressed={active}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(opt); } }}
              style={{ padding: "5px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, cursor: "pointer", border: `1px solid ${active ? T.encountersPink : T.border}`, color: active ? T.encountersPink : T.textSecondary, background: active ? `${T.encountersPink}15` : "transparent" }}>
              {optionLabel(opt)}
            </div>
          );
        })}
        {(hiddenCount > 0 || showAllChips) && (
          <div role="button" tabIndex={0} aria-expanded={showAllChips} onClick={() => setShowAllChips((v) => !v)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowAllChips((v) => !v); } }}
            style={{ padding: "5px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 700, cursor: "pointer", border: `1px solid ${T.border}`, color: T.textSecondary }}>
            {showAllChips ? "less" : `more +${hiddenCount}`}
          </div>
        )}
      </div>
    </div>
  );
}

// ADDED 18 Aug 2026 — real feedback from the user, clarified over several
// rounds: "My position" options mix genuine giving/receiving pairs
// (Fingering, Oral, Rimming, Anal) with acts that have no natural
// directional role (Kissing, Cuddling, Groping, Mutual masturbation,
// Kink, Toys). A flat chip list made every pair repeat the word
// "giving"/"receiving" as text; the user's ask was two columns headed
// Giving/Receiving with just the act name in each, plus a third
// unsplit group below for the acts that don't have that split.
// Deliberately does NOT change the stored shape — MY_POSITION_OPTIONS
// is still one flat array of strings (e.g. "Rimming - giving"), this
// component just reads the " - giving"/" - receiving" suffix to decide
// which column an option belongs in, and treats anything without that
// suffix as the third group. No new data model needed for this.
function GivingReceivingChips({ label, value, onChange, options, T }) {
  const giving = [];
  const receiving = [];
  const neutral = [];
  options.forEach((opt) => {
    if (opt.endsWith(" - giving")) giving.push(opt.slice(0, -" - giving".length));
    else if (opt.endsWith(" - receiving")) receiving.push(opt.slice(0, -" - receiving".length));
    else neutral.push(opt);
  });

  const toggle = (fullValue) => {
    const has = value.includes(fullValue);
    onChange(has ? value.filter((v) => v !== fullValue) : [...value, fullValue]);
  };

  const Chip = ({ act, fullValue }) => {
    const active = value.includes(fullValue);
    return (
      <div onClick={() => toggle(fullValue)} role="button" tabIndex={0} aria-pressed={active}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(fullValue); } }}
        style={{ padding: "5px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, cursor: "pointer", border: `1px solid ${active ? T.encountersPink : T.border}`, color: active ? T.encountersPink : T.textSecondary, background: active ? `${T.encountersPink}15` : "transparent", textAlign: "center" }}>
        {act}
      </div>
    );
  };

  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 8 }}>{label}</div>
      <div style={{ display: "flex", gap: 14 }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ ...TYPE.sectionLabel, color: T.textDisabled }}>Giving/Top</div>
          {giving.map((act) => <Chip key={act} act={act} fullValue={`${act} - giving`} />)}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ ...TYPE.sectionLabel, color: T.textDisabled }}>Receiving/Bottom</div>
          {receiving.map((act) => <Chip key={act} act={act} fullValue={`${act} - receiving`} />)}
        </div>
      </div>
      {neutral.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.border}` }}>
          {neutral.map((opt) => <Chip key={opt} act={opt} fullValue={opt} />)}
        </div>
      )}
    </div>
  );
}

// Multi-select picker backed by a real registry (Kink/Chems/Protection/
// Symptoms) instead of freeform text. `value` is an array of registry
// IDs. Typing a name that already exists in the registry links to it
// (case-insensitively); typing a genuinely new name creates a new
// registry entry via findOrCreate — same "pick existing or type new"
// ergonomics the old TagField had, but now backed by a real linked
// entity instead of a bare string, closing the "Fist vs Fisting never
// matched" gap flagged back on 18 Aug.
// CHANGED — Phase 2 encryption groundwork: KinkRegistry/ChemsRegistry
// (whichever `registry` is passed here) are now async — allEntries
// loaded via useLoadedMemo instead of a plain render-body call;
// nameFor's archived-entry fallback resolved via a missingNames lookup
// instead of a synchronous getById() call; finalizeEntry/commit now
// await registry.findOrCreate(), and commit awaits analyzeEntry
// (analyzeKinkEntry, also now async).
function RegistryTagPicker({ label, value, onChange, T, registry, placeholder, excludeIds = [], trackRole = false, roleOptions = [], resolveSynonym = (x) => x, analyzeEntry = null, getRoleOptionsForKink = null, derivedChips = [] }) {
  const [draft, setDraft] = useState("");
  // ADDED 8 Nov 2026 — suggestions are now ordered by real use across every
  // form (see calculations/registryUsage.js), not registry order/A–Z. The old
  // "recent" comparison here compared against `value`, which is filtered out
  // of the candidate list two lines above, so it could never fire.
  const usage = useRegistryUsage(registry.storageKey);
  // ADDED — real ask: "did you mean...?" for a recognized typo or an
  // umbrella term, same mechanism now built and proven in Contacts.
  const [pendingSuggestion, setPendingSuggestion] = useState(null);
  const allEntries = useLoadedMemo(() => registry.getAll().then((all) => all.filter((e) => !e.isArchived)), [], []);
  const missingNames = useLoadedMemo(async () => {
    const selectedIdsForLookup = trackRole ? value.map((v) => v.kinkId) : value;
    const missingIds = selectedIdsForLookup.filter((id) => !allEntries.some((e) => e.id === id));
    const map = new Map();
    await Promise.all(missingIds.map(async (id) => { const e = await registry.getById(id); if (e) map.set(id, e.name); }));
    return map;
  }, [value, allEntries], new Map());
  const nameFor = (id) => allEntries.find((e) => e.id === id)?.name || missingNames.get(id) || "?";

  // ADDED 18 Aug 2026 — trackRole mode: `value` becomes an array of
  // {kinkId, role} selections instead of plain registry IDs — the user's
  // real per-session ask: "fisting happened" is enough on its own, with
  // an OPTIONAL role if he wants to note "I was fisting top" for that
  // specific encounter. Same mechanism as Contacts' Stated Kinks.
  const selectedIds = trackRole ? value.map((v) => v.kinkId) : value;
  const hasSelection = (id) => selectedIds.includes(id);

  // ADDED 18 Aug 2026 — visible tappable suggestions, matching the
  // pattern already used in Contacts/My Profile. This picker never had
  // them, relying only on the native <datalist> dropdown, which is easy
  // to type straight past without noticing — same gap already flagged
  // and fixed elsewhere.
  // CHANGED — real ask: "auto recognise as typing begins and narrow
  // down drop down searches... do this with any field appropriate,
  // like kinks". `draft` was never actually used to filter this list —
  // typing did nothing, it just showed the same static first-10 the
  // whole time. Reuses fuzzyIncludes() (fuzzyMatch.js, already built
  // for Global Search's typo tolerance) rather than a second matching
  // implementation — the existing analyzeEntry/synonym "did you mean"
  // flow on commit is untouched, this only fixes the live suggestion
  // list shown while still typing.
  const draftTrimmedForFilter = draft.trim();
  // Sort visible suggestions by real use across every form, then A–Z.
  // CHANGED 8 Nov 2026 — this used to claim "recently selected / most-used
  // items at front" while comparing against `value`, whose entries are
  // filtered out of `sortedSuggestions` on the line above — so the branch
  // was unreachable and the list always fell through to localeCompare.
  const sortedSuggestions = sortByUsage(
    (draftTrimmedForFilter
      ? allEntries.filter((e) => fuzzyIncludes(e.name, draftTrimmedForFilter))
      : allEntries
    ).filter((e) => !hasSelection(e.id) && !excludeIds.includes(e.id)),
    usage
  );

  const visibleSuggestions = sortedSuggestions.slice(0, 10);

  const addEntries = (ids) => {
    if (ids.length === 0) return;
    if (trackRole) onChange([...value, ...ids.map((id) => ({ kinkId: id, role: null }))]);
    else onChange([...value, ...ids]);
  };
  const removeEntry = (id) => {
    if (trackRole) onChange(value.filter((v) => v.kinkId !== id));
    else onChange(value.filter((v) => v !== id));
  };
  // CHANGED — real ask: role options now depend on WHICH kink is being
  // cycled, not one fixed set for everything — same fix as Contacts,
  // restoring what the user's original Notion data (Dom/sub vs Top/bottom)
  // actually knew before this session's earlier deduplication flattened
  // it. See KINK_ROLE_STYLE in kinkRegistry.js for the full reasoning.
  const resolveRoleOptions = (id) => {
    if (getRoleOptionsForKink) return getRoleOptionsForKink(nameFor(id));
    return roleOptions;
  };
  // CHANGED 15 Sep 2026, then corrected same day — real report was
  // "new-kink Dom/sub + Top/bottom shouldn't default", which an
  // earlier pass over-corrected into 3 always-visible chips per kink.
  // Owner's own follow-up clarified the actual ask: not a request to
  // show every option at once, just that a brand-new/unclassified kink
  // shouldn't be locked to only ONE axis (Top/bottom OR Dom/sub) —
  // "allow cycling through both, learning from what the user settles
  // on." Back to a single cycling badge, one tap = one step forward
  // through resolveRoleOptions(id)'s own list (now the combined
  // Top/bottom/Vers + Dom/sub/Switch pool for any kink
  // getKinkRoleOptions() doesn't recognize — see kinkRegistry.js) —
  // cycling past the last option lands back on "no role" rather than
  // wrapping straight to the first again, so leaving a kink unset is
  // always one more tap away, not lost once you've started cycling.
  const cycleRole = (id) => {
    if (!trackRole) return;
    onChange(value.map((v) => {
      if (v.kinkId !== id) return v;
      const options = resolveRoleOptions(id);
      if (!options) return v;
      const nextIdx = options.indexOf(v.role) + 1;
      return { ...v, role: nextIdx >= options.length ? null : options[nextIdx] };
    }));
  };

  // CHANGED — real bug found in the user's own testing: a kink typed here
  // wasn't showing up as an option when the SAME kink was typed in
  // Contacts, and vice versa. Root cause traced directly: Contacts
  // runs every typed kink through `resolveSynonym(normalizeTag(text))`
  // before findOrCreate — canonicalizing wording AND casing so
  // "ass play"/"Ass Play"/a known synonym all resolve to the one real
  // registry entry. This picker called `findOrCreate(part)` on raw,
  // untouched text — no case-normalization, no synonym resolution —
  // so the exact same kink typed slightly differently in each place
  // was silently creating separate, near-duplicate registry entries.
  // The underlying registry was always genuinely shared (confirmed
  // directly); this picker just wasn't feeding it consistently.
  const finalizeEntry = async (resolvedName) => {
    const entry = await registry.findOrCreate(resolvedName);
    if (entry && !hasSelection(entry.id)) addEntries([entry.id]);
  };

  const commit = async () => {
    const raw = draft.trim();
    if (!raw) { setDraft(""); return; }
    const parts = raw.split(",").map((t) => t.trim()).filter(Boolean);

    // ADDED — real ask: before committing a single typed entry, check
    // whether it's a recognized umbrella term or a likely typo close
    // to an existing entry, and ask instead of silently deciding.
    if (analyzeEntry && parts.length === 1) {
      const normalized = normalizeTag(parts[0]);
      const analysis = await analyzeEntry(normalized);
      if (analysis.type === "umbrella" || analysis.type === "fuzzy-suggestion") {
        setPendingSuggestion(analysis);
        setDraft("");
        return;
      }
    }

    const newIds = [];
    for (const part of parts) {
      const resolved = resolveSynonym(normalizeTag(part));
      if (!resolved) continue;
      const entry = await registry.findOrCreate(resolved);
      if (entry && !hasSelection(entry.id) && !newIds.includes(entry.id)) newIds.push(entry.id);
    }
    addEntries(newIds);
    setDraft("");
  };

  // CHANGED 15 Sep 2026 — real report: picking a suggestion chip while
  // a search term was still typed left the search box showing that
  // stale text instead of clearing — unlike commit() (typing a full
  // name + Enter/blur), which already clears `draft` once the entry
  // lands. A multi-select tag picker like this one needs the box empty
  // again immediately after a pick, ready for the next search — this
  // was the one path that didn't do that.
  const tapSuggestion = (entry) => {
    if (!hasSelection(entry.id)) addEntries([entry.id]);
    setDraft("");
  };

  // ADDED 2 Sep 2026 — real ask: "set all for others too" — same
  // one-tap "set every selection's role at once" feature My Profile's
  // (and now Contacts') copy of this component already has. See My
  // Profile's copy for the full reasoning.
  const ROLE_POLES = [
    { label: "Top / Dom", anatomical: "Top", dynamic: "Dom" },
    { label: "Vers / Switch", anatomical: "Vers", dynamic: "Switch" },
    { label: "sub / bottom", anatomical: "bottom", dynamic: "sub" },
  ];
  const setAllRoles = (pole) => {
    onChange(value.map((v) => {
      const optionsForThisKink = resolveRoleOptions(v.kinkId);
      if (!optionsForThisKink) return v;
      const role = optionsForThisKink.includes("Dom") ? pole.dynamic : pole.anatomical;
      return { ...v, role };
    }));
  };

  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 6 }}>{label}</div>
      {trackRole && value.length > 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 6, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: T.textDisabled }}>Set all:</span>
          {ROLE_POLES.map((pole) => (
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} key={pole.label} onClick={() => setAllRoles(pole)}
              style={{ padding: "3px 9px", borderRadius: radius.full, fontSize: 11, fontWeight: 600, border: `1px solid ${T.encountersPink}`, color: T.encountersPink, cursor: "pointer" }}>
              {pole.label}
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
        {(trackRole ? value : value.map((id) => ({ kinkId: id, role: null }))).map((sel) => {
          // CHANGED — a "mutual" kink shows no role badge at all now.
          const roleOptionsForThisKink = trackRole ? resolveRoleOptions(sel.kinkId) : null;
          return (
            <div key={sel.kinkId} style={{ display: "flex", alignItems: "center", borderRadius: radius.full, border: `1px solid ${T.border}`, overflow: "hidden" }}>
              <div style={{ padding: "4px 8px", fontSize: 12, color: T.textSecondary, display: "flex", alignItems: "center", gap: 4 }}>
                {nameFor(sel.kinkId)}
                <X size={20} style={{ cursor: "pointer", padding: 4 }} onClick={() => removeEntry(sel.kinkId)} aria-label="Remove kink" title="Remove kink" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} />
              </div>
              {trackRole && roleOptionsForThisKink && (
                <div onClick={() => cycleRole(sel.kinkId)} role="button" tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); cycleRole(sel.kinkId); } }}
                  aria-label={`Cycle role for ${nameFor(sel.kinkId)}`}
                  style={{ padding: "4px 8px", fontSize: 11, fontWeight: 600, cursor: "pointer", borderLeft: `1px solid ${T.border}`, color: sel.role ? T.encountersPink : T.textDisabled }}>
                  {sel.role || "+ role"}
                </div>
              )}
            </div>
          );
        })}
        {/* ADDED 8 Nov 2026 — derived, non-removable chips (currently only
            Protection's "No barrier method"). Rendered as a dashed outline so
            it never reads as a stored selection the user could un-tap. */}
        {derivedChips.map((chip) => (
          <div key={chip.label} style={{ padding: "4px 9px", borderRadius: radius.full, fontSize: 12, fontWeight: 700, border: `1px dashed ${ACTION.amber}`, color: ACTION_TEXT_SAFE.amber, background: `${ACTION.amber}12` }}>
              {chip.label}
          </div>
        ))}
      </div>
      {/* ADDED 18 Aug 2026 — rendered above the input on purpose, same
          reasoning as Contacts/My Profile: the on-screen keyboard covers
          whatever's below the input the moment you tap in. */}
      {visibleSuggestions.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 6, overflowX: "auto", WebkitOverflowScrolling: "touch", scrollbarWidth: "thin", padding: "2px 0" }}>
          {/* BACKLOG 66 (14 Nov 2026 audit): the usage count in parens read
              as part of the label ("+ Rimming (52)") with no explanation of
              what the number was. One caption above the row answers it for
              every chip at once — per-chip title attributes would say the
              same thing ten times and are unreadable on a phone anyway. */}
          <div style={{ flexBasis: "100%", fontSize: 10, color: T.textDisabled, marginBottom: 2 }}>
            Suggestions — most used first; the number is how many past encounters used it.
          </div>
          {visibleSuggestions.map((e) => (
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} key={e.id} onMouseDown={(ev) => ev.preventDefault()} onClick={() => tapSuggestion(e)}
              style={{ padding: "3px 9px", borderRadius: radius.full, fontSize: 11, border: `1px solid ${T.encountersPink}`, color: T.encountersPink, cursor: "pointer", flexShrink: 0 }}>
              + {e.name}
              {(usage.get(e.id) || 0) > 0 && <span style={{ marginLeft: 5, fontSize: 10, opacity: 0.7 }}>({usage.get(e.id)})</span>}
            </div>
          ))}
        </div>
      )}
      {/* CHANGED — real ask: the `list`/`<datalist>` native browser
          dropdown (removed here) could render on top of the on-screen
          keyboard on Android WebView. The visible suggestion chips
          above already cover "pick existing" without that risk. */}
      <input value={draft} onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
        placeholder={placeholder || "Pick existing or type new ones, comma-separated"}
        style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box" }} />
      {/* ADDED — real ask: "did you mean...?" prompt, same behavior as
          Contacts — accepting a suggestion or keeping exactly what was
          typed are both one tap, neither forced. */}
      {pendingSuggestion && (
        <div style={{ marginTop: 6, padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.encountersPink}`, background: `${T.encountersPink}10` }}>
          {pendingSuggestion.type === "umbrella" ? (
            <>
              <div style={{ fontSize: 12, color: T.textPrimary, marginBottom: 6 }}>
                "{pendingSuggestion.typedAs}" is a broader term — did you mean {pendingSuggestion.specific.length > 1 ? "one of these more specific ones" : "the more specific"}?
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {pendingSuggestion.specific.map((entry) => (
                  <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} key={entry.id} onMouseDown={(ev) => ev.preventDefault()} onClick={() => { finalizeEntry(entry.name); setPendingSuggestion(null); }}
                    style={{ padding: "4px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, background: T.encountersPink, color: "#FFFFFF", cursor: "pointer" }}>
                    Use "{entry.name}"
                  </div>
                ))}
                <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onMouseDown={(ev) => ev.preventDefault()} onClick={() => { finalizeEntry(pendingSuggestion.typedAs); setPendingSuggestion(null); }}
                  style={{ padding: "4px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, border: `1px solid ${T.border}`, color: T.textSecondary, cursor: "pointer" }}>
                  Keep "{pendingSuggestion.typedAs}"
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, color: T.textPrimary, marginBottom: 6 }}>
                Did you mean "{pendingSuggestion.suggestion}"? You typed "{pendingSuggestion.typedAs}".
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onMouseDown={(ev) => ev.preventDefault()} onClick={() => { finalizeEntry(pendingSuggestion.suggestion); setPendingSuggestion(null); }}
                  style={{ padding: "4px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, background: T.encountersPink, color: "#FFFFFF", cursor: "pointer" }}>
                  Yes, use "{pendingSuggestion.suggestion}"
                </div>
                <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onMouseDown={(ev) => ev.preventDefault()} onClick={() => { finalizeEntry(pendingSuggestion.typedAs); setPendingSuggestion(null); }}
                  style={{ padding: "4px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, border: `1px solid ${T.border}`, color: T.textSecondary, cursor: "pointer" }}>
                  No, add "{pendingSuggestion.typedAs}" as new
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Single-select version, for Location — one registry ID, not an array.
// `contacts`/`attendeeIds` are optional — only Location's own call
// site passes them (see below) — so this stays a plain registry
// picker for any future non-Location caller.
// CHANGED — real groundwork for encryption at rest: `registry` here is
// always LocationsRepository (this component's one real caller, per
// the comment below) — now async (see locationsRepository.js's own
// comment), so this component's several direct render-body/fire-and-
// forget calls all needed converting.
function RegistrySinglePicker({ label, value, onChange, T, registry, placeholder, showLocateButton = false, contacts = null, attendeeIds = [] }) {
  const allEntries = useLoadedMemo(() => registry.getAll().then((all) => all.filter((e) => !e.isArchived)), [], []);
  // FIXED 28 Sep 2026 — Anonymise mode, read once per component. This picker
  // offers contacts as "so-and-so's place" suggestions, so it is both a display
  // surface and a route to writing a real name into storage.
  const anonymise = useAnonymiseMode();
  // Falls back to a real getById() only for a referenced entry that's
  // since been archived (so it's missing from `allEntries` above) —
  // same shape as the original synchronous version's own fallback.
  const currentName = useLoadedMemo(async () => {
    if (!value) return "";
    const found = allEntries.find((e) => e.id === value);
    if (found) return found.name;
    const entry = await registry.getById(value);
    return entry?.name || "";
  }, [value, allEntries], "");
  const [draft, setDraft] = useState(currentName);
  // `currentName` starts at its "" fallback for one render before the
  // real value resolves — resync once it does, but only if the user
  // hasn't already started typing (draftTouchedRef flips true the
  // moment they do, in the input's own onChange below), same "only
  // correct if still untouched" pattern as every other loaded-value
  // race fixed this session.
  const draftTouchedRef = useRef(false);
  useEffect(() => {
    if (!draftTouchedRef.current) setDraft(currentName);
  }, [currentName]);
  // ADDED — real ask: "use current location... tag current place for
  // example" (the user's own cruising-context example). Reuses the
  // same findOrCreate() commit() already uses below, so a located place
  // becomes a real registry entry exactly like typing one in would.
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");
  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setLocateError("");
    try {
      const place = await getCurrentLocationPlace();
      const name = summarizePlaceName(place);
      const entry = await registry.findOrCreate(name);
      if (entry) { onChange(entry.id); draftTouchedRef.current = true; setDraft(entry.name); }
    } catch (err) {
      setLocateError(err.message);
    } finally {
      setLocating(false);
    }
  };

  // ADDED 18 Aug 2026 — real feedback: relying only on the native
  // <datalist> dropdown "doesn't feel right" — no visible tap target,
  // easy to miss the dropdown affordance entirely on a phone. Same fix
  // already shipped for RegistryTagPicker earlier this session: visible
  // tappable suggestion chips for existing entries, not just a native
  // browser dropdown as the only way in.
  // CHANGED — real ask: "don't show list like attendees, just suggest
  // after typing begins. Suggestions show most-recent to oldest." Two
  // real fixes: this used to show every registry entry unconditionally
  // (and never actually matched against what was typed at all) — now
  // gated on draft being non-empty AND actually filtered against it.
  // "Most recent" means most recently USED in a real Encounter, not
  // just when the registry entry itself was created — a location
  // logged yesterday should surface before one only ever used once,
  // months ago, even if that one's the older registry entry. Reads
  // EncounterRepository directly (this component only has one real
  // caller, Location, so the coupling is honest rather than forcing a
  // generic prop-callback for a single consumer).
  const locationLastUsed = useLoadedMemo(async () => {
    const map = new Map();
    for (const enc of await EncounterRepository.getAll()) {
      if (!enc.locationId || !enc.date) continue;
      const existing = map.get(enc.locationId);
      if (!existing || enc.date > existing) map.set(enc.locationId, enc.date);
    }
    return map;
  }, [], new Map());
  const draftLower = draft.trim().toLowerCase();
  const contactById = useMemo(() => {
    const map = new Map();
    (contacts || []).forEach((c) => map.set(c.id, c));
    return map;
  }, [contacts]);
  // CHANGED — real ask: "location... searchable via other known
  // addresses (IE X's place)". A location entry can already carry its
  // own address (see locationsRepository.js) and/or a relatedContactId
  // — search now matches those too, not just the entry's own name, so
  // typing the actual street or a linked contact's name finds it.
  const matchesEntry = (e) => {
    if (e.name.toLowerCase().includes(draftLower)) return true;
    if (e.address && e.address.toLowerCase().includes(draftLower)) return true;
    // FIXED 28 Sep 2026 — Anonymise mode. This branch made a location findable
    // by typing a LINKED CONTACT'S REAL NAME, which is an index-level leak of
    // exactly the kind Global Search had: the name is not on screen anywhere,
    // but typing it still surfaces the row. Skipped while masking.
    const linked = anonymise ? null : (e.relatedContactId ? contactById.get(e.relatedContactId) : null);
    if (linked && (linked.nickname || linked.name || "").toLowerCase().includes(draftLower)) return true;
    return false;
  };
  const visibleSuggestions = draftLower
    ? allEntries
        .filter((e) => e.id !== value && matchesEntry(e))
        .sort((a, b) => {
          const aDate = locationLastUsed.get(a.id) || a.createdAt || "";
          const bDate = locationLastUsed.get(b.id) || b.createdAt || "";
          return bDate.localeCompare(aDate);
        })
        .slice(0, 8)
    : [];

  // ADDED — real ask: a Contact's own Address/City (already searchable
  // via Contacts and Encounters attendees) becomes a real, selectable
  // Location suggestion too, not just entries someone separately typed
  // into the Locations registry — "X's place" per the user's own
  // example. Only contacts NOT already linked to a location are
  // offered here — one already linked shows up through the entry
  // search above instead, so the same place doesn't appear twice.
  // Attendees already picked for THIS encounter surface immediately,
  // no typing required — genuinely likely to be "where", given who's
  // already marked as "who" — everyone else needs an actual typed
  // match, same as any other suggestion in this app.
  const contactSuggestions = useMemo(() => {
    if (!contacts) return [];
    const linkedContactIds = new Set(allEntries.filter((e) => e.relatedContactId).map((e) => e.relatedContactId));
    return contacts
      .filter((c) => !c.isArchived && (c.address || c.city) && !linkedContactIds.has(c.id))
      .filter((c) => {
        if (attendeeIds.includes(c.id)) return true;
        if (!draftLower) return false;
        // FIXED 28 Sep 2026 — same real-name search leak as above, on the
        // "pick a contact for this location" suggestions. Address/city still
        // match, because a location is the user's own place rather than a
        // third party's identity; the person's NAME is what must not match.
        const name = anonymise ? "" : (c.nickname || c.name || "").toLowerCase();
        return name.includes(draftLower) || (c.address || "").toLowerCase().includes(draftLower) || (c.city || "").toLowerCase().includes(draftLower);
      })
      .sort((a, b) => (attendeeIds.includes(b.id) ? 1 : 0) - (attendeeIds.includes(a.id) ? 1 : 0))
      .slice(0, 5);
  }, [contacts, attendeeIds, draftLower, allEntries, anonymise]);

  const commit = async () => {
    const trimmed = draft.trim();
    if (!trimmed) { onChange(""); return; }
    const entry = await registry.findOrCreate(trimmed);
    // CHANGED 18 Aug 2026 — real bug: draft never synced back to the
    // entry's canonical stored name after commit, so typing "sauna"
    // when "Sauna" already existed would match the existing entry
    // (findOrCreate is case-insensitive) but leave the field showing
    // lowercase "sauna" — visually inconsistent with what's actually
    // saved. This is very likely what "doesn't feel right after
    // clicking out" was describing.
    if (entry) { onChange(entry.id); draftTouchedRef.current = true; setDraft(entry.name); }
  };

  const tapSuggestion = (entry) => {
    onChange(entry.id);
    draftTouchedRef.current = true;
    setDraft(entry.name);
  };

  // Turning a contact suggestion into a real registry entry goes
  // through the exact same findOrCreate() typing a name already uses
  // — just pre-filled with that contact's real address/link instead of
  // starting blank, so it behaves like any other location from here on
  // (editable, archivable, reusable next time without contacts at all).
  // FIXED 28 Sep 2026 — Anonymise mode. This is the one site in the file that
  // is not merely a DISPLAY leak: it CREATES A PERSISTENT registry entry
  // containing a contact's real name ("<real name>'s place"), and it does so in
  // the Locations registry, where it would then outlive Anonymise mode and
  // reappear everywhere that location is shown. Masking the label would have
  // been worse than useless — it would have written a location literally called
  // "•••• hidden's place" into the user's real registry. So the
  // contact-to-location shortcut is simply not offered while masking is on;
  // the address/city field is still there to type a place by hand.
  const tapContactSuggestion = async (contact) => {
    if (anonymise) return;
    const contactLabel = contact.nickname || contact.name;
    const entry = await registry.findOrCreate(`${contactLabel}’s place`);
    if (!entry) return;
    const changes = {};
    if (!entry.relatedContactId) changes.relatedContactId = contact.id;
    if (!entry.address && (contact.address || contact.city)) changes.address = contact.address || contact.city;
    const finalEntry = Object.keys(changes).length ? await registry.update(entry.id, changes) : entry;
    onChange(finalEntry.id);
    draftTouchedRef.current = true;
    setDraft(finalEntry.name);
  };

  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 12, color: T.textSecondary }}>{label}</div>
        {showLocateButton && (
           <span onClick={locating ? undefined : handleUseCurrentLocation} role="button" tabIndex={locating ? -1 : 0} aria-label={locating ? "Locating current location" : "Use current location"} aria-disabled={locating} onKeyDown={(e) => { if (!locating && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); handleUseCurrentLocation(); } }}
             style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 700, color: T.encountersPink, cursor: locating ? "default" : "pointer", opacity: locating ? 0.6 : 1 }}>
             <Crosshair size={12} weight="bold" /> {locating ? "Locating…" : "Use current location"}
           </span>
        )}
      </div>
      {locateError && <div style={{ fontSize: 11, color: T.actionRed, marginBottom: 4 }}>{locateError}</div>}
      {(visibleSuggestions.length > 0 || contactSuggestions.length > 0) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 6 }}>
          {visibleSuggestions.map((e) => (
            <div key={e.id} onMouseDown={(ev) => ev.preventDefault()} onClick={() => tapSuggestion(e)}
              role="button" tabIndex={0} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tapSuggestion(e); } }}
              style={{ padding: "3px 9px", borderRadius: radius.full, fontSize: 11, border: `1px solid ${T.encountersPink}`, color: T.encountersPink, cursor: "pointer" }}>
              {/* FIXED 28 Sep 2026 — Anonymise mode. Masked ONLY when the entry
                  is linked to a contact, because those are exactly the entries
                  whose name embeds a third party's real name ("X's place"),
                  possibly created before Anonymise mode was ever switched on.
                  The user's own registry vocabulary — a Chems or Symptoms
                  entry — is deliberately left readable, or the form would be
                  unusable for no privacy gain. */}
              {anonymise && e.relatedContactId ? ANONYMISED : e.name}
            </div>
          ))}
          {/* Contact-derived suggestions — dashed border marks these as
              "not a saved location yet" (tapping one creates and links
              it), a visibly different state from the solid-border
              chips above for entries that already exist.

              FIXED 28 Sep 2026 — Anonymise mode: the whole suggestion row is
              withheld, not just re-labelled. Tapping one of these creates a
              persistent location entry from the contact's real name, so
              showing it at all while masking would leave a one-tap route to
              writing that name into storage. */}
          {!anonymise && contactSuggestions.map((c) => (
            <div key={`contact-${c.id}`} onMouseDown={(ev) => ev.preventDefault()} onClick={() => tapContactSuggestion(c)}
              role="button" tabIndex={0} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tapContactSuggestion(c); } }}
              style={{ display: "flex", alignItems: "center", gap: 3, padding: "3px 9px", borderRadius: radius.full, fontSize: 11, border: `1px dashed ${T.encountersPink}`, color: T.encountersPink, cursor: "pointer" }}>
              <Users size={11} /> {(c.nickname || c.name)}’s place
            </div>
          ))}
        </div>
      )}
      {/* CHANGED — real ask: Location's native `list`/`<datalist>`
          dropdown (removed here) was rendering on top of the on-screen
          keyboard on Android, making both unusable at once. The
          visible suggestion chips above already cover "pick existing"
          — same fix applied to every other picker in the app using
          this pattern, not just this one. */}
      <input value={draft} onChange={(e) => { draftTouchedRef.current = true; setDraft(e.target.value); }}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
        placeholder={placeholder || "Pick existing or type a new one"}
        style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box" }} />
    </div>
  );
}

// CHANGED — real ask: "attendees currently had big list of all
// contacts. Instead should be searchable/suggestible for one or two at
// a time." Was every non-archived contact rendered as a chip
// simultaneously — with 34 real contacts, a genuinely unusable wall of
// chips. Now a real search-as-you-type picker; selected attendees show
// as removable chips above the search box, matching results only show
// while actively searching.
function AttendeePicker({ value, onChange, T, contacts, onCreatePlaceholder, onAddAnonymous }) {
  const { t: tr } = useTranslation();
  const [query, setQuery] = useState("");
  // FIXED 28 Sep 2026 — Anonymise mode. This is the Attendee picker inside the
  // Encounters EDIT sheet, which the 28 Sep review flagged specifically: the
  // list card and detail view already masked, but the form a user opens to
  // correct a record did not, so the real names were one tap away.
  const anonymise = useAnonymiseMode();
  const toggle = (id) => {
    const has = value.includes(id);
    onChange(has ? value.filter((v) => v !== id) : [...value, id]);
  };
  const selected = value.map((id) => contacts.find((c) => c.id === id)).filter(Boolean);
  const q = query.trim().toLowerCase();
  // The name match is skipped while masking, so the picker is not a way to
  // confirm a specific person's identity by trial-typing their name.
  const matches = q
    ? contacts.filter((c) => !c.isArchived && !value.includes(c.id) && (anonymise ? false : (c.name.toLowerCase().includes(q) || (c.nickname || "").toLowerCase().includes(q)))).slice(0, 8)
    : [];
  // ADDED 26 Aug 2026 — real ask, decided: allow adding someone not
  // yet in Contacts, right from here, instead of blocking the whole
  // Activity on a separate trip to Contacts first.
  const handleCreate = async () => {
    if (!onCreatePlaceholder) return;
    const created = await onCreatePlaceholder(query.trim());
    onChange([...value, created.id]);
    setQuery("");
  };
  return (
    <div style={{ padding: "8px 0" }}>
      <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 6 }}>{tr("encounters.attendeesLabel", "Attendees")}</div>
      {selected.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
          {selected.map((c) => (
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} key={c.id} onClick={() => toggle(c.id)}
              style={{ padding: "6px 10px", borderRadius: radius.full, fontSize: TYPE.control.fontSize, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, border: `1px solid ${T.encountersPink}`, color: T.encountersPink, background: `${T.encountersPink}15` }}>
              {anonymise ? ANONYMISED : (c.nickname || c.name)} <X size={12} />
            </div>
          ))}
        </div>
      )}
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search contacts to add…"
        style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box" }} />
      {/* ADDED 5 Nov 2026 — A2: announce attendee matches as the user types. */}
      <div aria-live="polite" aria-atomic="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap" }}>
        {q ? (matches.length > 0 ? `${matches.length} contact${matches.length === 1 ? "" : "s"} found` : "No contacts match") : ""}
      </div>
      {matches.length > 0 && (
        <div style={{ marginTop: 6, border: `1px solid ${T.border}`, borderRadius: radius.sm, overflow: "hidden" }}>
          {matches.map((c) => (
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} key={c.id} onClick={() => { toggle(c.id); setQuery(""); }}
              style={{ padding: "10px 12px", fontSize: 14, color: T.textPrimary, cursor: "pointer", borderBottom: `1px solid ${T.border}` }}>
              {anonymise ? ANONYMISED : (c.nickname || c.name)}
            </div>
          ))}
        </div>
      )}
      {q && matches.length === 0 && (
        <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={handleCreate}
          style={{ marginTop: 6, padding: "10px 12px", fontSize: TYPE.control.fontSize, fontWeight: 600, color: T.encountersPink, border: `1px dashed ${T.encountersPink}`, borderRadius: radius.sm, cursor: "pointer" }}>
          + {tr("encounters.addAsNewContact", 'Add "{name}" as a new contact', { name: query.trim() })}
        </div>
      )}
      {contacts.length === 0 && <div style={{ fontSize: 12, color: T.textDisabled, fontStyle: "italic" }}>{tr("encounters.noContactsYet", "No contacts yet — start typing a name above to add one.")}</div>}
      {/* 19 Nov — one-tap anonymous add. For group/public/sauna/cruising
          encounters the user often has no name at all; this creates N minimal
          contacts (pre-flagged as intentionally incomplete + one-off) and adds
          them as attendees, no form to fill. */}
      {onAddAnonymous && (
        <div role="button" tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAddAnonymous(1); } }}
          onClick={() => onAddAnonymous(1)}
          aria-label={tr("encounters.addAnonymous", "Add an anonymous attendee")}
          style={{ marginTop: 8, padding: "10px 12px", fontSize: TYPE.control.fontSize, fontWeight: 600, color: T.encountersPink, border: `1px solid ${T.border}`, borderRadius: radius.sm, cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 15 }}>＋</span>{tr("encounters.addAnonymous", "Add an anonymous attendee")}
        </div>
      )}
    </div>
  );
}

function ReadRow({ label, value, T }) {
  const display = Array.isArray(value) ? value.join(", ") : value;
  if (!display && display !== 0) return null;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${T.border}`, fontSize: TYPE.control.fontSize }}>
      <span style={{ color: T.textSecondary }}>{label}</span>
      <span style={{ color: T.textPrimary, fontWeight: 600, textAlign: "right", maxWidth: "60%" }}>{display}</span>
    </div>
  );
}

// ── Encounter Card (Doc 3 B2) — used in the Activity Landing timeline ──
// ADDED 9 Sep 2026 — real ask: "consider globally if icons/emoji could
// be used to make it easier/quicker to understand," same treatment
// RATING_OPTIONS/LOCATION_TYPE_OPTIONS already use. Deliberately a
// RENDER-ONLY lookup, not baked into ENCOUNTER_TYPE_OPTIONS itself —
// that option array IS the stored value on every existing encounter
// (this session's own new seed data included), so changing the option
// strings would desync from every already-saved record's own
// encounterType and break its selected-chip highlighting. A separate
// icon-by-name map sidesteps that entirely: nothing stored changes,
// only how the type reads on the card. "Other" deliberately gets no
// icon — not every value needs one, same restraint the rating/location
// precedent already shows (My House/My Car/Other have no emoji either).
const ENCOUNTER_TYPE_ICONS = {
  Hookup: FlameSmall,
  Group: Users,
  "Date/Chill": Coffee,
  Sauna: SaunaDrop,
  Hotel: Bed,
  Event: Confetti,
};

function formatTime(dateString) {
  if (!dateString) return "";
  const match = dateString.match(/T(\d{2}:\d{2})/);
  if (match) {
    const [, timePart] = match;
    const [hours, minutes] = timePart.split(":").map(Number);
    const period = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${minutes.toString().padStart(2, "0")} ${period}`;
  }
  return "";
}

// CHANGED — real ask: the climax drop now tracks MY experience only
// ("where did I cum?"), not the partner's. Filled pink drop when I came,
// muted drop-slash when I didn't — so the card always says something
// instead of showing a blank space on the gold-star version.
function didICum(encounter) {
  return (encounter?.whereICame || []).some((l) => l && l !== "Didn't happen");
}

// 17 Nov 2026 — true when a cum-location list names an actual location (not the
// "Didn't happen" sentinel). Used to reveal the "Loads" field only once cum is
// relevant, so a no-cum encounter doesn't show an irrelevant counter.
function hasCumLocation(list) {
  return Array.isArray(list) && list.some((l) => l && l !== "Didn't happen");
}

function ClimaxMarker({ encounter, T }) {
  return didICum(encounter) ? (
    <span style={{ color: T.encountersPink, display: "inline-flex" }} title="I came">
      <SaunaDrop size={12} />
    </span>
  ) : (
    <span style={{ color: T.textDisabled, display: "inline-flex" }} title="I didn't cum">
      <DropSlash size={12} />
    </span>
  );
}

function EncounterCard({ encounter, contacts, T, onClick, selectMode = false, selected = false, onToggleSelected, onLongPress, anonymise = false }) {
  const { t: tr } = useTranslation();
  const attendeeNames = encounter.attendeeIds.map((id) => contactName(contacts, id));
  // CHANGED — real ask on the device screenshot: a group encounter with
  // 10+ attendees blew the byline row out past the card (and the page,
  // wider than the viewport). Cap rendered pills at 3; everything past
  // that collapses into one "+N" chip. Single attendee keeps the full
  // name; multi shows initials, matching the mockup's P/K/A/J pattern.
  const shown = attendeeNames.slice(0, 3);
  const extra = attendeeNames.length - shown.length;
  // CHANGED — real axe finding: white text on this light amber tint measured
  // ~1.1:1. Now uses T.textPrimary (dark ink on light tint, light ink in dark
  // mode) with the translucent tint + amber border unchanged — same semantic
  // amber chip, just legible.
  const attendeePillStyle = { padding: "2px 8px", borderRadius: "999px", background: "rgba(224, 161, 102, 0.15)", border: "1px solid #e0a166", color: T.textPrimary, fontSize: attendeeNames.length === 1 ? 10 : 9, fontWeight: 700, whiteSpace: "nowrap" };
  const attendeeChips = shown.map((name, i) => (
    <span key={i} style={attendeePillStyle}>{attendeeNames.length === 1 ? name : name[0]}</span>
  ));
  if (extra > 0) attendeeChips.push(
    <span key="attendee-more" style={attendeePillStyle}>+{extra}</span>
  );
  // CHANGED — real groundwork for encryption at rest: LocationsRepository
  // is now async (see its own comment), so this can no longer be a
  // plain render-body call — useLoadedMemo instead, same as everywhere
  // else this session. Each card in a list loads its own independently;
  // cheap regardless of list size since ensureLoaded() memoizes the
  // one real underlying read.
  const locationName = useLoadedMemo(async () => {
    if (!encounter.locationId) return "";
    const loc = await LocationsRepository.getById(encounter.locationId);
    return loc?.name || "";
  }, [encounter.locationId], "");
  // Local copy — ActivityDetails has its own further down; this card
  // renders in a different component/scope (the encounter list), so it
  // needs its own rather than reaching across function boundaries.
  // CHANGED — Phase 2 encryption groundwork: KinkRegistry is now async
  // — same useLoadedMemo treatment as locationName above.
  const kinkNames = useLoadedMemo(async () => {
    const resolved = await Promise.all(encounter.kinksInvolved.map((sel) => KinkRegistry.getById(sel.kinkId)));
    return encounter.kinksInvolved.map((sel, i) => {
      const name = resolved[i]?.name;
      return name ? (sel.role ? `${name} (${sel.role})` : name) : null;
    }).filter(Boolean);
  }, [encounter.kinksInvolved], []);
  const protectionNames = useLoadedMemo(async () => {
    const resolved = await Promise.all((encounter.protectionUsed || []).map((id) => ProtectionRegistry.getById(id)));
    return (encounter.protectionUsed || []).map((id, i) => resolved[i]?.name).filter(Boolean);
  }, [encounter.protectionUsed], []);
  // ADDED 26 Aug 2026 — real ask: long-press multi-select, rolled out
  // to every module — same pattern as Contacts' own ContactCard.
  const pressTimer = useRef(null);
  // CHANGED — real ask: long-press for select/multiselect fired too
  // easily. 750ms (1.5x the original 500ms), same across every module
  // using this pattern.
  // ADDED — real bug the user flagged: resting a finger on a card
  // while scrolling (or scrolling slowly) still fired long-press —
  // see Contacts' own ContactCard for the full reasoning, same fix.
  const pressStartPos = useRef(null);
  const startPress = (e) => {
    if (e?.touches?.[0]) pressStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    pressTimer.current = setTimeout(() => onLongPress?.(encounter.id), 750);
  };
  const cancelPress = () => { clearTimeout(pressTimer.current); pressStartPos.current = null; };
  const handleTouchMove = (e) => {
    if (!pressStartPos.current || !e.touches?.[0]) return;
    const dx = e.touches[0].clientX - pressStartPos.current.x;
    const dy = e.touches[0].clientY - pressStartPos.current.y;
    if (Math.hypot(dx, dy) > 10) cancelPress();
  };
  const handleClick = () => {
    if (selectMode) onToggleSelected?.(encounter.id);
    else onClick();
  };
  return (
    <div onClick={handleClick} onMouseDown={startPress} onMouseUp={cancelPress} onMouseLeave={cancelPress} onTouchStart={startPress} onTouchMove={handleTouchMove} onTouchEnd={cancelPress}
      role={selectMode ? "checkbox" : "button"} aria-checked={selectMode ? selected : undefined} aria-label={encounter.title || tr("encounters.untitledEncounter", "Untitled encounter")} tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleClick(); } }}
      style={{ border: `1px solid ${selected ? T.encountersPink : T.border}`, borderRadius: radius.md, background: selected ? `${T.encountersPink}10` : T.surface, padding: 16, marginBottom: 10, cursor: "pointer", display: "flex", gap: 10, position: "relative" }}>
      <Star size={18} style={{ position: "absolute", top: 10, right: 10, color: T.textDisabled }} />
      {selectMode && (
        <div style={{ width: 22, height: 22, borderRadius: radius.full, border: `2px solid ${selected ? T.encountersPink : T.border}`, background: selected ? T.encountersPink : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, alignSelf: "center" }}>
          {selected && <Check size={13} color="#FFFFFF" />}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            {/* Title line */}
            <div style={{ display: "flex", alignItems: "center", gap: 0, minWidth: 0 }}>
              <div style={{ width: 8, height: 8, borderRadius: radius.full, background: T.actionGreen, flex: "0 0 8px", marginRight: 14, cursor: "pointer" }} role="button" tabIndex={0} title="Active contact" aria-label="Active contact" />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
                  <span style={{ fontFamily: FONT_FAMILY, fontWeight: 600, fontSize: 15, color: T.textPrimary }}>{encounter.title || tr("encounters.untitledEncounter", "Untitled encounter")}</span>
                </div>
              </div>
            </div>
            {/* Byline: calendar → date/time · pin → location + attendees + type */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 3, color: T.textSecondary, fontSize: 10, fontWeight: 500 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Calendar size={11} style={{ flex: "0 0 11px" }} />
                <span>{encounter.date ? formatStoredDate(encounter.date) : tr("encounters.noDate", "No date")}</span>
                {encounter.date && formatTime(encounter.date) && <><span> · </span><span>{formatTime(encounter.date)}</span></>}
                {encounter.dateEnd && <><span> – </span><span>{formatTime(encounter.dateEnd)}</span></>}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <MapPin size={11} style={{ flex: "0 0 11px" }} />
                {/* 25 Nov (owner): a hotel stay is a ONE-OFF encounter
                    detail, not a saved place. Shown beside any saved place
                    and masked under Anonymise without touching the registry. */}
                <span>{formatEncounterLocation({ savedName: locationName, temporary: encounter.temporaryLocation, anonymise })}</span>
                {attendeeChips.length > 0 && <span> · </span>}
                {attendeeChips}
                {encounter.encounterType && <><span> · </span><span>{encounter.encounterType}</span></>}
              </div>
            </div>
        </div>

        {/* Chip groups */}
        <div style={{ marginTop: 4 }}>
          {/* Position (me) — teal */}
          {(encounter.myPosition || []).length > 0 && (
            <>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: T.textDisabled, marginBottom: 3 }}>Position (me)</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {(encounter.myPosition || []).map((p, i) => (
                  <span key={i} style={{ padding: "2px 8px", borderRadius: "999px", background: `${ACCENTS.home}15`, border: `1px solid ${ACCENTS.home}`, color: T.textPrimary, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{p}</span>
                ))}
              </div>
            </>
          )}

          {/* Activities/kinks — purple */}
          {kinkNames.length > 0 && (
            <>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: T.textDisabled, marginTop: 10, marginBottom: 3 }}>Activities</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {kinkNames.map((name, i) => (
                  <span key={i} style={{ padding: "2px 8px", borderRadius: "999px", background: `${ACCENTS.encounters}15`, border: `1px solid ${ACCENTS.encounters}`, color: T.textPrimary, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{name}</span>
                ))}
              </div>
            </>
          )}

          {/* Protection & medication — green + blue */}
          {canonicalProtectionNames(protectionNames).length > 0 || encounter.myPrepCoverage ? (
            <>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: T.textDisabled, marginTop: 10, marginBottom: 3 }}>Protection & medication</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {canonicalProtectionNames(protectionNames).map((name, i) => (
                  name === NO_BARRIER_LABEL ? (
                    <span key={i} style={{ padding: "2px 8px", borderRadius: "999px", border: `1px dashed ${ACTION.amber}`, color: ACTION_TEXT_SAFE.amber, background: `${ACTION.amber}12`, fontSize: 10, fontWeight: 700, whiteSpace: "nowrap" }}>{name}</span>
                  ) : (
                    <span key={i} style={{ padding: "2px 8px", borderRadius: "999px", background: "#5fd9a415", border: "1px solid #5fd9a4", color: T.textPrimary, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{name}</span>
                  )
                ))}
                {encounter.myPrepCoverage && (() => {
                  const coverage = String(encounter.myPrepCoverage);
                  const adequate = /^adequate/i.test(coverage);
                  const label = adequate
                    ? "PrEP"
                    : coverage === "Missed dose" ? "PrEP: missed dose"
                      : coverage === "Not on PrEP" ? "PrEP: not on PrEP"
                        : "PrEP: inadequate";
                  return (
                    <span style={{ padding: "2px 8px", borderRadius: "999px", background: adequate ? `${T.medication}15` : `${ACTION.red}12`, border: `1px solid ${adequate ? T.medication : ACTION.red}`, color: adequate ? T.textPrimary : T.actionRedText, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{label}</span>
                  );
                })()}
              </div>
            </>
          ) : null}

          {/* Cum / loads — pink */}
          {(((encounter.whereICame || []).length > 0 || (encounter.whereHeCame || []).length > 0 || encounter.loadsCount > 0)) ? (
            <>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: T.textDisabled, marginTop: 10, marginBottom: 6 }}>Cum / loads</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {(encounter.whereICame || []).map((loc, i) => (
                  <span key={`ic-${i}`} style={{ padding: "2px 8px", borderRadius: "999px", background: `${ACCENTS.protection}15`, border: `1px solid ${ACCENTS.protection}`, color: T.textPrimary, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{loc}</span>
                ))}
                {(encounter.whereHeCame || []).map((loc, i) => (
                  <span key={`hc-${i}`} style={{ padding: "2px 8px", borderRadius: "999px", background: `${ACCENTS.protection}15`, border: `1px solid ${ACCENTS.protection}`, color: T.textPrimary, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{loc}</span>
                ))}
                {encounter.loadsCount > 0 && (
                  <span style={{ padding: "2px 8px", borderRadius: "999px", background: `${ACCENTS.protection}15`, border: `1px solid ${ACCENTS.protection}`, color: T.textPrimary, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{encounter.loadsCount} {encounter.loadsCount === 1 ? "load" : "loads"}</span>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Notes annotation — §49b mockup port: colour-indent/backfill
            section row (tinted background + coloured left border + padding),
            matching the encounters-card-mockup.html design language. */}
        {encounter.notes && (
          <div style={{ marginTop: 10, padding: "7px 9px", borderLeft: `3px solid ${ACCENTS.home}`, borderRadius: radius.sm, background: `${ACCENTS.home}15`, fontSize: 11, lineHeight: 1.4, color: T.textSecondary, marginBottom: 6 }}>
            <strong style={{ color: T.textPrimary }}>Notes:</strong> {encounter.notes}
          </div>
        )}

        {/* Summary */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, color: T.textSecondary, fontSize: 11, lineHeight: 1.35 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: T.textSecondary }}>
            <Heart size={12} color={T.encountersPink} /> <strong>{encounter.enjoymentRating}</strong>
          </span>
          <span> · </span>
          <Clock size={11} style={{ flex: "0 0 11px" }} /> <span>{encounter.date ? formatStoredDate(encounter.date) : ""}</span>
          <span> · </span> <span>{formatRelativeDate(encounter.date)}</span>
          <ClimaxMarker encounter={encounter} T={T} />
        </div>
      </div>
    </div>
  </div>
  );
}

function ActivityLanding({ T, onOpenEncounter, onAdd, encounters, refresh, deleteToast, undoDelete, redoDelete, triggerDelete, onQuickExit }) {
  const { t: tr } = useTranslation();
  const contacts = useLoadedMemo(loadContacts, [], []);
  // ADDED — real bug report: Anonymise mode masked Contacts but not
  // Encounters' own attendee display. Same read pattern Contacts uses.
  const [privacy] = useLoadedState(() => PrivacySettingsRepository.getSettings(), [], DEFAULT_PRIVACY_SETTINGS);
//
  const anonymise = privacy.anonymiseModeActive;
  // ADDED 16 Sep 2026 — real report: "module contents still mobile
  // width" — see the list container's own comment below for the fix.
  const isDesktopWidth = useIsDesktopWidth();
  // 19 Nov 2026 — these three list-header toggles now start from the
  // persisted module settings (gear on the title banner) instead of always
  // resetting on mount. The in-list controls remain per-session overrides.
  const [encounterPrefs] = useLoadedState(() => AppPreferencesRepository.getPreferences(), [], DEFAULT_APP_PREFERENCES);
  const [encounterPrefsVersion, setEncounterPrefsVersion] = useState(0);
  const [showEncounterSettings, setShowEncounterSettings] = useState(false);
  const [showArchived, setShowArchived] = useState(!!encounterPrefs.encounterShowArchived);
  const [encounterSort, setEncounterSort] = useState(encounterPrefs.encounterDefaultSort === "oldest" ? "oldest" : "newest");
  const [sessionVersion, setSessionVersion] = useState(0);
  const sessions = useLoadedMemo(loadSessions, [sessionVersion], []);
  const [sessionFilter, setSessionFilter] = useState("");
  const [showSessionSummaries, setShowSessionSummaries] = useState(!!encounterPrefs.encounterShowSessionSummaries);
  // Re-apply the stored defaults when prefs finish loading or the module
  // settings screen writes a change. In-list toggles are local overrides and
  // do not write prefs, so they are not clobbered by this effect.
  useEffect(() => {
    setShowArchived(!!encounterPrefs.encounterShowArchived);
    setEncounterSort(encounterPrefs.encounterDefaultSort === "oldest" ? "oldest" : "newest");
    setShowSessionSummaries(!!encounterPrefs.encounterShowSessionSummaries);
  }, [encounterPrefsVersion, encounterPrefs.encounterDefaultSort, encounterPrefs.encounterShowArchived, encounterPrefs.encounterShowSessionSummaries]);
  const sessionSummariesRef = useRef(null);
  useEffect(() => {
    if (showSessionSummaries) sessionSummariesRef.current?.scrollIntoView({ block: "start" });
  }, [showSessionSummaries]);
  useEffect(() => {
    const refreshSessions = () => setSessionVersion((version) => version + 1);
    window.addEventListener("shos-session-changed", refreshSessions);
    return () => window.removeEventListener("shos-session-changed", refreshSessions);
  }, []);
  // ADDED 26 Aug 2026 — real ask: long-press multi-select, rolled out
  // to every module.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);
  const toggleSelected = (id) => setSelectedIds((ids) => ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const exitSelectMode = () => { setSelectMode(false); setSelectedIds([]); setConfirmingBulkDelete(false); };
  // CHANGED 26 Aug 2026 — real gap found and fixed: encounters/
  // deletedRecent/undoDelete/triggerDelete used to live only here, so
  // a single-record delete from ActivityDetails wrote to Trash but
  // showed no undo toast, and couldn't refresh this list's data either
  // — lifted to EncountersModule (the real parent of both this and
  // ActivityDetails) so both screens share one source of truth.
  // ADDED 26 Aug 2026 — real ask: filters like Contacts has — last
  // week/month, or since last test. "Since last test" reuses the same
  // most-recent-test lookup Home's own dashboard already does, not a
  // separate calculation.
  const [showFilters, setShowFilters] = useState(false);
  const [dateFilter, setDateFilter] = useState(null); // null | "week" | "month" | "sinceLastTest" | "noBarrier"
  // ADDED 17 Nov 2026 — the derived "No barrier method" tag was visible but not
  // searchable or filterable. Resolve protection names once for the list so the
  // search index and the no-barrier filter can both use the same source.
  const protectionNameById = useLoadedMemo(async () => new Map((await ProtectionRegistry.getAll()).map((p) => [p.id, p.name])), [], new Map());
  // ADDED 1 Sep 2026 — real ask: "add encounters search" — every
  // sibling module (Contacts, Medication, Testing, Symptom Log,
  // Resources, Glossary) already has a search box; this was the one
  // module missing it.
  // WIDENED 4 Sep 2026 — real bug found while investigating a report
  // that searching "fisting" didn't surface a matching encounter: this
  // box only checked title + attendee names, never notes/encounterType
  // or kinksInvolved resolved to kink names — a real, silent gap
  // against Global Search (SHOS_GlobalSearch_Prototype.jsx), which
  // already resolves kinksInvolved via KinkRegistry.getById(...).name.
  // Any encounter tagged with a kink but not naming it in the title
  // (e.g. a kink-tagged encounter with an unrelated title) was
  // invisible to this box even though Global Search would find it —
  // now matches the exact same field set for consistency.
  const [query, setQuery] = useState("");
  // CHANGED 24 Nov 2026 — BACKLOG 0b: the banner owns the Search control,
  // as in Medication and Contacts. The field stays here and keeps its
  // placeholder; this ref is the seam the banner icon uses to focus it.
  const encounterSearchInputRef = useRef(null);
  const openEncounterSearch = () => {
    setTimeout(() => encounterSearchInputRef.current?.focus(), 50);
  };
  const [dismissedPrepWarning, setDismissedPrepWarning] = useState(false);
  const encountersList = useMemo(() => encounters || [], [encounters]);
  const anyPrepCoverage = encountersList?.some((e) => e.myPrepCoverage) && !dismissedPrepWarning;

  // ADDED 4 Sep 2026 — encryption groundwork: pulled the "sinceLastTest"
  // filter's own TestingRepository.getAll() call out of the useMemo
  // below into its own useLoadedMemo. Deliberately NOT converting the
  // whole `visible` computation the same way — it depends on query/
  // dateFilter/showArchived, which change on every keystroke/tap, and
  // useLoadedMemo (effect-based) would introduce a real one-tick lag/
  // flicker on each of those instead of the instant useMemo recompute
  // this search box needs. Same "split slow-loading data from fast pure
  // computation" split already used for ClinicCard's cutoffDate and
  // RegistryManagement's duplicatePairs/usageMap earlier in this audit.
  const lastTestDate = useLoadedMemo(async () => {
    const tests = (await TestingRepository.getAll()).filter((t) => !t.isArchived && t.date && new Date(t.date) <= new Date());
    const lastTest = [...tests].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    return lastTest?.date || null;
  }, [], null);
  // CHANGED — Phase 2 encryption groundwork: KinkRegistry is now async
  // — same split as lastTestDate above (loaded once, not per keystroke),
  // read synchronously via .get() inside the `visible` useMemo below.
  const kinkNameById = useLoadedMemo(async () => new Map((await KinkRegistry.getAll()).map((k) => [k.id, k.name])), [], new Map());

  const visible = useMemo(() => {
    const base = encountersList.filter((e) => (showArchived ? true : !e.isArchived) && (!sessionFilter || e.sessionId === sessionFilter));
    let filtered = base;
    if (dateFilter) {
      const dated = base.filter((e) => e.date);
      // FIXED 29 Sep 2026 (t020) - these filtered by comparing a STORED
      // wall-clock date against a cutoff derived from the real clock. Both sides
      // became instants, which is at least self-consistent, but the stored value
      // is not an instant, so a record just inside the window could fall outside
      // it - or the reverse - by up to 14 hours.
      //
      // `inDaysAsStoredDate` already returns a local-calendar day boundary in
      // stored format, so both sides are now the same kind of string in the same
      // frame, compared lexicographically. "Last 7 days" now means what a person
      // reading the filter thinks it means.
      //
      // The `sinceLastTest` branch is deliberately LEFT ALONE: both sides there
      // are stored dates already, which was the one case that was right.
      if (dateFilter === "week") {
        const cutoff = inDaysAsStoredDate(-7);
        filtered = dated.filter((e) => e.date >= cutoff);
      } else if (dateFilter === "month") {
        const cutoff = inDaysAsStoredDate(-30);
        filtered = dated.filter((e) => e.date >= cutoff);
      } else if (dateFilter === "sinceLastTest") {
        filtered = lastTestDate ? dated.filter((e) => new Date(e.date).getTime() >= new Date(lastTestDate).getTime()) : dated;
      }
    }
    const namesFor = (e) => (e.protectionUsed || []).map((id) => protectionNameById.get(id)).filter(Boolean);
    if (dateFilter === "noBarrier") {
      // Only once the registry map has resolved, so a not-yet-loaded map can't
      // make every encounter look barrier-free.
      if (protectionNameById.size > 0 || encountersList.every((e) => !(e.protectionUsed || []).length)) {
        filtered = filtered.filter((e) => !hasBarrierMethod(namesFor(e)));
      }
    }
    const q = query.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter((e) => {
        // FIXED 28 Sep 2026 — Anonymise mode. This is the Encounters tab's OWN
        // search box, and it matched attendee names — so an encounter stayed
        // findable by typing a real name while masking was on. Same index-level
        // defect Global Search had, in a second place: the name never appears
        // on screen, but the search still confirms it. The contactName helper
        // takes the flag rather than this being skipped, so the masking is in
        // the one shared function.
        const attendeeNames = anonymise ? [] : e.attendeeIds.map((id) => contactName(contacts, id));
        const kinkNames = (e.kinksInvolved || []).map((sel) => kinkNameById.get(sel.kinkId));
        const names = namesFor(e);
        // Protection names ARE searchable, and "no barrier" is searchable via
        // the derived label (which is what the user actually sees on the card).
        const protectionSearch = !hasBarrierMethod(names) ? [NO_BARRIER_LABEL, ...names.map((n) => isProtectionNonAnswer(n) ? NO_BARRIER_LABEL : n)] : names;
        return [e.title, e.encounterType, e.notes, ...attendeeNames, ...kinkNames, ...protectionSearch].filter(Boolean).some((v) => v.toLowerCase().includes(q));
      });
    }
    const sorted = [...filtered].sort((a, b) => {
      const cmp = String(a.date || "").localeCompare(String(b.date || ""));
      if (encounterSort === "oldest") return cmp;
      return -cmp; // newest default
    });
    return sessionFilter ? sorted : sorted;
    // FIXED 10 Sep 2026 — real ESLint finding: kinkNameById (used above
    // for kink-name search matches) starts as an empty fallback Map()
    // and resolves asynchronously (useLoadedMemo) — without it in this
    // list, a kink-name search performed before it resolves would
    // silently keep returning stale/empty results until some OTHER
    // dependency happened to change, the same "stale closure on an
    // async-resolved value" bug class this app's own history has found
    // and fixed many times over.
    //
    // FIXED 30 Sep 2026 (audit) — `anonymise` was added to the body above (on
    // 28 Sep, to stop attendee names leaking into this search) but NOT to this
    // dependency list. Half a fix: the memo read the flag and would not
    // recompute when it changed, so a user who turned Anonymise mode on while
    // this list was mounted kept the unmasked attendee names in the searchable
    // set until some unrelated input happened to change. Exactly the same
    // defect as the one found in Symptom Log in the same round, in the sibling
    // module — which is why it is worth stating that the 28 Sep audit fixed the
    // expression without fixing the dependency.
  }, [encountersList, showArchived, sessionFilter, dateFilter, query, contacts, lastTestDate, kinkNameById, protectionNameById, anonymise, encounterSort]);
  const sessionSummaries = useMemo(() => sessions
    .filter((session) => !session.isArchived)
    .map((session) => {
      const items = encountersList
        .filter((encounter) => encounter.sessionId === session.id && !encounter.isArchived)
        .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
      const fistingKinkIds = [...kinkNameById.entries()].filter(([, name]) => /fist/i.test(name || "")).map(([id]) => id);
      const tally = sessionTally(items, { fistingKinkIds });
      const attendeeIds = new Set([...(session.attendeeIds || []), ...items.flatMap((encounter) => encounter.attendeeIds || [])]);
      // ADDED 28 Oct 2026 (t211) — the live card is the one place a session is
      // watched in progress, and it only ever showed counts. Reading back "what
      // did we actually do, in what order" meant scrolling the full list below.
      // Kink names come from the same map the rest of this screen resolves
      // through; the time is the stored wall-clock text (sliced, never parsed
      // through Date) so a late-night activity cannot drift into another slot.
      const timeline = chronologicalSessionEncounters(items).map((encounter) => ({
        id: encounter.id,
        time: typeof encounter.date === "string" && encounter.date[10] === "T" ? encounter.date.slice(11, 16) : "",
        label: (encounter.kinksInvolved || [])
          .map((entry) => kinkNameById.get(entry.kinkId))
          .filter(Boolean)
          .join(", ") || "Activity",
      }));
      return {
        ...session,
        items,
        people: tally.people || attendeeIds.size,
        kinks: tally.kinks,
        loads: tally.loads,
        fists: tally.fists,
        attendeeCount: attendeeIds.size,
        timeline,
      };
    })
    .filter((session) => session.status === "active" || session.items.length > 0)
    .sort((a, b) => String(b.startAt || b.items.at(-1)?.date || "").localeCompare(String(a.startAt || a.items.at(-1)?.date || ""))), [sessions, encountersList, kinkNameById]);
  const activeSession = sessionSummaries.find((session) => session.status === "active") || null;
  // ADDED — real ask: desktop grid grouped consecutively by month, since
  // "visible" is already newest-first this is a plain contiguous grouping,
  // see dateGrouping.js.
  const visibleGroups = groupConsecutive(visible, (e) => monthLabel(e.date));

  return (
    <div style={{ background: T.bg, minHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))" }}>
      {/* ADDED — real report: thin vertical border lines already shipped
          on Contacts/My Profile/Medication Dashboard as a deliberate
          desktop-width-cap treatment, but never rolled out to the rest
          of the app — inconsistent by omission, not by design. Same
          maxWidth: 600 + border pattern applied here. */}
        <div style={{ width: "100%", minWidth: 0, maxWidth: "100%", background: T.bg, minHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", paddingBottom: 90, boxSizing: "border-box" }}>
      {/* Keep the results list inside this viewport-height wrapper. Closing
          it after the filters creates a screen-sized blank spacer before the list. */}
      {/* CHANGED — real edge-to-edge redesign (researched how other
          apps handle colour under the notch/status bar): the earlier
          env()+8px offset on this wrapper left a permanent neutral
          (T.bg) gap behind the status bar at every scroll position.
          Reverted `top` back to a plain 0 — the inner banner's own top
          padding now carries the safe-area inset instead, so its
          colour runs to the true screen edge with no visible seam,
          while the title/icons stay safely below the notch. This
          outer wrapper's T.bg background is now effectively unused
          (zero height above the inner banner) but harmless to leave. */}
      {/* CHANGED 24 Nov 2026 — BACKLOG 0b: the shared ModuleBanner now
          owns this banner's structure and icon order. Encounters gains a
          banner Search like Medication/Contacts; the detail header below
          keeps its own in-flow shape (it is not a module banner). */}
      <ModuleBanner
        title={tr("encounters.title", "Encounter")}
        accent={T.encountersPink}
        bg={T.bg}
        notchBand={<div aria-hidden="true" data-notch-band="1" style={{ position: "absolute", left: 0, right: 0, bottom: "100%", height: "env(safe-area-inset-top)", background: T.encountersPink, pointerEvents: "none" }} />}
        outerStyle={{ overflow: "visible" }}
        onSearch={openEncounterSearch}
        searchLabel="Search encounters"
        select={
          <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectMode ? exitSelectMode() : setSelectMode(true); } }} onClick={() => selectMode ? exitSelectMode() : setSelectMode(true)} style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: "#FFFFFF", cursor: "pointer" }}>
            {selectMode ? "Done" : "Select"}
          </span>
        }
        settings={
          <SettingsIcon size={24} color="#FFFFFF" style={{ cursor: "pointer", padding: 10, margin: "-10px 0" }} onClick={() => setShowEncounterSettings(true)} role="button" tabIndex={0} aria-label={tr("encounters.settings", "Encounter settings")} title={tr("encounters.settings", "Encounter settings")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowEncounterSettings(true); } }} />
        }
        onQuickExit={onQuickExit}
      />
        {/* ADDED 26 Aug 2026 — real ask: bulk action toolbar. */}
        {selectMode && (
          <div style={{ background: "#1B1B1F", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 8, boxSizing: "border-box", width: "100%", maxWidth: 760, margin: "0 auto" }}>
            <span style={{ fontSize: TYPE.control.fontSize, color: "#FFFFFF", fontWeight: 600 }}>{tr("encounters.selectedCount", "{count} selected", { count: selectedIds.length })}</span>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {/* ADDED 1 Sep 2026 — real ask: "option to select all...
                  rather than manual 1 by 1", scoped to whatever's
                  currently visible under the active search/filters. */}
              <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => setSelectedIds(selectedIds.length === visible.length ? [] : visible.map((e) => e.id))}
                style={{ fontSize: TYPE.control.fontSize, color: "#FFFFFF", fontWeight: 600, cursor: "pointer" }}>
                {selectedIds.length === visible.length ? tr("encounters.deselectAll", "Deselect all") : tr("encounters.selectAll", "Select all")}
              </span>
{/* ADDED 26 Aug 2026 — real ask: export/print a single
                   record, enabled only when exactly one is selected. */}
               <span role="button" tabIndex={0} aria-label={tr("encounters.exportAria", "Export encounter")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={async () => { if (selectedIds.length === 1) exportRecordAsFile("encounters", await EncounterRepository.getById(selectedIds[0])); }}
                 style={{ fontSize: TYPE.control.fontSize, color: selectedIds.length === 1 ? "#FFFFFF" : "#89898C", fontWeight: 600, cursor: selectedIds.length === 1 ? "pointer" : "default" }}>{tr("common.export", "Export")}</span>
               <span role="button" tabIndex={0} aria-label={tr("encounters.archiveAria", "Archive encounters")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={async () => { if (selectedIds.length > 0) { await EncounterRepository.bulkArchive(selectedIds); refresh(); exitSelectMode(); } }}
                 style={{ fontSize: TYPE.control.fontSize, color: selectedIds.length > 0 ? "#FFFFFF" : "#89898C", fontWeight: 600, cursor: selectedIds.length > 0 ? "pointer" : "default" }}>{tr("contacts.archive", "Archive")}</span>
               <span role="button" tabIndex={0} aria-label={tr("encounters.deleteAria", "Delete encounters")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => { if (selectedIds.length > 0) setConfirmingBulkDelete(true); }}
                 style={{ fontSize: TYPE.control.fontSize, color: selectedIds.length > 0 ? buildDark().actionRed : "#89898C", fontWeight: 600, cursor: selectedIds.length > 0 ? "pointer" : "default" }}>{tr("common.delete", "Delete")}</span>
               <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={exitSelectMode} style={{ fontSize: TYPE.control.fontSize, color: "#FFFFFF", fontWeight: 600, cursor: "pointer" }}>{tr("common.cancel", "Cancel")}</span>
            </div>
          </div>
        )}
        {confirmingBulkDelete && (
          <ConfirmDeleteCard
            T={T}
            moduleColor={T.encountersPink}
            message={selectedIds.length === 1 ? tr("encounters.deleteOneConfirm", "Delete this activity permanently? You'll have a few seconds to undo.") : tr("encounters.deleteManyConfirm", "Delete {count} activities permanently? You'll have a few seconds to undo.", { count: selectedIds.length })}
            confirmLabel="Delete"
            onCancel={() => setConfirmingBulkDelete(false)}
            onConfirm={async () => {
              const toRestore = (await EncounterRepository.getAll()).filter((e) => selectedIds.includes(e.id));
              await triggerDelete(toRestore);
              refresh();
              exitSelectMode();
            }}
          />
        )}
        {/* ADDED 1 Sep 2026 — real ask: search within module, same
            placement/pattern as every sibling module's own search box. */}
        <div style={{ padding: "8px 16px 0" }}>
          <input ref={encounterSearchInputRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search encounters"
            style={{ width: "100%", padding: "8px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: TYPE.control.fontSize, boxSizing: "border-box" }} />
        </div>
        {activeSession && (
          <div style={{ margin: "8px 16px 0", padding: 12, borderRadius: radius.md, background: `${T.encountersPink}12`, border: `1px solid ${T.encountersPink}`, overflow: "hidden" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "stretch", minWidth: 0, width: "100%" }}>
              <div style={{ minWidth: 0, width: "100%" }}>
                <div style={{ fontSize: 11, color: T.encountersPink, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.6 }}>{tr("encounters.liveSession", "Live session")}</div>
                <div style={{ marginTop: 3, fontSize: 15, color: T.textPrimary, fontWeight: 800 }}>{activeSession.title || "Untitled session"}</div>
                <div style={{ marginTop: 3, fontSize: 12, color: T.textSecondary }}>
                  {activeSession.items.length} activities · {activeSession.people} people · {activeSession.kinks} kinks
                  {activeSession.loads ? ` · ${activeSession.loads} ${activeSession.loads === 1 ? "load" : "loads"}` : ""}
                  {activeSession.fists ? ` · ${activeSession.fists} fists` : ""}
                </div>
                {/* ADDED 28 Oct 2026 (t211) — most recent five, oldest first,
                    so the newest activity is the last line read. */}
                {activeSession.timeline.length > 0 && (
                  <div style={{ marginTop: 8, display: "grid", gap: 2 }}>
                    {activeSession.timeline.slice(-5).map((entry) => (
                      <div key={entry.id} style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 11, color: T.textSecondary, flexWrap: "wrap" }}>
                        <span style={{ fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{entry.time}</span>
                        <span style={{ color: T.textPrimary, wordBreak: "break-word", flex: "1 1 0", minWidth: 0 }}>{entry.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap", width: "100%" }}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={async () => { await SessionRepository.update(activeSession.id, { status: "closed", endAt: nowAsStoredDateTime() }); await syncAllWidgets(); setSessionVersion((version) => version + 1); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                  style={{ color: T.encountersPink, fontSize: 12, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", padding: "4px 8px", borderRadius: radius.sm, border: `1px solid ${T.encountersPink}`, textAlign: "center" }}
                >
                  End session
                </div>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={async () => { if (confirm("Cancel this session? Encounters already logged will be kept but unlinked from the session.")) { await SessionRepository.delete(activeSession.id); await syncAllWidgets(); setSessionVersion((version) => version + 1); } }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                  style={{ color: T.actionRed, fontSize: 12, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", padding: "4px 8px", borderRadius: radius.sm, border: `1px solid ${T.actionRed}`, textAlign: "center" }}
                >
                  Cancel session
                </div>
              </div>
            </div>
            <div
              role="button"
              tabIndex={0}
              onClick={() => onAdd(activeSession.id)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAdd(activeSession.id); } }}
              style={{ marginTop: 10, padding: "9px 12px", borderRadius: radius.sm, background: T.encountersPink, color: "#FFFFFF", textAlign: "center", fontSize: TYPE.control.fontSize, fontWeight: 800, cursor: "pointer" }}
            >
              + Add activity to this session
            </div>
          </div>
        )}
        {/* CHANGED 24 Nov 2026 — BACKLOG 0b: this was the best existing
            per-tab action bar; its actions now live inside the shared
            TabStickyHeader so the offset and compact padding have one
            owner. Only the padding is kept at the old value: 4px from
            the search row above, not the 10px default. */}
        <TabStickyHeader ariaLabel="Encounter list actions" background={T.bg} zIndex={5} padding="4px 16px 0">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div role="switch" aria-checked={showArchived} tabIndex={0} aria-label="Show archived encounters" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowArchived((s) => !s); } }} onClick={() => setShowArchived((s) => !s)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 8px", borderRadius: radius.full, cursor: "pointer", border: `1px solid ${showArchived ? T.encountersPink : T.border}`, background: showArchived ? `${T.encountersPink}15` : "transparent", fontSize: 11, color: showArchived ? T.encountersPink : T.textSecondary, fontWeight: 600 }}>
              {showArchived ? "Hide archived" : "Show archived"}
              <span style={{ width: 32, height: 18, borderRadius: 999, background: showArchived ? T.encountersPink : T.border, position: "relative", flexShrink: 0 }}>
                <span style={{ position: "absolute", top: 2, left: showArchived ? 16 : 2, width: 14, height: 14, borderRadius: 999, background: "#FFFFFF" }} />
              </span>
            </div>
            <div onClick={() => {
              if (encounterSort === "newest") setEncounterSort("oldest");
              else if (encounterSort === "oldest") setEncounterSort("newest");
              else setEncounterSort("newest");
            }} role="button" tabIndex={0} aria-label={encounterSort === "newest" ? "Sort newest first" : "Sort oldest first"}
              style={{ padding: "4px 8px", borderRadius: radius.full, border: `1px solid ${T.encountersPink}`, background: `${T.encountersPink}15`, color: T.encountersPink, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>
              {encounterSort === "newest" ? "↓ Newest" : "↑ Oldest"}
            </div>
            {sessionSummaries.length > 0 && (
              <button
                type="button"
                aria-expanded={showSessionSummaries}
                aria-controls="encounter-session-summaries"
                aria-label={`${showSessionSummaries ? "Hide" : "Show"} session summaries`}
                onClick={() => setShowSessionSummaries((show) => !show)}
                style={{ padding: "4px 8px", borderRadius: radius.full, border: `1px solid ${sessionFilter ? T.encountersPink : T.border}`, background: sessionFilter ? `${T.encountersPink}15` : "transparent", color: sessionFilter ? T.encountersPink : T.textSecondary, fontSize: 11, fontWeight: 600, cursor: "pointer" }}
              >
                Sessions ({sessionSummaries.length})
                {showSessionSummaries ? <Eye size={14} style={{ marginLeft: 4, verticalAlign: "middle" }} /> : <EyeSlash size={14} style={{ marginLeft: 4, verticalAlign: "middle" }} />}
              </button>
            )}
          </div>
          {/* ADDED 26 Aug 2026 — real ask: filters like Contacts has. */}
          <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => setShowFilters((s) => !s)} style={{ display: "flex", alignItems: "center", gap: 3, padding: "4px 8px", borderRadius: radius.full, cursor: "pointer", border: `1px solid ${dateFilter ? T.encountersPink : T.border}`, color: dateFilter ? T.encountersPink : T.textSecondary, fontSize: 11, fontWeight: 600 }}>
            Filter{dateFilter ? " (1)" : ""}
          </div>

          <div aria-live="polite" aria-atomic="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap" }}>
            {visible.length > 0 ? `${visible.length} encounters${dateFilter ? ` (filtered)` : ""}${query.trim() ? `, searched "${query}"` : ""}` : query.trim() ? "No encounters match" : "No encounters logged"}
          </div>
        </TabStickyHeader>
        {sessionSummaries.length > 0 && (
          <div ref={sessionSummariesRef} id="encounter-session-summaries" aria-hidden={!showSessionSummaries} style={{ padding: "8px 16px 0", display: showSessionSummaries ? "flex" : "none", gap: 8, overflowX: "auto", scrollMarginTop: "calc(env(safe-area-inset-top) + 110px)" }}>
            {sessionSummaries.map((session) => {
              const active = sessionFilter === session.id;
              return (
                <div
                  key={session.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={active}
                  onClick={() => setSessionFilter(active ? "" : session.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSessionFilter(active ? "" : session.id); } }}
                  style={{ minWidth: 190, padding: 10, borderRadius: radius.md, border: `1px solid ${active ? T.encountersPink : T.border}`, background: active ? `${T.encountersPink}12` : T.surface, cursor: "pointer" }}
                >
                  <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: T.textPrimary }}>{session.title || "Untitled session"}</div>
                  <div style={{ marginTop: 4, fontSize: 11, color: T.textSecondary }}>
                    {session.items.length} activities · {session.people} people · {session.kinks} kinks
                    {session.loads ? ` · ${session.loads} ${session.loads === 1 ? "load" : "loads"}` : ""}
                    {session.fists ? ` · ${session.fists} fists` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {showFilters && (
          <div style={{ padding: "8px 16px 0", display: "flex", flexWrap: "wrap", gap: 6 }}>
            {[
              { key: "week", label: "Last week" },
              { key: "month", label: "Last month" },
              { key: "sinceLastTest", label: "Since last test" },
              { key: "noBarrier", label: NO_BARRIER_LABEL },
            ].map((f) => {
              const active = dateFilter === f.key;
              return (
                <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} key={f.key} onClick={() => setDateFilter(active ? null : f.key)}
                  style={{ padding: "5px 10px", borderRadius: radius.full, fontSize: 12, fontWeight: 600, cursor: "pointer", border: `1px solid ${active ? T.encountersPink : T.border}`, color: active ? T.encountersPink : T.textSecondary, background: active ? `${T.encountersPink}15` : "transparent" }}>
                  {f.label}
                </div>
              );
            })}
          </div>
        )}
        {anyPrepCoverage && (
          <div style={{ margin: "0 16px 6px", padding: "8px 12px", borderLeft: "3px solid #FF7A7E", borderRadius: 6, background: `${T.actionRed}15`, fontSize: 11, lineHeight: 1.4, color: T.textPrimary, display: "flex", alignItems: "flex-start", gap: 6, fontWeight: 500 }}>
            {/* CHANGED 17 Nov 2026 (owner): one continuous line of text —
                "INFERRED — not confirmed: PrEP coverage is…" — rather than two
                separate flex spans that left an awkward gap/wrap on narrow screens. */}
            <span style={{ flex: "0 1 auto", minWidth: 0 }}>⚠ <strong style={{ color: T.actionRedText }}>INFERRED — not confirmed:</strong> PrEP coverage is estimated from your 7-day medication log and reassessed 24h post-event — not a confirmed lab result.</span>
            <button onClick={() => setDismissedPrepWarning(true)} aria-label="Dismiss PrEP coverage note" style={{ flex: "0 0 auto", width: 22, height: 22, display: "grid", placeItems: "center", borderRadius: 999, border: "none", background: "transparent", color: T.textSecondary, cursor: "pointer", fontSize: 14, lineHeight: 1, padding: 0, marginLeft: 4, WebkitAppearance: "none", MozAppearance: "none", appearance: "none" }}>×</button>
          </div>
        )}
      <div style={{ padding: "4px 16px" }}>
        {visible.length === 0 && (
          <EmptyState
            T={T}
            message={query.trim() ? tr("encounters.noEncountersMatchSearch", "No encounters match your search.") : tr("encounters.noEncountersLoggedYet", "No encounters logged yet.")}
          />
        )}
        {/* FIXED 16 Sep 2026 — real report: same "cards read as mobile-
            width content stretched into a wide row" gap already fixed
            on Contacts — see that file's own comment. EncounterCard's
            own root div already carries its own marginBottom for
            mobile's implicit stacking, so wrapping ONLY on desktop
            (grid, its own gap) is additive — mobile's plain in-flow
            stacking is completely untouched. */}
        {isDesktopWidth ? (
          visibleGroups.map((group) => (
            <div key={group.key} style={{ marginBottom: 16 }}>
              <div style={{ ...TYPE.sectionLabel, color: T.textSecondary, marginBottom: 8 }}>{group.key}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", gap: 10 }}>
                {group.items.map((e) => (
                  <EncounterCard key={e.id} encounter={e} contacts={contacts} T={T} onClick={() => onOpenEncounter(e.id)}
                    selectMode={selectMode} selected={selectedIds.includes(e.id)} onToggleSelected={toggleSelected} onLongPress={(id) => { setSelectMode(true); toggleSelected(id); }} anonymise={anonymise} />
                ))}
              </div>
            </div>
          ))
        ) : visibleGroups.map((group) => (
          <div key={group.key} style={{ marginBottom: 16 }}>
            <div style={{ ...TYPE.sectionLabel, color: T.textSecondary, marginBottom: 8 }}>{group.key}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
              {group.items.map((e) => (
                <EncounterCard key={e.id} encounter={e} contacts={contacts} T={T} onClick={() => onOpenEncounter(e.id)}
                  selectMode={selectMode} selected={selectedIds.includes(e.id)} onToggleSelected={toggleSelected} onLongPress={(id) => { setSelectMode(true); toggleSelected(id); }} anonymise={anonymise} />
              ))}
            </div>
          </div>
        ))}
      </div>
      </div>
      {/* ADDED 26 Aug 2026 — real ask: undo for delete. */}
      {deleteToast && (
        <UndoToast
          mode={deleteToast.mode}
          message={deleteToast.mode === "undo"
            ? `${deleteToast.records.length} activit${deleteToast.records.length > 1 ? "ies" : "y"} deleted`
            : `${deleteToast.records.length} activit${deleteToast.records.length > 1 ? "ies" : "y"} restored`}
          accentColor={T.encountersPink}
          onAction={deleteToast.mode === "undo" ? undoDelete : redoDelete}
        />
      )}
      {/* CHANGED 19 Aug 2026 — same fix as Contacts' Add button: now
          clears the nav bar (was sitting within its height) and
          matches Contacts' exact position so both align vertically. */}
      {/* CHANGED — real ask: icon size normalized to 24, matching
          Contacts/Medication's identical FAB pattern exactly — was 26,
          a small but genuine inconsistency within an identically-sized
          56x56 circle across all three screens using this pattern.
          CHANGED 26 Aug 2026 — real audit finding: same fix as
          Contacts, wrapped for wide-viewport centering. */}
      <div style={{ position: "fixed", bottom: "calc(90px + env(safe-area-inset-bottom))", left: 0, right: 0, display: "flex", justifyContent: "flex-end", padding: "0 20px", pointerEvents: "none" }}>
        <div onClick={() => onAdd()} role="button" tabIndex={0} aria-label="Add encounter" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAdd(); } }} style={{ width: 56, height: 56, borderRadius: radius.full, background: T.fabBg, color: T.fabIcon, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,.2)", pointerEvents: "auto" }}>
          <Plus size={24} />
        </div>
      </div>
      {showEncounterSettings && (
        <Suspense fallback={null}>
          <EncountersSettingsScreen onClose={() => setShowEncounterSettings(false)} onPreferencesUpdated={() => setEncounterPrefsVersion((v) => v + 1)} />
        </Suspense>
      )}
    </div>
  );
}

// ── 3b. Activity Details ──
function ActivityDetails({ T, encounterId, onBack, onEdit, onNavigateToRecord, triggerDelete, refresh }) {
  const { t: tr } = useTranslation();
  const [encounter, setEncounter] = useLoadedState(() => EncounterRepository.getById(encounterId), [encounterId], null);
  const contacts = useLoadedMemo(loadContacts, [], []);
  const sessions = useLoadedMemo(loadSessions, [], []);
  // ADDED — BACKLOG 12: episode linking (episodes hold encounterIds via
  // startEncounterId / atRiskEncounterIds).
  const [episodeVersion, setEpisodeVersion] = useState(0);
  const linkedEpisodes = useLoadedMemo(async () => {
    if (!encounterId) return [];
    const all = await EpisodeRepository.getAll();
    return all.filter((e) => e.startEncounterId === encounterId || (e.atRiskEncounterIds || []).includes(encounterId));
  }, [encounterId, episodeVersion], []);
  const unlinkedEpisodes = useLoadedMemo(async () => {
    if (!encounterId) return [];
    const all = await EpisodeRepository.getAll();
    return all
      .filter((e) => e.startEncounterId !== encounterId && !(e.atRiskEncounterIds || []).includes(encounterId))
      .map((e) => ({ id: e.id, name: `${e.title || "Episode"} · ${e.triggerReason || ""}`.trim(), searchText: (e.triggerReason || "").toLowerCase() }));
  }, [encounterId, episodeVersion], []);
  const linkEpisode = async (episodeId) => {
    const ep = await EpisodeRepository.getById(episodeId);
    if (!ep) return;
    await EpisodeRepository.update(episodeId, { atRiskEncounterIds: [...(ep.atRiskEncounterIds || []), encounterId] });
    setEpisodeVersion((v) => v + 1);
  };
  const unlinkEpisode = async (episodeId) => {
    const ep = await EpisodeRepository.getById(episodeId);
    if (!ep) return;
    await EpisodeRepository.update(episodeId, { atRiskEncounterIds: (ep.atRiskEncounterIds || []).filter((id) => id !== encounterId) });
    setEpisodeVersion((v) => v + 1);
  };
  const startEpisode = async () => {
    const created = await EpisodeRepository.create({ title: "New episode", startEncounterId: encounterId, atRiskEncounterIds: [] });
    setEpisodeVersion((v) => v + 1);
  };
  // ADDED — real bug report: Anonymise mode masked Contacts but not
  // an encounter's own linked-attendee names shown here.
  const [privacy] = useLoadedState(() => PrivacySettingsRepository.getSettings(), [], DEFAULT_PRIVACY_SETTINGS);
  const anonymise = privacy.anonymiseModeActive;
  const [menuOpen, setMenuOpen] = useState(false);
  // ADDED — real ask: real delete, with a confirmation step, same
  // pattern already proven across every other module this session.
  const [confirmDelete, setConfirmDelete] = useState(false);
  // CHANGED — real groundwork for encryption at rest: LocationsRepository
  // is now async (see its own comment) — moved above the `!encounter`
  // guard below (same "hooks before guard" rule this whole session has
  // followed) since it's now a real hook, not a plain const.
  const locationName = useLoadedMemo(async () => {
    if (!encounter?.locationId) return "";
    const loc = await LocationsRepository.getById(encounter.locationId);
    return loc?.name || "";
  }, [encounter?.locationId], "");
  // CHANGED — Phase 2 encryption groundwork: KinkRegistry/ChemsRegistry/
  // ProtectionRegistry/SymptomsRegistry are now async — resolved into
  // lookup Maps here (hoisted above the guard, same hooks-before-guard
  // rule), read synchronously via .get() by resolveNames/
  // resolveKinkSelections below.
  const kinkNameById = useLoadedMemo(async () => new Map((await KinkRegistry.getAll()).map((k) => [k.id, k.name])), [], new Map());
  const chemNameById = useLoadedMemo(async () => new Map((await ChemsRegistry.getAll()).map((c) => [c.id, c.name])), [], new Map());
  const protectionNameById = useLoadedMemo(async () => new Map((await ProtectionRegistry.getAll()).map((p) => [p.id, p.name])), [], new Map());
  const symptomNameById = useLoadedMemo(async () => new Map((await SymptomsRegistry.getAll()).map((s) => [s.id, s.name])), [], new Map());
  // ADDED 21 Oct 2026 (t138) - the encounter's DoxyPEP status is DERIVED
  // here rather than read off the record, because DoxyPEP is retroactive: a
  // stored snapshot goes stale the moment the dose is logged, and a record
  // created before the form stopped asking has no snapshot at all. The
  // derivation is judged against THIS encounter's own date, and the clock is
  // the present, so "not yet taken" becomes "missed window" on its own.
  const derivedDoxyPep = useLoadedMemo(async () => {
    if (!encounter) return null;
    const medications = await MedicationRepository.getAll();
    const doxyMed = findDoxyPepMedication(medications);
    const doseLogs = doxyMed ? await LogRepository.getForMedication(doxyMed.id) : [];
    return inferProtectionContext({
      myPosition: encounter.myPosition,
      date: encounter.date,
      doseLogs,
      hasPrEPMedication: false,
      at: encounter.date,
      now: new Date(),
    }).doxyPepStatus;
  }, [encounter?.id, encounter?.date, encounter?.myPosition], null);
  const doxyPepDisplay = resolveDoxyPepDisplay({
    stored: encounter?.myDoxyPepStatus,
    derived: derivedDoxyPep,
  });
  if (!encounter) return null;

  // Resolves an array of registry IDs to their display names — used
  // below for Kinks/Chems/Protection/Symptoms, since those are now real
  // registry links, not plain strings.
  const resolveNames = (nameById, ids) => ids.map((id) => nameById.get(id)).filter(Boolean);
  // ADDED 18 Aug 2026 — kinksInvolved is now {kinkId, role} selections,
  // not plain IDs (see encounterRepository.js) — this resolves each to
  // its display name, appending the role in parentheses when set.
  const resolveKinkSelections = (selections) => selections.map((sel) => {
    const name = kinkNameById.get(sel.kinkId);
    return name ? (sel.role ? `${name} (${sel.role})` : name) : null;
  }).filter(Boolean);

  const archive = async () => {
    await EncounterRepository.archive(encounter.id);
    setEncounter(await EncounterRepository.getById(encounter.id));
    setMenuOpen(false);
  };

  return (
    <div style={{ background: T.bg, minHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", display: "flex", justifyContent: "center" }}>
      {/* ADDED — real report: same thin-border desktop-width-cap
          treatment already applied to ActivityLanding above. */}
      <div style={{ width: "100%", background: T.bg, minHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", paddingBottom: 40 }}>
      {/* CHANGED — real ask: "Next to back button shows date, instead
          should show back, and centred on screen at top should be the
          encounter title." Real title (not date) now centered; date
          moved into the byline below instead. */}
      {/* FIXED — real ask: "cuts off top of screen by title". This was
          the only detail screen in the app using position:sticky for
          its header (Testing's TestDetail, the reference detail
          screen, uses a plain in-flow header) — sticky positioning has
          known top-edge clipping/repaint issues on some Android
          WebView versions. Matches the established, already-working
          pattern instead of a remote guess at the exact sticky bug. */}
      <div style={{ background: T.bg, padding: "calc(16px + env(safe-area-inset-top)) 16px 14px", marginTop: "calc(-1 * env(safe-area-inset-top))", marginBottom: "env(safe-area-inset-top)", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: "var(--shos-top-banner-h, 0px)", zIndex: 6, borderBottom: `1px solid ${T.border}` }}>
        {/* FIXED 1 Sep 2026 — real ask: "three dots to edit not obvious"
            in dark mode, "look through app for any other similar
            instances". Neither icon here had a `color` at all, so both
            fell back to the browser's default black — invisible
            against T.bg's near-black in dark mode. Matches the
            established pattern used everywhere else in the app
            (Testing's TestDetail, the reference "good" screen the user
            named): T.textPrimary for plain nav, the module's own
            accent for the thing that opens edit/actions. */}
        <ChevronLeft size={22} color={T.textPrimary} style={{ cursor: "pointer", flexShrink: 0 }} onClick={onBack} role="button" tabIndex={0} aria-label={tr("common.back", "Back")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} />
        {/* CHANGED — real accessibility gap found via live axe testing:
            Encounters' landing and detail screens fully swap (the
            landing's own <h1> unmounts when detail is shown, confirmed
            live, not assumed), so this detail view had zero headings
            of its own. Same real <h1> treatment as the landing title. */}
        <h1 style={{ fontFamily: FONT_FAMILY, ...TYPE.recordTitle, margin: 0, color: T.textPrimary, flex: 1, textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "0 8px" }}>
          {encounter.title || (encounter.date ? formatStoredDate(encounter.date) : tr("encounters.title", "Encounter"))}
        </h1>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <MoreVertical size={20} color={T.encountersPink} style={{ cursor: "pointer" }} onClick={() => setMenuOpen((o) => !o)} role="button" tabIndex={0} aria-haspopup="true" aria-expanded={menuOpen} aria-label={tr("encounters.moreOptions", "More options")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMenuOpen((o) => !o); } }} />
          {menuOpen && (
            <div role="menu" style={{ position: "absolute", right: 0, top: 26, background: T.surface, border: `1px solid ${T.border}`, borderRadius: radius.sm, boxShadow: "0 4px 16px rgba(0,0,0,.15)", zIndex: 10, minWidth: 140 }}>
              <div onClick={() => { if (!encounter.isDemo) { setMenuOpen(false); onEdit(encounter.id); } }} role="menuitem" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMenuOpen(false); onEdit(encounter.id); } }} style={{ padding: "10px 14px", fontSize: TYPE.control.fontSize, cursor: "pointer", color: T.textPrimary }}>{tr("common.edit", "Edit")}</div>
              <div onClick={archive} role="menuitem" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); archive(); } }} style={{ padding: "10px 14px", fontSize: TYPE.control.fontSize, cursor: "pointer", color: T.actionRed, display: "flex", alignItems: "center", gap: 6 }}>
                <Archive size={14} /> {encounter.isArchived ? tr("common.unarchive", "Unarchive") : tr("common.archive", "Archive")}
              </div>
              <div onClick={() => { if (!encounter.isDemo) { setMenuOpen(false); setConfirmDelete(true); } }} role="menuitem" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMenuOpen(false); setConfirmDelete(true); } }} style={{ padding: "10px 14px", fontSize: TYPE.control.fontSize, cursor: "pointer", color: T.actionRed, display: "flex", alignItems: "center", gap: 6, borderTop: `1px solid ${T.border}` }}>
                <Trash2 size={14} /> {tr("common.deletePermanently", "Delete permanently")}
              </div>
            </div>
          )}
        </div>
      </div>
      {encounter.title && encounter.date && (
        <div style={{ padding: "0 16px", marginTop: 0, marginBottom: 8, fontSize: 12, color: T.textSecondary, textAlign: "center" }}>
          {formatStoredDate(encounter.date)} · {formatRelativeDate(encounter.date)}
        </div>
      )}

      {confirmDelete && (
        <ConfirmDeleteCard
          T={T}
          moduleColor={T.encountersPink}
          message={tr("encounters.deleteConfirm", "This permanently deletes the record — unlike archiving, there's no getting it back. Only use this for a genuinely wrong entry.")}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => { await triggerDelete([encounter]); refresh(); onBack(); }}
        />
      )}

      <div style={{ padding: "0 16px" }}>
        {encounter.isArchived && (
          <div style={{ background: `${T.actionRed}15`, border: `1px solid ${T.actionRed}`, borderRadius: radius.sm, padding: 10, fontSize: 12, color: T.actionRedText, marginBottom: 4 }}>
            This encounter is archived.
          </div>
        )}

        <SectionCard title={tr("encounters.overview", "Overview")} T={T}>
          <ReadRow label="Title" value={encounter.title} T={T} />
          <ReadRow label="Encounter type" value={encounter.encounterType} T={T} />
          <ReadRow label="Time of day" value={timeOfDay(encounter.date)} T={T} />
          {/* ADDED — real ask: optional end date/time, for multi-day or
              particularly long encounters — see the Edit form's own
              comment for why this data already existed with no UI. */}
          <ReadRow label="Ends" value={encounter.dateEnd ? formatStoredDateTime(encounter.dateEnd) : null} T={T} />
          <ReadRow label="Would meet again" value={encounter.wouldMeetAgain} T={T} />
          <ReadRow label="Session" value={encounter.sessionId ? (sessions.find((session) => session.id === encounter.sessionId)?.title || "Linked session") : null} T={T} />
          <ReadRow label="Session (other)" value={encounter.sessionNote} T={T} />
          <ReadRow label="Fisting acts (legacy)" value={Number(encounter.fistCount) > 0 ? encounter.fistCount : null} T={T} />
          <ReadRow label="Enjoyment rating" value={encounter.enjoymentRating} T={T} />
          <ReadRow label={tr("encounters.protectionFailure", "Contraceptive failure")} value={encounter.protectionFailure} T={T} />
          <ReadRow label={tr("encounters.aftercare", "Aftercare / how it felt")} value={encounter.aftercare} T={T} />
        </SectionCard>

        <SectionCard title={tr("encounters.attendees", "Attendees")} T={T}>
          {encounter.attendeeIds.length === 0
            ? <div style={{ fontSize: TYPE.control.fontSize, color: T.textDisabled, fontStyle: "italic", padding: "8px 0" }}>{tr("encounters.noneRecorded", "None recorded.")}</div>
            : <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, paddingTop: 2 }}>
              {encounter.attendeeIds.map((id) => (
                // CHANGED — real ask: "attendees should link through to
                // contact card and open if clicked." Real cross-module
                // navigation now exists (see App.jsx's navigateToRecord).
                // CHANGED — attendee walk is now two-column tiles, not a
                // single long list.
                <div key={id} onClick={() => onNavigateToRecord?.("contacts", id)} role={onNavigateToRecord ? "button" : undefined} tabIndex={onNavigateToRecord ? 0 : undefined} aria-label={`Open linked contact: ${anonymise ? ANONYMISED : contactName(contacts, id)}`} onKeyDown={onNavigateToRecord ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onNavigateToRecord("contacts", id); } } : undefined}
                  style={{ padding: "8px 10px", border: `1px solid ${T.border}`, borderRadius: radius.sm, background: T.surfaceVariant, fontSize: TYPE.control.fontSize, color: T.encountersPink, fontWeight: 600, cursor: onNavigateToRecord ? "pointer" : "default", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 24, height: 24, borderRadius: radius.full, background: T.contactsTeal, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                    {(anonymise ? ANONYMISED : contactName(contacts, id)).split(" ").map((p) => p[0]).filter(Boolean).join("").slice(0, 2).toUpperCase()}
                  </div>
                  {anonymise ? ANONYMISED : contactName(contacts, id)}
                </div>
              ))}
            </div>}
        </SectionCard>

        {/* FIXED — BACKLOG 69: hide empty optional sections so they don't
            add noise to the summary-card rhythm. Each section below renders
            only when it has real content. */}
        {(encounter.myRole || encounter.myPosition || encounter.whereICame || encounter.whereHeCame) && (
          <SectionCard title={tr("encounters.practices", "Practices")} T={T}>
            <ReadRow label="My role" value={encounter.myRole} T={T} />
            <ReadRow label="My position" value={encounter.myPosition} T={T} />
            <ReadRow label="Where did I cum?" value={encounter.whereICame} T={T} />
            <ReadRow label="Where did my partner cum?" value={encounter.whereHeCame} T={T} />
          </SectionCard>
        )}

        {(encounter.kinksInvolved?.length || encounter.chemsAlcoholUsed?.length) && (
          <SectionCard title={tr("encounters.kinkChems", "Kink & chems")} T={T}>
            <ReadRow label="Kinks involved" value={resolveKinkSelections(encounter.kinksInvolved)} T={T} />
            <ReadRow label="Chems/alcohol used" value={resolveNames(chemNameById, encounter.chemsAlcoholUsed)} T={T} />
          </SectionCard>
        )}

        <SectionCard title={tr("encounters.protectionMedication", "Protection & medication context")} T={T}>
          {(() => {
            // ADDED 8 Nov 2026 — derived, never stored (see
            // calculations/protectionBarrier.js).
            const names = resolveNames(protectionNameById, encounter.protectionUsed);
            // Same loading gate as the edit sheet: do not add the derived
            // label while the registry map is still empty and an id is
            // waiting to resolve.
            const loaded = (encounter.protectionUsed || []).length === 0 || protectionNameById.size > 0;
            return <ReadRow label="Protection used" value={loaded ? canonicalProtectionNames(names) : names} T={T} />;
          })()}
          <ReadRow label="My PrEP coverage" value={encounter.myPrepCoverage} T={T} />
          {encounter.myPrepCoverage && (
            <div style={{ fontSize: 11, color: T.textSecondary, marginTop: -2, marginBottom: 8, lineHeight: 1.4 }}>
              {tr("encounters.prepCoverageMeaning", "Adequate means at least 4 logged PrEP doses in the 7 days before the encounter. A dose in the prior 24 hours is not required.")}
            </div>
          )}
          <ReadRow label="My DoxyPEP status" value={doxyPepDisplay.value} T={T} />
          {/* CHANGED 21 Oct 2026 (t138) - where the answer came from, and
              where the log and an older record disagree. */}
          {doxyPepDisplay.note && (
            <div style={{ fontSize: 11, color: T.textSecondary, marginTop: -2, marginBottom: 8, lineHeight: 1.4 }}>
              {doxyPepDisplay.note}
            </div>
          )}
        </SectionCard>

        {(encounter.symptomsNoted?.length) && (
          <SectionCard title={tr("encounters.health", "Health")} T={T}>
            <ReadRow label="Symptoms noted" value={resolveNames(symptomNameById, encounter.symptomsNoted)} T={T} />
          </SectionCard>
        )}

        {(locationName || encounter.temporaryLocation) && (
          <SectionCard title={tr("encounters.location", "Location")} T={T}>
            <ReadRow label={tr("encounters.location", "Location")} value={locationName} T={T} />
            <ReadRow
              label={tr("encounters.tempLocation", "Temporary location")}
              value={encounter.temporaryLocation ? (anonymise ? ANONYMISED : encounter.temporaryLocation) : ""}
              T={T}
            />
          </SectionCard>
        )}

        <SectionCard title={tr("encounters.notes", "Notes")} T={T}>
          <div style={{ fontSize: 14, color: encounter.notes ? T.textPrimary : T.textDisabled, fontStyle: encounter.notes ? "normal" : "italic" }}>
            {encounter.notes || "No notes yet."}
          </div>
        </SectionCard>
        {/* ADDED — BACKLOG 12: episode linking. */}
        <SectionCard title="Linked episodes" T={T}>
          {linkedEpisodes.length > 0 ? (
            linkedEpisodes.map((ep) => (
              <div key={ep.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${T.border}` }}>
                <div>
                  <div style={{ fontSize: TYPE.control.fontSize, color: T.textPrimary, fontWeight: 600 }}>{ep.title || "Episode"}</div>
                  <div style={{ fontSize: 11, color: T.textSecondary }}>{ep.triggerReason || ""} {ep.resolvedDate ? "· Resolved" : "· Open"}</div>
                </div>
                <span role="button" tabIndex={0} onClick={() => unlinkEpisode(ep.id)} style={{ color: T.textSecondary, cursor: "pointer", fontSize: 12 }}>Remove</span>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 12, color: T.textDisabled, marginBottom: 6 }}>Not linked to an episode yet.</div>
          )}
          {unlinkedEpisodes.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 12, color: T.textSecondary, marginBottom: 4 }}>Link to existing episode</div>
              {unlinkedEpisodes.map((ep) => (
                <div key={ep.id} role="button" tabIndex={0} onClick={() => linkEpisode(ep.id)}
                  style={{ fontSize: 12, color: T.encountersPink, cursor: "pointer", padding: "4px 0" }}>
                  + {ep.name}
                </div>
              ))}
            </div>
          )}
          <div role="button" tabIndex={0} onClick={startEpisode}
            style={{ fontSize: 12, color: T.encountersPink, fontWeight: 600, cursor: "pointer", marginTop: 6 }}>
            + Start a new episode with this encounter
          </div>
        </SectionCard>
        {/* ADDED 26 Aug 2026 — real ask: last-updated indicator. */}
        {encounter.updatedAt && (
          <div style={{ textAlign: "center", fontSize: 11, color: T.textSecondary, marginTop: 16 }}>
            Last updated {new Date(encounter.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

// ── Add/Edit sheet ──
// ADDED 9 Oct 2026 (t052) - onOpenGlossary threads the Glossary link on each
// JargonNote down from the module signature. EncountersModule never had it
// before, because nothing on this screen linked out; the Glossary link is
// optional on JargonNote (the one-sentence note is the point of it), so this is
// the only wiring that was needed and there is no dead-link risk if it is absent.
function EncounterEditSheet({ T, encounterId, initialSessionId = "", onClose, onSaved, onBeforeEdit, onAfterEdit, onNavigateToRecord, onOpenGlossary }) {
  const { t: tr } = useTranslation();
  useEscapeToClose(onClose);
  const isNew = !encounterId;
  const [activeFormTab, setActiveFormTab] = useState(ENCOUNTER_EDIT_TABS[0].key);
  const editSheetRef = useRef(null);
  useEffect(() => { editSheetRef.current?.focus(); }, []);
  const [contacts, setContacts] = useLoadedState(loadContacts, [], []);
  const [sessions] = useLoadedState(loadSessions, [], []);
  const kinkNameById = useLoadedMemo(async () => new Map((await KinkRegistry.getAll()).map((kink) => [kink.id, kink.name])), [], new Map());
  // ADDED 8 Nov 2026 — needed to decide whether the selected protection
  // entries include an actual barrier (condom/dental dam). See
  // calculations/protectionBarrier.js for why this is a name match.
  const protectionNameById = useLoadedMemo(async () => new Map((await ProtectionRegistry.getAll()).map((entry) => [entry.id, entry.name])), [], new Map());
  const anonymise = useAnonymiseMode();
  const [showNewSession, setShowNewSession] = useState(false);
  const [showLinkSession, setShowLinkSession] = useState(false);
  const [newSessionTitle, setNewSessionTitle] = useState("");
  // ADDED 26 Aug 2026 — real ask, decided: can't add an Activity for
  // someone not yet in Contacts, since AttendeePicker only searches
  // existing contacts. Rather than blocking with a warning, allow a
  // minimal placeholder contact (name only) created inline, then push
  // The user straight to finishing that contact's real profile right
  // after the Activity saves — the user's own suggested flow. Tracks IDs
  // created THIS session only (not a stored flag on the contact
  // itself — a contact with just a name is already self-evidently
  // incomplete, no schema change needed to detect that later).
  const [placeholderContactIds, setPlaceholderContactIds] = useState([]);
  const createPlaceholderContact = async (name) => {
    const created = await ContactRepository.create({ name });
    setContacts(await loadContacts());
    setPlaceholderContactIds((ids) => [...ids, created.id]);
    return created;
  };
  // 19 Nov — one-tap anonymous attendees. buildAnonymousContacts() supplies
  // the full contact shape pre-flagged markedComplete + excludeFromActiveTracking
  // (already existing fields that mean exactly this). Each created contact gets
  // pushed into the attendees list and marked as one created this session, same
  // as the name-only placeholder path above.
  const addAnonymousAttendee = async (count) => {
    const records = buildAnonymousContacts(count);
    const createdIds = [];
    for (const data of records) {
      const created = await ContactRepository.create(data);
      createdIds.push(created.id);
    }
    setContacts(await loadContacts());
    setPlaceholderContactIds((ids) => [...ids, ...createdIds]);
    set("attendeeIds")([...(form.attendeeIds || []), ...createdIds]);
  };
  // ADDED 19 Aug 2026 — draft autosave, same pattern/reasoning as
  // Contacts — see draftStorage.js.
  const draftKey = `encounterEdit_${encounterId || "new"}`;
  // CHANGED 4 Sep 2026 — encryption groundwork: the isNew/draft cases
  // stay a plain synchronous useState initializer (loadDraft reads
  // sessionStorage directly, not storageAdapter — genuinely synchronous
  // forever, and DEFAULT_ENCOUNTER needs no repository call at all). The
  // edit case's EncounterRepository.getById(encounterId) is the one
  // real async-sensitive call, so it moved to its own effect below
  // instead of the useState initializer, with form falling back to
  // DEFAULT_ENCOUNTER for the one render before it resolves rather than
  // undefined (nothing here null-guards form before rendering fields).
  const [form, setForm] = useState(() => ({ ...DEFAULT_ENCOUNTER, sessionId: initialSessionId }));
  // Fisting counts are recorded on the selected kink's detail pack, which is
  // attributed to the participants. Legacy `fistCount` remains in the data
  // model and is shown read-only in the detail view for older encounters.
  // ADDED 8 Nov 2026 — derived, never stored: "No barrier method" when the
  // selected protection entries name no condom/dental dam. PrEP-only records
  // previously showed protection as if it were handled.
  const selectedProtectionNames = (form.protectionUsed || []).map((id) => protectionNameById.get(id)).filter(Boolean);
  // Do not flash the derived warning while the registry is still resolving:
  // an existing record with a condom selected would briefly read "No barrier
  // method" because its id has no name yet. An empty selection is genuinely
  // no barrier and can be stated immediately.
  const protectionNamesLoaded = (form.protectionUsed || []).length === 0 || protectionNameById.size > 0;
  const selectedBarrier = hasBarrierMethod(selectedProtectionNames);
  const showNoBarrier = protectionNamesLoaded && !selectedBarrier;
  // ADDED 8 Nov 2026 — this sheet's banner is a ~58px bar pinned at top:0, but
  // the tabs were pinned at the shared subheading offset (safe-area + 58), a token that
  // is only correct for page-level banners that carry their own inset. Here the
  // inset is spent by the scroll root instead, so the tabs sat exactly one
  // status bar too low with a strip of page background between banner and tabs.
  // Measure the banner and pin the tabs to its real height.
  const sheetBannerRef = useRef(null);
  const [sheetBannerH, setSheetBannerH] = useState(58);
  useLayoutEffect(() => {
    const el = sheetBannerRef.current;
    if (!el) return undefined;
    const measure = () => {
      const height = Math.round(el.getBoundingClientRect().height);
      if (height > 0) setSheetBannerH(height);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [draftRestored, setDraftRestored] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadDraft(draftKey).then((draft) => {
      if (cancelled) return;
      if (draft) {
        setForm(draft.data);
        setDraftRestored(true);
      }
    });
    return () => { cancelled = true; };
  }, [draftKey]);
  // CHANGED — real bug from the user's own testing: this fired on the
  // very first render too, immediately autosaving the pristine,
  // untouched default form the instant "Add Encounter" opened — so
  // just opening and closing it with zero real edits left a "draft"
  // behind, which then showed as a false "Restored unsaved changes"
  // next time. Skips the initial mount with a ref, only saves once the
  // form has genuinely changed from what it started as.
  //
  // REVISED 4 Sep 2026 — the original fix here (an isFirstRender ref
  // plus a "skip the next autosave" ref set right before the edit-load
  // effect's setForm) looked right but broke under React StrictMode
  // (enabled in main.jsx): StrictMode double-invokes effects on mount,
  // BEFORE the state update from the first invocation is actually
  // applied and re-rendered — so both the loader effect and the
  // autosave effect run twice against the still-stale `form` closure,
  // consuming the one-shot skip flag during that double-invoke dance
  // and leaving nothing to protect the real, later render where `form`
  // actually becomes the loaded record. Caught live: opening Edit on an
  // untouched existing Encounter created a real sessionStorage draft
  // within 300ms, confirmed by reading sessionStorage directly.
  // Fixed with an explicit dirty flag instead of inferring "was this a
  // real edit" from timing/reference-equality: `set()` (the only path
  // a genuine user edit takes) is the one place that flips it, so the
  // autosave effect no longer has to guess.
  const isDirty = useRef(false);
  // ADDED 21 Oct 2026 (t137) - the protection fields are INFERRED from the
  // medication log the app already keeps, rather than asked for again.
  //
  // The owner: "the doxypep tracking options on new encounter form feels
  // clunky.. can we infer this data rather than ask user to do it or make it
  // clearer?" The app already knows: the DoxyPEP doses live in the medication
  // log, which is where the 72-hour countdown, the widget and the
  // notification all read them from.
  //
  // A suggestion is never a silent overwrite: an EMPTY field is filled in
  // (that is the point - one less thing to decide), and a field the user has
  // already chosen is LEFT ALONE, with the suggestion shown beside it as a
  // nudge. The hint under each field says which value came from the logs and
  // why, because a derived value the user cannot see the source of is worse
  // than a question.
  const [protectionHints, setProtectionHints] = useState({ doxyPep: null, prep: null });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const medications = await MedicationRepository.getAll();
      const doxyMed = findDoxyPepMedication(medications);
      const prepMed = findPrEPMedication(medications);
      const doxyLogs = doxyMed ? await LogRepository.getForMedication(doxyMed.id) : [];
      const prepLogs = prepMed ? await LogRepository.getForMedication(prepMed.id) : [];
      if (cancelled) return;
      const suggested = inferProtectionContext({
        myPosition: form.myPosition,
        date: form.date,
        doseLogs: prepLogs,
        hasPrEPMedication: Boolean(prepMed),
        // Judged as of the encounter's own date when there is one, so an
        // encounter logged last week reflects last week's coverage.
        at: form.date ? form.date : undefined,
        now: new Date(),
      });
      if (cancelled) return;
      setProtectionHints({ doxyPep: suggested.doxyPepStatus, prep: suggested.prepCoverage });
      // Fill ONLY the fields the user has not chosen. setForm directly, not
      // set(), because set() marks the form dirty - and an inferred value is
      // not an edit the user made.
      //
      // CHANGED 21 Oct 2026 (t138) - DoxyPEP is NOT filled in here, and no
      // longer asked on the form. It is RETROACTIVE: the only answers that
      // exist when the encounter is created are "not indicated" and "not yet
      // taken" ("missed window" only becomes true 72h later), and a stored
      // snapshot keeps saying "not yet taken" even after the dose is logged.
      // The status is derived wherever it is shown instead - see
      // resolveDoxyPepDisplay() and the read view.
      setForm((f) => {
        const next = { ...f };
        let changed = false;
        if (suggested.prepCoverage && !next.myPrepCoverage) {
          next.myPrepCoverage = suggested.prepCoverage.value;
          changed = true;
        }
        return changed ? next : f;
      });
    })();
    return () => { cancelled = true; };
    // The deps are complete since the DoxyPEP snapshot write went (t138) -
    // the effect used to read form.myDoxyPepStatus, which is why this
    // directive was here.
  }, [form.myPosition, form.date]);
  useEffect(() => {
    const selections = Array.isArray(form.kinksInvolved) ? form.kinksInvolved : [];
    if (!selections.length) {
      if ((form.activityDetails || []).length) setForm((current) => ({ ...current, activityDetails: [] }));
      return;
    }
    setForm((current) => {
      const currentDetails = Array.isArray(current.activityDetails) ? current.activityDetails : [];
      const nextDetails = selections.map((selection, index) => {
        const existing = currentDetails.find((detail) => detail.kinkId === selection.kinkId);
        return existing || {
          id: `activity_detail_${selection.kinkId}_${index}`,
          kinkId: selection.kinkId,
          participantIds: [...(current.attendeeIds || [])],
          count: 0,
          durationMinutes: null,
          fingers: null,
          hands: null,
          depth: null,
          width: null,
          unit: "cm",
          notes: "",
        };
      });
      const unchanged = JSON.stringify(currentDetails) === JSON.stringify(nextDetails);
      return unchanged ? current : { ...current, activityDetails: nextDetails };
    });
  }, [form.kinksInvolved, form.activityDetails, form.attendeeIds]);
  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    // CHANGED — Phase 2 encryption groundwork: EncounterRepository went
    // async — an effect body can't itself be async, wrapped in an IIFE.
    (async () => {
      const draft = await loadDraft(draftKey);
      if (cancelled || draft) return;
      const real = await EncounterRepository.getById(encounterId);
      if (!cancelled && !isDirty.current && real) setForm(real);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounterId, draftKey]);
  useEffect(() => {
    if (!isDirty.current) return;
    saveDraft(draftKey, form);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);
  const set = (key) => (val) => { isDirty.current = true; setForm((f) => ({ ...f, [key]: val })); };
  // ADD — double-tap guard and a pending state for the save button. save() is
  // fully async (repository write, syncDoxyPepAlert + all widget syncs, then a
  // placeholder-contact handoff); tapping Save twice mid-flight used to queue a
  // second identical write.
  const [isSaving, setIsSaving] = useState(false);

  // ADDED — real audit finding: this form had zero required-field
  // validation, unlike every sibling record form (ClinicVisits/
  // Testing/SymptomLog/etc.), which all gate Save on a real field.
  const canSave = form.title.trim().length > 0;

  const save = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      clearDraft(draftKey);
      let record = form;
      if (isNew && record.sessionId) {
        const linkedSession = await SessionRepository.getById(record.sessionId);
        if (!linkedSession || linkedSession.isArchived || linkedSession.status !== "active") {
          record = { ...record, sessionId: "" };
        }
      }
      if (newSessionTitle.trim()) {
        const session = await SessionRepository.create({
          title: newSessionTitle.trim(),
          startAt: form.date || nowAsStoredDateTime(),
          attendeeIds: [...(form.attendeeIds || [])],
        });
        record = { ...form, sessionId: session.id };
      }
      if (isNew) {
        await EncounterRepository.create(record);
      } else {
        // ADDED 19 Aug 2026 — real undo/redo: snapshot taken right
        // before the update actually happens, so undo has the genuine
        // pre-edit state to restore, not a guess.
        // CHANGED — editUndoHelpers.js's captureBeforeEdit/notifyEdited,
        // and now EncounterRepository itself (Phase 2 encryption
        // groundwork), are all async — every step here awaited.
        await onBeforeEdit?.(encounterId);
        await EncounterRepository.update(encounterId, record);
        await onAfterEdit?.(encounterId);
      }
      // ADDED 26 Aug 2026 — real ask: DoxyPEP 72h notification. A new or
      // edited Activity is exactly what can start (or, if myPosition was
      // edited to no longer qualify, clear) a countdown — re-sync
      // immediately rather than waiting for the next app open.
      syncDoxyPepAlert();
      syncAllWidgets();
      if (typeof window !== "undefined") window.dispatchEvent(new Event("shos-session-changed"));
      // ADDED 26 Aug 2026 — real ask: push straight to finishing the
      // placeholder contact's profile right after the Activity saves,
      // if one was created this session. Only the most recent one if
      // several — finishing one at a time is enough, the rest are still
      // easy to find in Contacts afterward.
      onSaved(placeholderContactIds[placeholderContactIds.length - 1] || null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div role="dialog" aria-label={isNew ? "Add Encounter" : "Edit Encounter"} ref={editSheetRef} tabIndex={0} style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", paddingBottom: "calc(80px + env(safe-area-inset-bottom))", background: T.bg, zIndex: 200, overflowY: "auto" }} data-encounter-sheet>
      {/* ADDED — real report: same thin-border desktop-width-cap
          treatment already applied to this module's other screens.

          CHANGED 13 Oct 2026 (t063) - `display: flex; justifyContent: center`
          REMOVED from this element. It is the SCROLLER, and a flex container's
          content box is the box minus its padding, so a form taller than that
          overflows the box rather than extending its scroll range - meaning the
          bottom of a long Add/Edit Activity form could not be scrolled to at
          all. The inner wrapper keeps its minHeight (which is a deliberate
          full-bleed background decision) and gains `margin: "0 auto"` to keep
          the desktop centring that justifyContent was providing. Same fix, same
          reasoning as My Profile and the Clinic Card. Pinned by
          scrollingFlexGuard.test.js. */}
      <div style={{ width: "100%", margin: "0 auto", background: T.bg, minHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))" }}>
      {/* CHANGED 26 Aug 2026 — real ask: forms (Add/Edit Activity)
          should also have the module banner title, matching every
          other module screen. */}
      {/* ADDED 16 Sep 2026 — real ask (#82, cross-module consistency
          pass): match the rounded-bottom-corner/subtle-border treatment
          the 4 real screen-title banners already got, and the shared
          TYPE.sheetTitle token instead of a hand-typed duplicate of it
          (matching Testing/Clinic Visits' own sheet-title banners). */}
      <div ref={sheetBannerRef} style={{ position: "sticky", top: 0, background: T.encountersPink, padding: 16, borderBottom: "1px solid rgba(0,0,0,0.08)", borderRadius: "0 0 16px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
  <div aria-hidden="true" data-notch-band="1" style={{ position: "absolute", left: 0, right: 0, bottom: "100%", height: "env(safe-area-inset-top)", background: T.encountersPink, pointerEvents: "none" }} />
        <h1 style={{ ...TYPE.sheetTitle, margin: 0, color: "#FFFFFF" }}>{isNew ? tr("encounters.addEncounter", "Add Encounter") : tr("encounters.editEncounter", "Edit Encounter")}</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div onClick={() => canSave && !isSaving && save()} role={canSave ? "button" : undefined} tabIndex={canSave ? 0 : undefined} aria-label="Save" onKeyDown={canSave ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!isSaving) save(); } } : undefined}
            style={{ padding: "6px 14px", borderRadius: radius.full, background: canSave ? "#FFFFFF" : "rgba(255,255,255,0.3)", color: canSave ? T.encountersPink : "rgba(255,255,255,0.7)", fontWeight: 700, fontSize: TYPE.control.fontSize, cursor: canSave ? "pointer" : "default" }}>
            {isSaving ? tr("common.saving", "Saving…") : tr("common.save", "Save")}
          </div>
          <X size={22} color="#FFFFFF" style={{ cursor: "pointer" }} onClick={onClose} aria-label="Close" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} />
        </div>
      </div>

      {form.sessionId && !showLinkSession && (
        <div style={{ margin: "10px 16px 0", padding: "10px 14px", borderRadius: radius.md, background: `${T.encountersPink}18`, border: `2px solid ${T.encountersPink}`, fontSize: TYPE.control.fontSize, color: T.textPrimary, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.6, color: T.encountersPink }}>{tr("encounters.session", "Session")}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            {sessions.find((s) => s.id === form.sessionId)?.title || tr("encounters.sessionMissing", "Linked session (not found)")}
            {sessions.find((s) => s.id === form.sessionId)?.status === "active" ? " (active)" : sessions.find((s) => s.id === form.sessionId)?.status === "closed" ? " (closed)" : ""}
          </span>
          <span role="button" tabIndex={0} aria-label={tr("encounters.changeSession", "Change or remove linked session")} onClick={() => setShowLinkSession(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowLinkSession(true); } }} style={{ flexShrink: 0, fontSize: 11, color: T.encountersPink, cursor: "pointer", textDecoration: "underline", minHeight: 30, display: "flex", alignItems: "center" }}>
            {tr("encounters.changeSessionShort", "Change")}
          </span>
        </div>
      )}
{draftRestored && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, margin: "10px 16px 0", fontSize: 11, color: T.actionGreenText, background: `${T.actionGreen}15`, borderRadius: radius.sm, padding: "6px 10px" }}>
          <span>{tr("encounters.draftRestored", "Restored unsaved changes from earlier.")}</span>
            <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={async () => { clearDraft(draftKey); setForm(isNew ? { ...DEFAULT_ENCOUNTER, sessionId: initialSessionId } : await EncounterRepository.getById(encounterId)); }}
            style={{ fontWeight: 700, cursor: "pointer", textDecoration: "underline", flexShrink: 0 }}>
            Clear & start fresh
          </span>
        </div>
      )}

      <div style={{ padding: "0 16px 60px" }}>
        <FormTabs tabs={ENCOUNTER_EDIT_TABS} activeKey={activeFormTab} onChange={setActiveFormTab} stickyTop={`${sheetBannerH}px`}
          ariaLabel="Encounter form sections" accent={T.encountersPink} accentText={T.encountersPink}
          textColor={T.textSecondary} border={T.border} surface={T.bg}>
        <div>
        <SectionCard title={tr("encounters.overview", "Overview")} T={T}>
          <TextField label="Title" value={form.title} onChange={set("title")} T={T} placeholder={tr("encounters.titlePlaceholder", "e.g. Alex — coffee then back to theirs")} />
          <DateTimeField label={tr("encounters.dateTime", "Date & time")} value={form.date} onChange={set("date")} T={T} />
          {/* ADDED — real ask: "optional end time for encounter (ie if
              multiday or particularly long)". `dateEnd` already existed
              on the data model (DEFAULT_ENCOUNTER) but had no UI
              anywhere — genuinely wired up now. Left blank by default
              and no separate toggle needed: it's just an optional
              field, same pattern as Clinic Visits' own "(optional)"
              Location field. */}
          {form.dateEnd ? (
            <>
              <DateTimeField label={tr("encounters.endDateTime", "End date & time")} value={form.dateEnd} onChange={set("dateEnd")} T={T} />
              <div style={{ padding: "0 0 8px" }}>
                <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => set("dateEnd")("")} style={{ fontSize: 11, color: T.textSecondary, cursor: "pointer", textDecoration: "underline" }}>{tr("encounters.removeEndTime", "Remove end time")}</span>
              </div>
            </>
          ) : (
            <div style={{ padding: "8px 0" }}>
              <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => set("dateEnd")(form.date || `${nowAsDateTimeLocalString()}:00.000Z`)}
                style={{ fontSize: 12, fontWeight: 700, color: T.encountersPink, cursor: "pointer" }}>
                + {tr("encounters.addEndTime", "Add end date & time (multi-day or long encounter)")}
              </span>
            </div>
          )}
          <SelectField label={tr("encounters.encounterType", "Encounter type")} value={form.encounterType} onChange={set("encounterType")} options={ENCOUNTER_TYPE_OPTIONS} T={T} />
          <SelectField label={tr("encounters.wouldMeetAgain", "Would meet again")} value={form.wouldMeetAgain} onChange={set("wouldMeetAgain")} options={WOULD_MEET_AGAIN_OPTIONS} T={T} />
          {showLinkSession && (
            <div style={{ padding: "0 0 8px" }}>
              <SelectField
                label={tr("encounters.session", "Session (optional)")}
                value={form.sessionId}
                onChange={set("sessionId")}
                options={sessions.filter((session) => !session.isArchived && (session.status === "active" || session.id === form.sessionId)).map((session) => ({ value: session.id, label: `${session.title || "Untitled session"}${session.status === "active" ? "" : " (closed)"}` }))}
                T={T}
              />
              <div role="button" tabIndex={0} onClick={() => { set("sessionId")(""); setShowLinkSession(false); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); set("sessionId")(""); setShowLinkSession(false); } }} style={{ color: T.textSecondary, fontSize: 11, cursor: "pointer", textDecoration: "underline" }}>
                Clear linked session
              </div>
            </div>
          )}
          {!showLinkSession && !showNewSession && !form.sessionId && (
            <div style={{ display: "flex", gap: 14, padding: "0 0 8px" }}>
              <div role="button" tabIndex={0} onClick={() => setShowLinkSession(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowLinkSession(true); } }} style={{ color: T.encountersPink, fontSize: 12, fontWeight: 700, cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>
                + Link existing session
              </div>
              <div role="button" tabIndex={0} onClick={() => setShowNewSession(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowNewSession(true); } }} style={{ color: T.encountersPink, fontSize: 12, fontWeight: 700, cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>
                + Start a new session
              </div>
            </div>
          )}
          {showNewSession && (
            <div style={{ padding: "0 0 8px" }}>
              <TextField label="New session name" value={newSessionTitle} onChange={setNewSessionTitle} T={T} placeholder="e.g. Saturday night" />
              <div role="button" tabIndex={0} onClick={() => { setShowNewSession(false); setNewSessionTitle(""); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowNewSession(false); setNewSessionTitle(""); } }} style={{ color: T.textSecondary, fontSize: 11, cursor: "pointer", textDecoration: "underline" }}>
                Cancel new session
              </div>
            </div>
          )}
          {!form.sessionId && (
            <TextField label={tr("encounters.sessionOther", "Session (other — not listed)")} value={form.sessionNote} onChange={set("sessionNote")} T={T} placeholder="Brief note if this does not match a saved session" />
          )}
          <TextField label={tr("encounters.enjoymentRating", "Enjoyment rating (0–100)")} value={form.enjoymentRating} onChange={set("enjoymentRating")} T={T} type="number" />
          {/* 19 Nov — separate axes from the 0-100 number above: what
              protection FAILED (condom or medication) and what aftercare
              happened. Kissing/cuddling/groping already live in myPosition;
              these capture the rest without overloading the rating. */}
          <MultiSelectChips label={tr("encounters.protectionFailure", "Contraceptive failure")} value={form.protectionFailure || []} onChange={set("protectionFailure")} options={PROTECTION_FAILURE_OPTIONS} T={T} />
          <MultiSelectChips label={tr("encounters.aftercare", "Aftercare / how it felt")} value={form.aftercare || []} onChange={set("aftercare")} options={AFTERCARE_OPTIONS} T={T} />
        </SectionCard>

        {/* CHANGED 26 Aug 2026 — real ask: "who and where" together —
            Location moved up here from near the bottom of the form,
            merged into the same section as Attendees. */}
        <SectionCard title={tr("encounters.attendeesLocation", "Attendees & Location")} T={T}>
          <AttendeePicker value={form.attendeeIds} onChange={set("attendeeIds")} T={T} contacts={contacts} onCreatePlaceholder={createPlaceholderContact} onAddAnonymous={addAnonymousAttendee} />
          <RegistrySinglePicker label={tr("encounters.location", "Location")} value={form.locationId} onChange={set("locationId")} T={T} registry={LocationsRepository} placeholder={tr("encounters.locationPlaceholder", "e.g. His place, Sauna, or a written address")} showLocateButton contacts={contacts} attendeeIds={form.attendeeIds} />
        {/* ADDED 25 Nov (owner's real finding): a hotel stay with someone
            over is a one-off WHERE, not a permanent place. Typing a hotel
            into the picker above would call findOrCreate() and leave a saved
            location behind; this field stays on the encounter only and is
            never written to LocationsRepository or My Profile. */}
        <div style={{ paddingTop: 10 }}>
          <label htmlFor="encounter-temp-location" style={{ display: "block", fontSize: 12, fontWeight: 700, color: T.textSecondary, marginBottom: 4 }}>
            {tr("encounters.tempLocation", "Temporary location")}
          </label>
          <input id="encounter-temp-location" value={form.temporaryLocation || ""} onChange={set("temporaryLocation")}
            placeholder={tr("encounters.tempLocationPlaceholder", "Hotel name or room — not saved as a place")} aria-label={tr("encounters.tempLocation", "Temporary location")}
            style={{ width: "100%", boxSizing: "border-box", padding: "8px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.bg, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: TYPE.control.fontSize, minHeight: 44 }} />
          <div style={{ fontSize: 11, color: T.textDisabled, marginTop: 4 }}>
            {tr("encounters.tempLocationHelp", "For one-off stays such as a hotel. Stored on this encounter only — no saved place, no address on you.")}
          </div>
        </div>
        </SectionCard>
        </div>

        <div>
        <SectionCard title={tr("encounters.practices", "Practices")} T={T}>
          <SelectField label="My role" value={form.myRole} onChange={set("myRole")} options={MY_ROLE_OPTIONS} T={T} />
          {/* ADDED 9 Oct 2026 (t052) — "Dom" and "sub" sit in a dropdown whose
              label says "role" and nothing else. This is a DYNAMIC, and the
              position chips directly below are a different axis again. */}
          <JargonNote theme={T} noteKey="role-axes" label="role" onOpen={onOpenGlossary} />
          <GivingReceivingChips label="My position" value={form.myPosition} onChange={set("myPosition")} options={MY_POSITION_OPTIONS} T={T} />
          <MultiSelectChips label="Where did I cum?" value={form.whereICame} onChange={set("whereICame")} options={CUM_LOCATION_OPTIONS} T={T} />
          <MultiSelectChips label="Where did my partner cum?" value={form.whereHeCame} onChange={set("whereHeCame")} options={CUM_LOCATION_OPTIONS} T={T} />
          {/* CHANGED 17 Nov 2026 (owner): "Loads during this encounter" only
              matters once a cum location is recorded. Hiding it until then
              removes an irrelevant field from the common no-cum case; the value
              is preserved in form state, so tapping a location reveals it again. */}
          {(hasCumLocation(form.whereICame) || hasCumLocation(form.whereHeCame) || form.loadsCount != null) && (
            <TextField label="Loads during this encounter" value={form.loadsCount} onChange={set("loadsCount")} T={T} type="number" />
          )}
        </SectionCard>

        <SectionCard title={tr("encounters.kinkChems", "Kink & chems")} T={T}>
          <RegistryTagPicker label="Kinks involved" value={form.kinksInvolved} onChange={set("kinksInvolved")} T={T} registry={KinkRegistry} trackRole roleOptions={KINK_ROLE_OPTIONS} resolveSynonym={resolveKinkSynonym} analyzeEntry={analyzeKinkEntry} getRoleOptionsForKink={getKinkRoleOptions} />
          {(form.activityDetails || []).map((detail) => {
            const selectedKink = (form.kinksInvolved || []).find((entry) => entry.kinkId === detail.kinkId);
            return (
            <KinkDetailEditor
              key={detail.id}
              detail={detail}
              kinkName={kinkNameById.get(detail.kinkId) || "Custom activity"}
              role={selectedKink?.role || ""}
              contacts={contacts}
              anonymise={anonymise}
              onChange={(changes) => {
                isDirty.current = true;
                setForm((current) => ({
                  ...current,
                  activityDetails: (current.activityDetails || []).map((item) => item.id === detail.id ? { ...item, ...changes } : item),
                }));
              }}
              T={T}
            />
          )})}
          <RegistryTagPicker label="Chems/alcohol used" value={form.chemsAlcoholUsed} onChange={set("chemsAlcoholUsed")} T={T} registry={ChemsRegistry} resolveSynonym={resolveChemSynonym} />
        </SectionCard>

        <SectionCard title={tr("encounters.protectionMedication", "Protection & medication context")} T={T}>
          <RegistryTagPicker label="Protection used" value={form.protectionUsed} onChange={set("protectionUsed")} T={T} registry={ProtectionRegistry}
            derivedChips={showNoBarrier && !selectedProtectionNames.includes(NO_BARRIER_LABEL) ? [{ label: NO_BARRIER_LABEL }] : []} />
          {showNoBarrier && (
            <div style={{ fontSize: 11, color: T.textSecondary, marginTop: -2, marginBottom: 8, lineHeight: 1.4 }}>
              Add a condom or dental dam if one was used — otherwise this record shows “{NO_BARRIER_LABEL}”. The label is worked out from your selections; nothing extra is stored.
            </div>
          )}
          <SelectField label="My PrEP coverage" value={form.myPrepCoverage} onChange={set("myPrepCoverage")} options={PREP_COVERAGE_OPTIONS} T={T} />
          {/* ADDED 21 Oct 2026 (t137) - where the value came from. */}
          {protectionHints.prep && (
            <div style={{ fontSize: 11, color: T.textSecondary, marginTop: -2, marginBottom: 8, lineHeight: 1.4 }}>
              {form.myPrepCoverage === protectionHints.prep.value
                ? `Set from your medication log: ${protectionHints.prep.value} — ${protectionHints.prep.reason}.`
                : `Your logs suggest “${protectionHints.prep.value}” — ${protectionHints.prep.reason}.`}
            </div>
          )}
          {/* ADDED 9 Oct 2026 (t052) — one option here literally reads
              "Adequate - Event-based (2-1-1)". A reader who has not met the
              regimen name has no way to tell that schedule from "Adequate -
              daily" by looking at it. */}
          <JargonNote theme={T} noteKey="prep-2-1-1" label="2-1-1" onOpen={onOpenGlossary} />
          {/* CHANGED 21 Oct 2026 (t138) - the DoxyPEP SELECT is gone.
              DoxyPEP is retroactive, so the answer that is true when the
              encounter is created is not the answer that is true a week
              later; storing it froze "not yet taken" for ever. It is shown
              here as the DERIVED answer, with its source, and the real
              value lives in the read view (resolveDoxyPepDisplay). */}
          {protectionHints.doxyPep && (
            <div style={{ fontSize: 11, color: T.textSecondary, marginTop: -2, marginBottom: 8, lineHeight: 1.4 }}>
              DoxyPEP, from your medication log: {protectionHints.doxyPep.value} — {protectionHints.doxyPep.reason}. It is worked out from your dose log rather than asked, so it stays right as you log doses.
            </div>
          )}
        </SectionCard>
        </div>

        <div>
        <SectionCard title={tr("encounters.health", "Health")} T={T}>
          <RegistryTagPicker label="Symptoms noted" value={form.symptomsNoted} onChange={set("symptomsNoted")} T={T} registry={SymptomsRegistry} />
        </SectionCard>

        <SectionCard title={tr("encounters.notes", "Notes")} T={T}>
          <textarea value={form.notes} onChange={(e) => set("notes")(e.target.value)} rows={4} aria-label="Notes"
            style={{ width: "100%", padding: "10px 12px", borderRadius: radius.sm, border: `1px solid ${T.border}`, background: T.surfaceVariant, color: T.textPrimary, fontFamily: FONT_FAMILY, fontSize: 14, boxSizing: "border-box", marginTop: 8 }} />
        </SectionCard>
        </div>
        </FormTabs>
      </div>
      </div>
    </div>
  );
}

// ── Top-level module component — same shape as the Contacts/Medication
// top-level components, so App.jsx's switcher can drop this in directly. ──
// ADDED 19 Aug 2026 — real ask, the user's own example (edit an Encounter,
// realise it was wrong, want undo/redo): shared toast, same visual
// pattern as Medication's own undo/redo toast, kept consistent rather
// than inventing a new look for the same idea.
function EditUndoToast({ toast, onUndo, onRedo, T }) {
  if (!toast) return null;
  const isUndo = toast.mode === "undo";
  // CHANGED — real ask: this sat at top:12, directly on top of the
  // screen's own back button — the instinctive "do the edit, then tap
  // back" motion hit the toast instead. top:64 clears every header
  // shape in this app.
  return (
    <div onClick={isUndo ? onUndo : onRedo}
      role="button" tabIndex={0} aria-label={isUndo ? "Undo" : "Redo"} aria-live="polite"
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (isUndo ? onUndo : onRedo)(); } }}
      style={{ position: "fixed", top: 64, left: "50%", transform: "translateX(-50%)", width: 340, background: isUndo ? "#1B1B1F" : T.encountersPink, color: "#FFFFFF", borderRadius: 999, padding: "10px 16px", fontSize: TYPE.control.fontSize, fontWeight: 600, textAlign: "center", cursor: "pointer", boxShadow: "0 8px 24px rgba(0,0,0,.25)", zIndex: 230, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      {isUndo ? <Check size={14} /> : <RefreshCcw size={14} />}
      {isUndo ? "Encounter updated — tap to undo" : "Undone — tap to redo"}
    </div>
  );
}

// ADDED 9 Oct 2026 (t052) - onOpenGlossary, threaded to the JargonNote bubbles
// on the edit form. App.jsx already passes it to every ActiveModule (line 2875),
// so this signature change is all that was needed; no new call site.
export default function EncountersModule({ openAddOnMount = false, onConsumedQuickAdd, prefillData, onConsumedPrefill, openRecordId, onConsumedRecordOpen, onNavigateToRecord, registerModuleBackHandler, onQuickExit, onOpenGlossary } = {}) {
  const [darkMode] = useDarkModePreference();
  const T = darkMode ? buildDark() : buildLight();
  const [screen, setScreen] = useState({ name: "landing" });
  // CHANGED 26 Aug 2026 — real gap found and fixed: lifted from
  // ActivityLanding (see that component's own comment for the full
  // reasoning) — encounters/deletedRecent/undoDelete/triggerDelete now
  // live at the real module level, shared by both ActivityLanding and
  // ActivityDetails.
  const [encounters, setEncounters] = useLoadedState(loadEncounters, [], []);
  const refresh = () => { loadEncounters().then(setEncounters); };
  // CHANGED 26 Aug 2026 — real ask, previously flagged low-priority and
  // now built: redo for delete, not just undo — same {mode, records}
  // shape already proven in Contacts (this session's reference
  // implementation) and editUndoHelpers.js's own undo/redo for edits.
  const [deleteToast, setDeleteToast] = useState(null); // { mode: "undo" | "redo", records }
  const undoTimerRef = useRef(null);
  const undoDelete = async () => {
    if (!deleteToast) return;
    for (const record of deleteToast.records) await EncounterRepository.restore(record);
    refresh();
    await syncAllWidgets();
    if (typeof window !== "undefined") window.dispatchEvent(new Event("shos-session-changed"));
    clearTimeout(undoTimerRef.current);
    setDeleteToast({ mode: "redo", records: deleteToast.records });
    undoTimerRef.current = setTimeout(() => setDeleteToast(null), 8000);
  };
  const redoDelete = async () => {
    if (!deleteToast) return;
    await TrashRepository.add("encounters", deleteToast.records);
    for (const r of deleteToast.records) await EncounterRepository.delete(r.id);
    refresh();
    await syncAllWidgets();
    if (typeof window !== "undefined") window.dispatchEvent(new Event("shos-session-changed"));
    setDeleteToast(null);
    clearTimeout(undoTimerRef.current);
  };
  const triggerDelete = async (records) => {
    await TrashRepository.add("encounters", records);
    for (const r of records) await EncounterRepository.delete(r.id);
    await syncAllWidgets();
    if (typeof window !== "undefined") window.dispatchEvent(new Event("shos-session-changed"));
    setDeleteToast({ mode: "undo", records });
    clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setDeleteToast(null), 8000);
  };
  // ADDED 26 Aug 2026 — real ask: back should go one step within this
  // module. Same real screen shape as Testing (landing/detail/edit).
  useEffect(() => {
    if (!registerModuleBackHandler) return;
    registerModuleBackHandler(() => {
      if (screen.name === "edit") {
        setScreen(screen.id ? { name: "detail", id: screen.id } : { name: "landing" });
        return true;
      }
      if (screen.name === "detail") {
        setScreen({ name: "landing" });
        return true;
      }
      return false;
    });
    return () => registerModuleBackHandler(null);
  }, [screen, registerModuleBackHandler]);

  // ADDED 19 Aug 2026 — see editUndoHelpers.js for the full reasoning.
  // One hook instance per module, per the user's explicit scoping rule.
// FIXED 27 Sep 2026 - onChanged is the callback useEditUndo fires after
  // an undo or redo, to tell the host module its list is now stale. Without it
  // the repository write succeeds and the toast says "undone", but the list
  // still shows the edited value - the app claims an undo worked while
  // displaying the opposite. 7 of 11 call sites omitted it; MenstrualHealth and
  // SymptomLog were the only two already passing it.
  const editUndo = useEditUndo(EncounterRepository, refresh);

  // ADDED 19 Aug 2026 — same Dashboard quick-add pattern as Contacts;
  // see that file for the fuller reasoning on why mount-only is enough.
  useEffect(() => {
    if (openAddOnMount) {
      setScreen({ name: "edit", id: null, sessionId: prefillData?.sessionId || "" });
      onConsumedQuickAdd?.();
      if (prefillData) onConsumedPrefill?.();
    }
    // ADDED — real ask: real cross-module navigation, same mount-time
    // pattern as Contacts' own version — deep-links straight to a
    // specific encounter when arriving here via a tapped record from
    // Contacts' Timeline, instead of always landing on the plain list.
    if (openRecordId) {
      setScreen({ name: "detail", id: openRecordId });
      onConsumedRecordOpen?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FIXED 19 Aug 2026 — real bug the user spotted ("looked like Times New
  // Roman"): every other module wraps its content in a div that sets
  // fontFamily: 'Public Sans' AND loads the actual Google Font via a
  // <style>@import</style> tag. This module never did either — it just
  // returned each screen's content directly. Individual elements that
  // explicitly set fontFamily: FONT_FAMILY would still
  // fall through to the browser's default serif font, because Public
  // Sans itself was never actually loaded here, and anything that
  // *didn't* set its own fontFamily had nothing to inherit from either.
  // Same fix as every other module: one wrapper, one font import,
  // applied once regardless of which screen is showing.
  let screenContent = null;
  if (screen.name === "landing") {
    screenContent = (
      <ActivityLanding T={T}
        onOpenEncounter={(id) => setScreen({ name: "detail", id })}
        onAdd={(sessionId = "") => setScreen({ name: "edit", id: null, sessionId })}
        encounters={encounters} refresh={refresh} deleteToast={deleteToast} undoDelete={undoDelete} redoDelete={redoDelete} triggerDelete={triggerDelete} onQuickExit={onQuickExit} />
    );
  } else if (screen.name === "detail") {
    screenContent = (
      <ActivityDetails T={T} encounterId={screen.id}
        onBack={() => setScreen({ name: "landing" })}
        onEdit={(id) => setScreen({ name: "edit", id })}
        onNavigateToRecord={onNavigateToRecord} triggerDelete={triggerDelete} refresh={refresh} />
    );
  } else if (screen.name === "edit") {
    screenContent = (
      <EncounterEditSheet T={T} encounterId={screen.id} initialSessionId={screen.sessionId || ""} onOpenGlossary={onOpenGlossary}
        onClose={() => setScreen(screen.id ? { name: "detail", id: screen.id } : { name: "landing" })}
        onSaved={(placeholderContactId) => {
          // FIXED 27 Sep 2026 - the list was not re-read after a save, so a
          // new or edited Encounter was genuinely written to storage but did
          // not appear in the list the user returned to. Confirmed live in a
          // browser: the record was only visible after a tab switch, because
          // a tab switch remounts the module and re-runs the loader. This
          // hand the user their own new record to the Home screen just to
          // make it show up. refresh() existed and was already wired to the
          // delete paths - only the save paths skipped it.
          refresh();
          if (placeholderContactId) {
            onNavigateToRecord?.("contacts", placeholderContactId);
          } else {
            setScreen(screen.id ? { name: "detail", id: screen.id } : { name: "landing" });
          }
        }}
        onBeforeEdit={editUndo.captureBeforeEdit}
        onAfterEdit={editUndo.notifyEdited}
        onNavigateToRecord={onNavigateToRecord} />
    );
  }

  return (
    <div style={{ fontFamily: FONT_FAMILY }}>
      <EditUndoToast toast={editUndo.toast} onUndo={editUndo.undo} onRedo={editUndo.redo} T={T} />
      {screenContent}
    </div>
  );
}
