// encounterRepository.js
//
// PLAIN-LANGUAGE PURPOSE
// -----------------------
// This is the Encounters module's repository — same shape as
// ContactRepository and MedicationRepository (getAll/getById/create/
// update/archive, opaque human-readable IDs, structuredClone on every
// read so nothing outside this file can mutate stored data directly).
//
// BUILT FROM A FRESH LIVE NOTION FETCH, 18 Aug 2026 — not from any
// cached summary. The live Encounters data source has 21 properties.
//
// RELATION FIELDS — six of them, split into two real groups:
//
// 1. Attendees → Contacts. Contacts module is already built, so this is
//    a REAL link: `attendeeIds` is the one stored fact (an array of
//    contact_XXX ids). Everything Contacts already shows as a Notion
//    rollup — Encounter Count, Average/Highest Enjoyment, Last
//    Interaction — is NOT duplicated onto the contact record. It's
//    computed on read from Encounters, in encounterCalculations.js,
//    the same "store facts, derive state" pattern already used for
//    Medication stock. Contact<->Encounter linking is one-directional
//    in storage (Encounter holds attendeeIds) and two-directional in
//    the UI (both screens can show the relationship).
//
// 2. Location, Kinks Involved, Protection Used, Chems/Alcohol used,
//    Symptoms noted → all point to Notion registries that don't exist
//    as app modules yet. Inlined here as plain text/array fields,
//    exactly the precedent set by the Contacts module (Stated Kinks,
//    Limits, etc. before a Kink Registry module exists).
//
//    "Doxy doses" (→ the real, already-built Medications Log) is
//    DELIBERATELY NOT a field here at all, per the user's 18 Aug 2026
//    reasoning: DoxyPEP is event-triggered in principle, but in
//    practice it only gets acknowledged/logged alongside his other
//    daily medications — not from within an Encounter record. So this
//    isn't a "not built yet" stub like the others above, it's a "this
//    link isn't the right model" call. `myDoxyPepStatus` (his DoxyPEP
//    coverage/status AT the time of the encounter, a real Notion
//    select field with genuine data) is kept — that's a different,
//    still-relevant fact from the doses-taken relation.
//
// `Time of Day` is a Notion FORMULA (derived from Date) — not a stored
// field here either. See encounterCalculations.js: timeOfDay(date).

import { localStorageAdapter as storage } from "../storage/storageAdapter.js";
// ADDED — real gap found via the new orphan-reference checker
// (orphanReferenceCheck.js): delete-time cleanup for Symptom Log's own
// relatedEncounterIds and Episode's own startEncounterId/
// atRiskEncounterIds/notifiedEncounterIds, all of which reference an
// Encounter by id.
import { SymptomLogRepository } from "./symptomLogRepository.js";
import { EpisodeRepository } from "./episodeRepository.js";

// Exported 30 Oct 2026, matching contactRepository.js's own precedent —
// backupService.js's restore verification reads this key back from
// storage to prove a restore actually persisted, and duplicating the
// literal there would silently drift if the key ever changed.
export const STORAGE_KEY = "shos_encounters";

// ---------------------------------------------------------------------
// Known option sets — copied verbatim from the live Notion select/
// multi-select option lists fetched this session. Not reordered or
// edited; SPAG cleanup, if wanted, is a separate Notion-side pass per
// the project's own standing rule (fix schema issues during a database
// pass, not silently while porting).
// ---------------------------------------------------------------------

// ADDED 25 Nov (owner): "Hotel" is a real encounter context - a stay where
// someone came over - and the owner asked for it to work like Sauna: a
// category on the encounter, no permanent place/address required. Hotel was
// already a LOCATION TYPE; this is the encounter-side category it lacked.
export const ENCOUNTER_TYPE_OPTIONS = ["Hookup", "Group", "Date/Chill", "Sauna", "Hotel", "Event", "Other"];

