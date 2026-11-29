import { describe, it, expect } from "vitest";
import { classifyIntent, DEFAULT_ROUTE, ROUTES } from "./terminalRouting.js";

describe("shos-terminal management routing", () => {
  it("routes management language to PLAN, never to Builder", () => {
    const messages = [
      "what's next in shos app development",
      "consider tidying up the workspace",
      "audit the public beta download path",
      "consolidate the documentation backend",
      "plan the release signing decision",
      "review provider privacy policy",
    ];
    for (const message of messages) {
      expect(classifyIntent(message).role, message).toBe("plan");
    }
  });

  it("keeps explicit challenge requests with the read-only challenger", () => {
    expect(classifyIntent("challenge this plan").role).toBe("challenger");
    expect(classifyIntent("critique the provider choice").role).toBe("challenger");
    expect(classifyIntent("is the release URL still correct?").role).toBe("challenger");
  });

  it("routes explicit code implementation to Builder", () => {
    expect(classifyIntent("fix the crash in Contacts").role).toBe("builder");
    expect(classifyIntent("refactor the release code").role).toBe("builder");
    expect(classifyIntent("implement the archived-count toggle").role).toBe("builder");
  });

  it("lets explicit code verbs outrank ambiguous management nouns", () => {
    expect(classifyIntent("refactor the release code").role).toBe("builder");
    expect(classifyIntent("fix the publish workflow bug").role).toBe("builder");
  });

  it("keeps ambiguous release wording in PLAN", () => {
    expect(classifyIntent("ship the release").role).toBe("plan");
    expect(classifyIntent("tidy the release code").role).toBe("plan");
    expect(classifyIntent("review this diff").role).toBe("plan");
  });

  it("routes explicit documentation requests to Docs", () => {
    expect(classifyIntent("update the README typo").role).toBe("docs");
    expect(classifyIntent("explain the changelog format").role).toBe("docs");
  });

  it("defaults unmatched input to PLAN", () => {
    expect(classifyIntent("hello")).toEqual(DEFAULT_ROUTE);
    expect(classifyIntent("")).toEqual(DEFAULT_ROUTE);
  });

  it("has a PLAN route available for --roles", () => {
    expect(ROUTES.some((route) => route.role === "plan")).toBe(true);
  });
});
