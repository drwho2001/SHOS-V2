// dueNotificationOnce.js — stop a due-now notification re-arming itself.
//
// Real finding, 30 Nov 2026: a delivered OS reminder fires
// addNotificationReceivedListener, which calls checkDueMeds(), which calls every
// sync. A sync that sees the same due state still outstanding schedules the
// same fixed-id notification three seconds out again — so the phone (and a
// paired watch) buzzed over and over while the app sat open with a due item.
// The earlier web-only origin marker fixed the same loop on the website; this
// guard fixes the NATIVE delivery path at the source instead of filtering the
// event, so no delivery can re-arm the instance it just announced.
//
// One due instance = one fingerprint (see reminderSuppression.js). A genuinely
// new instance has a different fingerprint and is free to notify. The map is
// deliberately process-local: a cold start may announce an outstanding dose
// once, which is the honest behaviour, while a resume or a 60s poll in the same
// process cannot buzz again for something already announced.

const announced = new Map();

export function shouldAnnounceDue(key, signature) {
  if (!key || !signature) return false;
  return announced.get(key) !== signature;
}

export function markDueAnnounced(key, signature) {
  if (key && signature) announced.set(key, signature);
}

export function clearDueAnnounced(key) {
  announced.delete(key);
}