// CHANGED 18 Aug 2026 — "Anal – top"/"Anal - bottom" renamed to
// "Anal - giving"/"Anal - receiving" for consistency with every other
// item here (the user's real feedback: Top/Bottom is anal-sex-specific
// terminology, Giving/Receiving is the term that actually fits all of
// these). Nothing removed — Kissing/Cuddling/Groping/Mutual
// masturbation/Kink/Toys stay exactly as they were; the UI (see
// GivingReceivingChips in SHOS_Encounters_Prototype.jsx) is what
// changed, splitting the "- giving"/"- receiving" pairs into two
// columns and showing everything else in a third group below, not this
// list itself.
// CHANGED 19 Aug 2026 — reordered per the user's ask (Oral > Rimming >
// Fingering > Anal > Vaginal), and Vaginal added as a new giving/
// receiving pair — didn't exist as an option before.
export const MY_POSITION_OPTIONS = [
  "Oral - giving", "Oral - receiving",
  "Rimming - giving", "Rimming - receiving",
  "Fingering - giving", "Fingering - receiving",
  "Anal - giving", "Anal - receiving",
  "Vaginal - giving", "Vaginal - receiving",
  "Kissing", "Cuddling", "Groping", "Mutual masturbation", "Kink", "Toys",
];

export const CUM_LOCATION_OPTIONS = [
  "Internal - Mouth", "Internal - Ass", "Internal - Vagina",
  "External - Body/Face", "External - Hand", "Didn't happen",
];

// CHANGED 19 Aug 2026 — real feedback: "Dom, Switch" was a leftover
// combo value from before Dom and Switch existed as separate options —
// redundant now that both exist individually, removed. "Neither" also
// dropped — the user's own reordering explicitly listed only these 5,
// and it overlapped conceptually with N/A anyway. Reordered to Dom >
// Switch > Sub > Vanilla > N/A, and "Vanilla / N/A" split into its
// own two separate options rather than one combined choice.
// CHANGED 19 Aug 2026 — real ask: same house style fix as
// BDSM_ROLE_OPTIONS in contactRepository.js — "Dom" capitalized, "sub"
// lowercase.
export const MY_ROLE_OPTIONS = ["Dom", "Switch", "sub", "Vanilla", "N/A"];

// ADDED 19 Nov 2026 — contraceptive failure (barrier OR medication, since the
// owner's example was vomiting after a dose as well as condom break/slip) and
// aftercare/mood. Both are facts noticed at the time, never derived; neither
// duplicates myPosition's neutral acts (Kissing/Cuddling/Groping) or the
// 0-100 enjoymentRating number.
export const PROTECTION_FAILURE_OPTIONS = [
  "Condom broke", "Condom slipped", "No barrier used", "Vomited after dose", "Missed dose", "Other",
];
export const AFTERCARE_OPTIONS = [
  "Cleaning / shower", "Food / drink", "Sleep", "Reassurance", "Cuddling", "Talked afterwards", "Felt close", "Felt distant", "Other",
];

export const PREP_COVERAGE_OPTIONS = [
  "Adequate - daily (≥4/week)", "Adequate - Event-based (2-1-1)",
  "Missed dose", "Inadequate/recently started", "Not on PrEP",
];

export const DOXYPEP_STATUS_OPTIONS = [
  "Not indicated", "Indicated - taken", "Indicated - not yet taken",
  "Indicated - missed window", "N/A",
];

export const WOULD_MEET_AGAIN_OPTIONS = ["Absolutely", "Yes", "If he makes effort", "Maybe", "No"];

// ---------------------------------------------------------------------
// Default shape — single source of truth for "what does an empty
// encounter look like", same role DEFAULT_CONTACT plays for Contacts.
// ---------------------------------------------------------------------

