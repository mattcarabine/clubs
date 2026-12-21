import { describe, expect, it } from "vitest";

import { divisionHistory } from "./division-history";

/** One leaderboard Snapshot an hour, as [gamesPlayed, currentDivision, relegations]. */
function history(...readings: [number, number | null, number][]) {
  return divisionHistory(
    readings.map(([gamesPlayed, currentDivision, relegations], i) => ({
      takenAt: new Date(Date.UTC(2026, 10, 1, i + 1)),
      stats: { gamesPlayed, currentDivision, relegations },
    })),
  ).map(({ at, division, move }) => [at.getUTCHours(), division, move]);
}

describe("divisionHistory", () => {
  it("has a step for each change of Division, starting with the first", () => {
    expect(
      history([1, 6, 0], [5, 6, 0], [9, 5, 0], [19, 4, 0], [30, 5, 1]),
    ).toEqual([
      [1, 6, null],
      [3, 5, "promotion"],
      [4, 4, "promotion"],
      [5, 5, "relegation"],
    ]);
  });

  it("calls a drop EA counts no relegation for a reset", () => {
    // What EA sent as the Playoffs began on 26 Nov 2026, then the new Season.
    expect(history([93, 3, 2], [94, 6, 2], [1, 6, 0], [5, 5, 0])).toEqual([
      [1, 3, null],
      [2, 6, "reset"],
      [4, 5, "promotion"],
    ]);
  });

  it("ignores old totals EA serves again for a moment", () => {
    expect(history([73, 4, 1], [69, 5, 1], [73, 4, 1])).toEqual([[1, 4, null]]);
    // Two different old ones in a row.
    expect(history([73, 4, 1], [69, 5, 1], [70, 5, 1], [74, 4, 1])).toEqual([
      [1, 4, null],
    ]);
  });

  it("skips Snapshots without a Division, and is empty without any", () => {
    expect(history([1, null, 0], [2, 5, 0])).toEqual([[2, 5, null]]);
    expect(history()).toEqual([]);
  });
});
