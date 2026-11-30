import { describe, it, expect, beforeEach } from "vitest";
import { shouldAnnounceDue, markDueAnnounced, clearDueAnnounced } from "./dueNotificationOnce";

describe("due-now notifications announce once per instance", () => {
  beforeEach(() => {
    clearDueAnnounced("meds");
    clearDueAnnounced("refill");
  });

  it("announces a new signature and not the same one again", () => {
    expect(shouldAnnounceDue("meds", "m1@dose1")).toBe(true);
    markDueAnnounced("meds", "m1@dose1");
    expect(shouldAnnounceDue("meds", "m1@dose1")).toBe(false);
    expect(shouldAnnounceDue("meds", "m1@dose2")).toBe(true);
  });

  it("keys are independent and clearing re-arms the same signature", () => {
    markDueAnnounced("meds", "same");
    expect(shouldAnnounceDue("meds", "same")).toBe(false);
    expect(shouldAnnounceDue("refill", "same")).toBe(true);
    clearDueAnnounced("meds");
    expect(shouldAnnounceDue("meds", "same")).toBe(true);
  });

  it("rejects an empty key or signature rather than latching a permanent silence", () => {
    expect(shouldAnnounceDue("", "sig")).toBe(false);
    expect(shouldAnnounceDue("meds", "")).toBe(false);
    markDueAnnounced("meds", "");
    expect(shouldAnnounceDue("meds", "sig")).toBe(true);
  });
});
