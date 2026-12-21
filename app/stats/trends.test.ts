import { describe, expect, it } from "vitest";

import type { Outcome } from "~/lib/domain";

import {
  type LineupAppearance,
  lineupRecords,
  skillRatingHistory,
} from "./trends";

describe("lineupRecords", () => {
  const lineup = (
    matchId: string,
    playerIds: string[],
    outcome: Outcome,
    goalsFor: number,
    goalsAgainst: number,
    teammateDroppedOut = false,
  ): LineupAppearance[] =>
    playerIds.map((playerId) => ({
      outcome,
      goalsFor,
      goalsAgainst,
      dnf: false,
      matchId,
      playerId,
      name: `Player ${playerId}`,
      teammateDroppedOut,
    }));

  const four = ["4", "1", "3", "2"];

  it("records each exact set of Squad Members with at least 3 Matches", () => {
    const records = lineupRecords([
      ...lineup("m1", four, "W", 3, 0),
      ...lineup("m2", [...four].reverse(), "D", 1, 1),
      ...lineup("m3", four, "L", 0, 2),
      ...lineup("m4", ["1", "2", "3"], "W", 5, 0),
      ...lineup("m5", ["1", "2", "3"], "W", 5, 0),
    ]);
    expect(records).toEqual([
      {
        key: "1+2+3+4",
        names: ["Player 1", "Player 2", "Player 3", "Player 4"],
        played: 3,
        wins: 1,
        draws: 1,
        losses: 1,
        goalDifference: 1,
        winPercentage: expect.closeTo(33.33, 2),
      },
    ]);
  });

  it("leaves out a Match a teammate dropped out of (CLUBS-103)", () => {
    const records = lineupRecords(
      [
        ...lineup("m1", ["1", "2"], "W", 1, 0),
        // "3" dropped out of this one, so "1" and "2" were not the line-up.
        ...lineup("m2", ["1", "2"], "L", 0, 1, true),
      ],
      1,
    );
    expect(records).toMatchObject([{ key: "1+2", played: 1, wins: 1 }]);
  });

  it("takes a lower minimum", () => {
    const records = lineupRecords(lineup("m1", ["1"], "W", 1, 0), 1);
    expect(records.map((r) => r.key)).toEqual(["1"]);
  });
});

describe("skillRatingHistory", () => {
  it("keeps each change of a numeric skill rating", () => {
    const at = (iso: string) => new Date(iso);
    expect(
      skillRatingHistory([
        { takenAt: at("2026-10-01T00:00:00Z"), stats: { skillRating: 1600 } },
        { takenAt: at("2026-10-02T00:00:00Z"), stats: {} },
        { takenAt: at("2026-10-02T12:00:00Z"), stats: { skillRating: 1600 } },
        { takenAt: at("2026-10-03T00:00:00Z"), stats: { skillRating: 1632 } },
      ]),
    ).toEqual([
      { takenAt: at("2026-10-01T00:00:00Z"), skillRating: 1600 },
      { takenAt: at("2026-10-03T00:00:00Z"), skillRating: 1632 },
    ]);
  });
});