export const DEFAULT_ENCOUNTER = {
  isDemo: false,
  title: "",
  date: "", dateEnd: "", isDateTime: false,
  encounterType: "",
  attendeeIds: [],
  // CHANGED 18 Aug 2026 — Location, Kinks Involved, Protection Used,
  // Chems/Alcohol used, and Symptoms noted now hold REGISTRY IDs, not
  // free text. Locations, Kink Registry, Protection Registry, Chems
  // Registry, and Symptoms Registry are all real, built modules as of
  // this session. `locationId` is singular (was `location`, a string)
  // — Notion's Location relation technically allows several, but every
  // real Type option ("His House", "His Car") reads as inherently one
  // location per encounter; flagged as a deliberate simplification, not
  // an oversight, same as AttendeePicker's single-contact-per-Location
  // choice in locationsRepository.js.
  locationId: "",
  // ADDED 25 Nov (owner): a ONE-OFF location for the encounter only - e.g.
  // "Hotel X, room 412". Deliberately NOT a Locations registry entry and
  // never an address on My Profile: findOrCreate() would make it a saved
  // place that outlives the stay, which is exactly what the owner refused.
  // Plain string on the record (like `notes`), so defensive-default merge
  // keeps old backups valid and no new repository is involved.
  temporaryLocation: "",
  myPosition: [],
  kinksInvolved: [],
  myRole: "",
  whereICame: [],
  whereHeCame: [],
  myDoxyPepStatus: "",
  myPrepCoverage: "",
  chemsAlcoholUsed: [],
  wouldMeetAgain: "",
  protectionUsed: [],
  // FLAGGED OBSOLETE 18 Aug 2026 (the user): too ambiguous in practice — could
  // mean "should I meet this person again" (already covered by
  // wouldMeetAgain above) or "this entry is incomplete, come back to it".
  // Removed from the UI entirely (no checkbox, no read-only display) per
  // The user's direct ask. Left here rather than deleted, staged for manual
  // removal — same standing pattern as other obsolete fields flagged
  // this project (e.g. Medication Log's old Next refill date): a live
  // field is never silently dropped from the data model, only from the
  // UI, until a deliberate cleanup pass removes it for real.
  followUpNeeded: false,
  notes: "",
  enjoymentRating: null,
  symptomsNoted: [],
  // ADDED 19 Nov 2026 — owner ask. "Contraceptive failure" covers condom
  // break/slip AND medication failure (e.g. vomiting after a dose), not just
  // barrier failure; it is a fact the user noticed, never a derived state.
  protectionFailure: [],
  // Aftercare/mood: cuddling/kissing/groping already exist as myPosition
  // neutral acts; this captures the rest (cleaning, food, sleep, reassurance,
  // mood) and stops overloading enjoymentRating (a 0-100 number) with feelings.
  aftercare: [],
  // ADDED (Session feature) - grouping id for a live Session; empty when
  // the encounter is standalone. Loads/fists are facts; distinct people and
  // kinks are derived from the linked encounters.
  sessionId: "",
  sessionNote: "",
  loadsCount: 0,
  fistCount: 0,
  // Optional per-kink facts. Each entry is attributed to the encounter's
  // selected participants and remains invisible to widgets by default.
  activityDetails: [],
};

// ---------------------------------------------------------------------
// Seed data
// ---------------------------------------------------------------------

