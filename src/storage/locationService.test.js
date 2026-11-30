// locationService.test.js
//
// Guards the fix for the "maps plugin recognised street address but strips
// the house number unwantedly" finding (15 Nov 2026). summarizePlaceName()
// builds a short venue-style label from a Nominatim reverse-geocode result.
// It must keep the house number so a user's own address isn't silently
// reduced to "Road, Area" — which is exactly the defect reported.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { forwardGeocode, summarizePlaceName } from "./locationService.js";

let mockLookupEnabled = true;
vi.mock("../repositories/appPreferencesRepository.js", () => ({
  AppPreferencesRepository: {
    getPreferences: async () => ({ addressLookupEnabled: mockLookupEnabled }),
  },
}));

const read = (rel) => readFileSync(path.join(process.cwd(), rel), "utf8");
const ok = (body) => ({ ok: true, json: async () => body });

describe("summarizePlaceName", () => {
  it("keeps the house number when present", () => {
    const place = {
      address: { house_number: "42", road: "High Street", suburb: "Old Town" },
      display_name: "42 High Street, Old Town",
    };
    expect(summarizePlaceName(place)).toBe("42 High Street, Old Town");
  });

  it("falls back to road + area when no house number", () => {
    const place = {
      address: { road: "High Street", suburb: "Old Town" },
      display_name: "High Street, Old Town",
    };
    expect(summarizePlaceName(place)).toBe("High Street, Old Town");
  });

  it("uses house number alone when road is missing", () => {
    const place = {
      address: { house_number: "42", suburb: "Old Town" },
      display_name: "42, Old Town",
    };
    expect(summarizePlaceName(place)).toBe("42, Old Town");
  });

  it("prefers a named place over the street address", () => {
    const place = {
      name: "The Rose & Crown",
      address: { house_number: "42", road: "High Street", suburb: "Old Town" },
      display_name: "The Rose & Crown, 42 High Street, Old Town",
    };
    expect(summarizePlaceName(place)).toBe("The Rose & Crown");
  });

  it("falls back to display_name when nothing else is available", () => {
    const place = { address: {}, display_name: "Somewhere, UK" };
    expect(summarizePlaceName(place)).toBe("Somewhere, UK");
  });
});

describe("UK-first address lookup", () => {
  beforeEach(() => {
    mockLookupEnabled = true;
    vi.stubGlobal("fetch", vi.fn(async () => ok([])));
  });

  it("uses a UK-bounded structured search for a house number plus postcode", async () => {
    const hit = { display_name: "12 High Street, Hull", address: { city: "Hull" } };
    vi.stubGlobal("fetch", vi.fn(async (url) => ok(String(url).includes("countrycodes=gb") ? [hit] : [])));
    const results = await forwardGeocode("12 High Street HU2 8AU");
    const first = new URL(vi.mocked(fetch).mock.calls[0][0]);
    expect(first.searchParams.get("countrycodes")).toBe("gb");
    expect(first.searchParams.get("bounded")).toBe("1");
    expect(first.searchParams.get("postalcode")).toBe("HU2 8AU");
    expect(first.searchParams.get("street")).toBe("12 High Street");
    expect(first.searchParams.has("q")).toBe(false);
    expect(results).toEqual([hit]);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("falls back to postcodes.io for a postcode Nominatim misses, normalised to the caller shape", async () => {
    const postcodeResult = {
      postcode: "HU2 8AU", latitude: 53.74, longitude: -0.34,
      admin_district: "Kingston upon Hull", country: "England",
    };
    vi.stubGlobal("fetch", vi.fn(async (url) => String(url).includes("postcodes.io")
      ? ok({ result: postcodeResult })
      : ok([])));
    const results = await forwardGeocode("HU2 8AU");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      display_name: "HU2 8AU, Kingston upon Hull, United Kingdom",
      address: { postcode: "HU2 8AU", city: "Kingston upon Hull" },
      lat: "53.74",
      lon: "-0.34",
    });
  });

  it("keeps the global unbounded fallback for a plain query with no UK match", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok([])));
    await forwardGeocode("Sheffield");
    const calls = vi.mocked(fetch).mock.calls.map((c) => new URL(c[0]));
    expect(calls).toHaveLength(2);
    expect(calls[0].searchParams.get("bounded")).toBe("1");
    expect(calls[0].searchParams.get("countrycodes")).toBe("gb");
    expect(calls[1].searchParams.get("q")).toBe("Sheffield");
    expect(calls[1].searchParams.has("bounded")).toBe(false);
  });

  it("makes no outbound call when address lookup is turned off", async () => {
    mockLookupEnabled = false;
    vi.stubGlobal("fetch", vi.fn());
    expect(await forwardGeocode("HU2 8AU")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("names both services in every disclosure home", () => {
    for (const rel of ["src/i18n/en.json", "src/i18n/en-US.json"]) {
      const copy = JSON.parse(read(rel)).dataNetwork.addressLookupDesc;
      expect(copy, rel).toMatch(/Nominatim/);
      expect(copy, rel).toMatch(/postcodes\.io/);
    }
    expect(read("src/modules/settings/DataNetworkScreen.jsx")).toMatch(/postcodes\.io/);
  });
});
