import { describe, expect, it } from "vitest";

import { onlyTabChanged, profileTab, withTab } from "./tabs";

const url = (search: string, path = "/players/1") =>
  new URL(`https://example.com${path}${search}`);

describe("profileTab", () => {
  it("reads the tab, and opens on the overview for anything else", () => {
    expect(profileTab(new URLSearchParams("tab=passing"))).toBe("passing");
    expect(profileTab(new URLSearchParams())).toBe("overview");
    expect(profileTab(new URLSearchParams("tab=nope"))).toBe("overview");
  });
});

describe("withTab", () => {
  it("keeps the job and the filters, and leaves the overview's address clean", () => {
    const params = new URLSearchParams("job=forward&range=7d");
    expect(withTab(params, "matches").toString()).toBe(
      "job=forward&range=7d&tab=matches",
    );
    expect(withTab(new URLSearchParams("tab=ea"), "overview").toString()).toBe(
      "",
    );
  });
});

describe("onlyTabChanged", () => {
  it("is true for a new tab alone", () => {
    expect(
      onlyTabChanged(url("?job=forward"), url("?job=forward&tab=ea")),
    ).toBe(true);
  });
  it("is false for another job, another player or the same address", () => {
    expect(onlyTabChanged(url("?tab=ea"), url("?job=forward"))).toBe(false);
    expect(onlyTabChanged(url(""), url("?tab=ea", "/players/2"))).toBe(false);
    expect(onlyTabChanged(url("?tab=ea"), url("?tab=ea"))).toBe(false);
  });
});