// ADDED 1 Sep 2026 — real ask: richer example data with relative
// dates rather than the hardcoded ones below, which drift stale as
// real time passes. Same daysAgo approach as logRepository.js/
// contactRepository.js's own seed data.
function daysAgo(n, hour = 19, minute = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

let seedEncounters = [
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9001",
    title: "Alex — coffee then back to his",
    date: "2026-07-20T19:30:00.000Z",
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9001"],
    myRole: "Switch",
    enjoymentRating: 85,
    wouldMeetAgain: "Yes",
    notes: "Second time meeting up.",
    createdAt: "2026-07-20T21:00:00.000Z",
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9002",
    title: "Sauna trip",
    date: "2026-08-02T15:00:00.000Z",
    isDateTime: true,
    encounterType: "Sauna",
    attendeeIds: ["seed_contact_9002", "seed_contact_9003"],
    myRole: "Dom, Switch",
    enjoymentRating: 70,
    followUpNeeded: false,
    createdAt: "2026-08-02T18:00:00.000Z",
    isArchived: false,
  },
  // ADDED 1 Sep 2026 — real ask: the exposure Encounter behind the
  // example Timeline episode (see episodeRepository.js) — this is the
  // one EpisodeRepository's seed startEncounterId points at. DoxyPEP
  // taken and PrEP adequately covered, but neither is 100% protective
  // against Gonorrhoea specifically — the real, clinically-accurate
  // reason the episode below still happens despite both.
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9003",
    title: "F. Mercury — his place",
    date: daysAgo(14, 22, 30),
    isDateTime: true,
    encounterType: "Hookup",
    attendeeIds: ["seed_contact_9005"],
    myPosition: ["Oral - giving", "Anal - receiving"],
    myRole: "sub",
    myDoxyPepStatus: "Indicated - taken",
    myPrepCoverage: "Adequate - daily (≥4/week)",
    protectionUsed: [],
    enjoymentRating: 90,
    wouldMeetAgain: "Yes",
    createdAt: daysAgo(14, 23, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9004",
    title: "Sylvie — drinks then hers",
    date: daysAgo(6, 21, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9006"],
    myRole: "Switch",
    myDoxyPepStatus: "Not indicated",
    myPrepCoverage: "Adequate - daily (≥4/week)",
    protectionUsed: ["protection_001"], // FIXED — real bug found by the new orphan-reference checker (orphanReferenceCheck.js): this seed data stored Protection Registry's own display NAME ("Condom") instead of its real generated id. ProtectionRegistry's seedNames ["Condom", "PrEP", "PEP", "None"] deterministically produce protection_001/002/003/004 (see simpleRegistry.js's own generateId()) — "Condom" is always protection_001 on a fresh install.
    enjoymentRating: 80,
    wouldMeetAgain: "Yes",
    createdAt: daysAgo(6, 22, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9005",
    title: "Grace — first date",
    date: daysAgo(2, 19, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9007"],
    enjoymentRating: 75,
    wouldMeetAgain: "Yes",
    notes: "Good first date, meeting again next week.",
    createdAt: daysAgo(2, 21, 0),
    isArchived: false,
  },
  // ADDED — real example thread: a monogamous relationship with Morgan
  // across the same 4-month window as everything else, spanning
  // before/during/after the pregnancy story (pregnancyRepository.js,
  // clinicVisitsRepository.js, contraceptionRepository.js).
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9006",
    title: "Morgan — first date",
    date: daysAgo(111, 19, 30),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9008"],
    myRole: "Switch",
    protectionUsed: ["protection_001"], // FIXED — real bug found by the new orphan-reference checker (orphanReferenceCheck.js): this seed data stored Protection Registry's own display NAME ("Condom") instead of its real generated id. ProtectionRegistry's seedNames ["Condom", "PrEP", "PEP", "None"] deterministically produce protection_001/002/003/004 (see simpleRegistry.js's own generateId()) — "Condom" is always protection_001 on a fresh install.
    enjoymentRating: 88,
    wouldMeetAgain: "Yes",
    notes: "Really clicked — seeing her again.",
    createdAt: daysAgo(111, 22, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9007",
    title: "Morgan — hers, exclusive now",
    date: daysAgo(96, 20, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9008"],
    myRole: "Switch",
    protectionUsed: [],
    enjoymentRating: 92,
    wouldMeetAgain: "Yes",
    notes: "Decided to be exclusive — stopping the pill, not using condoms going forward.",
    createdAt: daysAgo(96, 22, 30),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9008",
    title: "Morgan — weekend away",
    date: daysAgo(82, 18, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9008"],
    myRole: "Switch",
    protectionUsed: [],
    enjoymentRating: 95,
    wouldMeetAgain: "Yes",
    createdAt: daysAgo(82, 23, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9009",
    title: "Morgan — hers",
    date: daysAgo(33, 20, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9008"],
    myRole: "Switch",
    protectionUsed: [],
    enjoymentRating: 80,
    wouldMeetAgain: "Yes",
    notes: "First time together again since the miscarriage — took it slow.",
    createdAt: daysAgo(33, 22, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9010",
    title: "Morgan — mine",
    date: daysAgo(11, 20, 30),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9008"],
    myRole: "Switch",
    protectionUsed: [],
    enjoymentRating: 90,
    wouldMeetAgain: "Yes",
    createdAt: daysAgo(11, 22, 0),
    isArchived: false,
  },
  // ADDED — real ask: "variety of hookups" across the 4-month window,
  // not just the most recent fortnight the existing seed data already
  // covered.
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9011",
    title: "Jordan — his place",
    date: daysAgo(70, 21, 0),
    isDateTime: true,
    encounterType: "Hookup",
    attendeeIds: ["seed_contact_9002"],
    myPosition: ["Anal - giving"],
    myRole: "Dom",
    myDoxyPepStatus: "Not indicated",
    myPrepCoverage: "Adequate - daily (≥4/week)",
    protectionUsed: ["protection_001"], // FIXED — real bug found by the new orphan-reference checker (orphanReferenceCheck.js): this seed data stored Protection Registry's own display NAME ("Condom") instead of its real generated id. ProtectionRegistry's seedNames ["Condom", "PrEP", "PEP", "None"] deterministically produce protection_001/002/003/004 (see simpleRegistry.js's own generateId()) — "Condom" is always protection_001 on a fresh install.
    enjoymentRating: 85,
    wouldMeetAgain: "Yes",
    createdAt: daysAgo(70, 23, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9012",
    title: "Sauna trip",
    date: daysAgo(45, 16, 0),
    isDateTime: true,
    encounterType: "Sauna",
    attendeeIds: ["seed_contact_9003"],
    myRole: "Switch",
    myDoxyPepStatus: "Not indicated",
    myPrepCoverage: "Adequate - daily (≥4/week)",
    protectionUsed: ["protection_001"], // FIXED — real bug found by the new orphan-reference checker (orphanReferenceCheck.js): this seed data stored Protection Registry's own display NAME ("Condom") instead of its real generated id. ProtectionRegistry's seedNames ["Condom", "PrEP", "PEP", "None"] deterministically produce protection_001/002/003/004 (see simpleRegistry.js's own generateId()) — "Condom" is always protection_001 on a fresh install.
    enjoymentRating: 72,
    createdAt: daysAgo(45, 18, 0),
    isArchived: false,
  },
  // ADDED 9 Sep 2026 — real ask: richer demo data linking to the 8 new
  // contacts added the same pass (contactRepository.js), and exercising
  // encounter fields the original 12 never really varied: kinksInvolved
  // (empty on every one of the first 12 — real kink registry ids,
  // confirmed live the same way contactRepository.js's own kink ids
  // were), the "Group"/"Event" encounter types, protection_002/004
  // (PrEP-only / None, not just Condom), and the negative end of
  // wouldMeetAgain/enjoymentRating (every existing encounter reads
  // "Yes" — real variety needs a "No" and a low rating too, or every
  // screen that branches on either value goes untested).
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9013",
    title: "Priya — birthday drinks then mine",
    date: daysAgo(5, 22, 0),
    isDateTime: true,
    encounterType: "Hookup",
    attendeeIds: ["seed_contact_9009"],
    kinksInvolved: ["kink_037", "kink_058"],
    myRole: "Dom",
    protectionUsed: ["protection_001"],
    enjoymentRating: 88,
    wouldMeetAgain: "Yes",
    createdAt: daysAgo(5, 23, 30),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9014",
    title: "Devon — app hookup, his place",
    date: daysAgo(65, 20, 0),
    isDateTime: true,
    encounterType: "Hookup",
    attendeeIds: ["seed_contact_9011"],
    myDoxyPepStatus: "Indicated - taken",
    myPrepCoverage: "Adequate - daily (≥4/week)",
    protectionUsed: [],
    enjoymentRating: 78,
    wouldMeetAgain: "Maybe",
    createdAt: daysAgo(65, 22, 0),
    isArchived: false,
  },
  // Deliberately a real negative result — every existing encounter
  // reads wouldMeetAgain "Yes"/unset; a screen assuming it's always
  // positive would never get caught without this.
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9015",
    title: "Kai — his flat",
    date: daysAgo(195, 21, 0),
    isDateTime: true,
    encounterType: "Hookup",
    attendeeIds: ["seed_contact_9012"],
    kinksInvolved: ["kink_016"],
    myRole: "sub",
    myPosition: ["Anal - receiving"],
    protectionUsed: ["protection_004"],
    enjoymentRating: 60,
    wouldMeetAgain: "No",
    notes: "Not really my thing, won't repeat.",
    createdAt: daysAgo(195, 23, 0),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9016",
    title: "Ash — mine, regular thing",
    date: daysAgo(10, 20, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9013"],
    myRole: "Switch",
    protectionUsed: ["protection_002"],
    enjoymentRating: 93,
    wouldMeetAgain: "Absolutely",
    createdAt: daysAgo(10, 22, 30),
    isArchived: false,
  },
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9017",
    title: "Nat — coffee date",
    date: daysAgo(40, 15, 0),
    isDateTime: true,
    encounterType: "Date/Chill",
    attendeeIds: ["seed_contact_9016"],
    enjoymentRating: 65,
    wouldMeetAgain: "Maybe",
    createdAt: daysAgo(40, 17, 0),
    isArchived: false,
  },
  // A real multi-attendee entry (every existing one has exactly 1 or 2
  // attendeeIds already covered above) — exercises the "Group" type and
  // a 3rd real attendee-name-resolution path for Anonymise-mode masking.
  {
    ...DEFAULT_ENCOUNTER,
  isDemo: true,
    id: "seed_encounter_9018",
    title: "Birthday party afters",
    date: daysAgo(20, 23, 0),
    isDateTime: true,
    encounterType: "Group",
    attendeeIds: ["seed_contact_9009", "seed_contact_9013", "seed_contact_9016"],
    kinksInvolved: ["kink_029"],
    enjoymentRating: 82,
    wouldMeetAgain: "Yes",
    notes: "Ended up back at Ash's after the party.",
    createdAt: daysAgo(20, 23, 45),
    isArchived: false,
  },
];

// CHANGED — Phase 2 encryption groundwork: ensureLoaded()/memoized-
// loadPromise pattern, same as every other module-load-cached
// repository converted this session (see CLAUDE.md).
let encounters = null;
let nextEncounterNumber = null;
let loadPromise = null;
// ADDED 27 Sep 2026 - the ids of this repository's own sample data, derived
// from the seed array above rather than hardcoded, so it cannot drift when
// the sample data is edited.
//
// Why this exists: on a fresh install the seed is returned as the fallback
// for an absent storage key, so a brand-new user's first view is a stranger's
// medical history - including a positive STI result - with nothing in the UI
// saying so. `clearSampleData()` needs to remove exactly these and nothing
// else, because by the time a user has added a record of their own, the seed
// and the real data live in the same array and are indistinguishable except by
// id. "Delete everything" would take their data with it.
export const SEED_ENCOUNTER_IDS = new Set(seedEncounters.map((r) => r.id));

async function ensureLoaded() {
  if (encounters === null) {
    if (!loadPromise) loadPromise = storage.load(STORAGE_KEY, seedEncounters);
    encounters = await loadPromise;
    nextEncounterNumber = computeNextEncounterNumber(encounters);
  }
  return encounters;
}

async function persist() {
  await storage.save(STORAGE_KEY, encounters);
}

// Same ID-safety approach as ContactRepository: derived from the actual
// IDs present, not array length.
function computeNextEncounterNumber(existingEncounters) {
  const numbers = existingEncounters.map((e) => {
    const match = /^encounter_(\d+)$/.exec(e.id);
    return match ? parseInt(match[1], 10) : 0;
  });
  return (numbers.length ? Math.max(...numbers) : 0) + 1;
}

function generateEncounterId() {
  const id = `encounter_${String(nextEncounterNumber).padStart(3, "0")}`;
  nextEncounterNumber += 1;
  return id;
}

// ---------------------------------------------------------------------
// The repository itself.
// ---------------------------------------------------------------------

// ADDED 18 Aug 2026 — same shape change and migration as Contacts'
// statedKinks, applied to kinksInvolved: was a flat array of Kink
// Registry IDs, is now an array of {kinkId, role} selections. The user's
// ask covers this exact per-session case: "fisting happened" is enough
// on its own, with an OPTIONAL role if he wants to note "I was fisting
// top" for that specific session — role stays null otherwise, same
// selection shape as Contacts either way. See contactRepository.js's
// normalizeKinkSelections() for the full reasoning; duplicated here
// rather than imported since it's a small pure function and Encounters
// deliberately doesn't depend on Contacts' internals for anything else.
// ADDED 20 Aug 2026 — same fix as contactRepository.js: the 19 Aug
// "Bottom"→"bottom"/"Sub"→"sub" house-style rename (KINK_ROLE_OPTIONS/
// MY_ROLE_OPTIONS above) only changed the option lists going forward,
// not values already saved under the old casing. Duplicated here for
// the same reason normalizeKinkSelections is duplicated rather than
// imported.
const LEGACY_ROLE_CASING = { Bottom: "bottom", Sub: "sub" };
function normalizeRoleCasing(role) {
  return role == null ? role : (LEGACY_ROLE_CASING[role] ?? role);
}

function normalizeKinkSelections(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((entry) => {
    if (typeof entry === "string") return { kinkId: entry, role: null };
    if (entry && typeof entry === "object" && entry.kinkId) {
      return { kinkId: entry.kinkId, role: normalizeRoleCasing(entry.role ?? null) };
    }
    return null;
  }).filter(Boolean);
}

function normalizeActivityDetails(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(Boolean).map((detail, index) => ({
    id: detail.id || `activity_detail_${detail.kinkId || index}_${index}`,
    kinkId: detail.kinkId || "",
    participantIds: Array.isArray(detail.participantIds) ? detail.participantIds : [],
    count: detail.count == null ? 0 : detail.count,
    durationMinutes: detail.durationMinutes == null ? null : detail.durationMinutes,
    fingers: detail.fingers == null ? null : detail.fingers,
    hands: detail.hands == null ? null : detail.hands,
    depth: detail.depth == null ? null : detail.depth,
    width: detail.width == null ? null : detail.width,
    topHands: detail.topHands == null ? null : detail.topHands,
    topDepth: detail.topDepth == null ? null : detail.topDepth,
    bottomFingers: detail.bottomFingers == null ? null : detail.bottomFingers,
    bottomDepth: detail.bottomDepth == null ? null : detail.bottomDepth,
    bottomWidth: detail.bottomWidth == null ? null : detail.bottomWidth,
    unit: detail.unit || "cm",
    notes: detail.notes || "",
  }));
}

export const EncounterRepository = {
  // CHANGED 18 Aug 2026 — same defensive-merge fix applied across every
  // repository this session: an encounter saved before some future
  // field existed now reads back with that field defaulted from
  // DEFAULT_ENCOUNTER, not missing entirely. Also runs kinksInvolved
  // through normalizeKinkSelections() so old flat-ID-array encounters
  // and new role-aware encounters both read back in the current shape.
  async getAll() {
    await ensureLoaded();
    return structuredClone(
      encounters.map((e) => {
        const merged = { ...DEFAULT_ENCOUNTER, ...e };
        return { ...merged, kinksInvolved: normalizeKinkSelections(merged.kinksInvolved), activityDetails: normalizeActivityDetails(merged.activityDetails), myRole: normalizeRoleCasing(merged.myRole) };
      })
    );
  },

  async getById(id) {
    await ensureLoaded();
    const found = encounters.find((e) => e.id === id);
    if (!found) return null;
    const merged = { ...DEFAULT_ENCOUNTER, ...found };
    return structuredClone({ ...merged, kinksInvolved: normalizeKinkSelections(merged.kinksInvolved), activityDetails: normalizeActivityDetails(merged.activityDetails), myRole: normalizeRoleCasing(merged.myRole) });
  },

  // Every encounter that lists this contact as an attendee — the read
  // side of the Attendees relation. Used by encounterCalculations.js
  // and by the Contact Profile Timeline.
  async getByAttendee(contactId) {
    await ensureLoaded();
    return structuredClone(
      encounters
        .filter((e) => e.attendeeIds.includes(contactId))
        .map((e) => {
          const merged = { ...DEFAULT_ENCOUNTER, ...e };
          return { ...merged, kinksInvolved: normalizeKinkSelections(merged.kinksInvolved), activityDetails: normalizeActivityDetails(merged.activityDetails), myRole: normalizeRoleCasing(merged.myRole) };
        })
    );
  },

  async create(data) {
    await ensureLoaded();
    const newEncounter = {
      ...DEFAULT_ENCOUNTER,
      ...data,
      isDemo: false,
      id: generateEncounterId(),
      createdAt: new Date().toISOString(),
      isArchived: false,
    };
    encounters = [...encounters, newEncounter];
    await persist();
    return newEncounter;
  },

  async update(id, changes) {
    await ensureLoaded();
    let updatedEncounter = null;
    encounters = encounters.map((e) => {
      if (e.id !== id) return e;
      // ADDED 26 Aug 2026 — real ask: last-updated indicator, rolled
      // out consistently across every module.
      updatedEncounter = { ...e, ...changes, updatedAt: new Date().toISOString(), isSeed: false, isDemo: e.isDemo };
      return updatedEncounter;
    });
    await persist();
    return updatedEncounter;
  },

  async archive(id) {
    return this.update(id, { isArchived: true });
  },

  // ADDED — real ask: "no delete option" — same reasoning as every
  // other module's own delete() this session: archive stays correct
  // for anything real that's just outdated, this is specifically for
  // a genuinely wrong entry.
  async delete(id) {
    await ensureLoaded();
    encounters = encounters.filter((e) => e.id !== id);
    await persist();
    // ADDED — real gap found via the new orphan-reference checker
    // (orphanReferenceCheck.js): Symptom Log/Episode both reference an
    // Encounter by id — only clears the link, same role as
    // measurementRepository.js's own unlink methods.
    SymptomLogRepository.unlinkEncounter(id);
    EpisodeRepository.unlinkEncounter(id);
  },

  // ADDED — real gap found via the new orphan-reference checker
  // (orphanReferenceCheck.js): attendeeIds needs cleaning up when a
  // CONTACT is hard-deleted elsewhere — called by contactRepository.js's
  // own delete(). Only clears the link, same role as
  // measurementRepository.js's own unlink methods — the Encounter
  // itself stays, it just stops naming a Contact that no longer exists.
  async unlinkContact(contactId) {
    await ensureLoaded();
    encounters = encounters.map((e) => ({ ...e, attendeeIds: (e.attendeeIds || []).filter((id) => id !== contactId) }));
    await persist();
  },

  async unlinkSession(sessionId) {
    await ensureLoaded();
    encounters = encounters.map((e) => (e.sessionId === sessionId ? { ...e, sessionId: "" } : e));
    await persist();
  },

  async unarchive(id) {
    return this.update(id, { isArchived: false });
  },

  // ADDED 26 Aug 2026 — real ask: long-press multi-select rolled out
  // to every module, same pattern as Contacts' own bulk methods.
  async bulkArchive(ids) {
    for (const id of ids) await this.archive(id);
  },

  // ADDED 26 Aug 2026 — real ask: undo for delete, not just archive.
  // Reinserts the exact record (same id, same timestamps), unlike
  // create() which always generates a fresh id.
  async restore(record) {
    await ensureLoaded();
    if (encounters.some((e) => e.id === record.id)) return;
    encounters = [...encounters, record];
    await persist();
  },

  // Wholesale replace — used only by backup restore, same contract as
  // ContactRepository.replaceAll.
  async replaceAll(newEncounters) {
    encounters = newEncounters;
    nextEncounterNumber = computeNextEncounterNumber(encounters);
    await persist();
  },
};
