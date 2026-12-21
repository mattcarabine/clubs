import { describe, expect, it } from "vitest";

import type { FormIndicator } from "./recent-change";
import {
  formWatch,
  type OverallRow,
  type SquadAppearance,
  squadTables,
} from "./squad";

function indicator(recent: number, usual: number): FormIndicator {
  return {
    status: recent > usual ? "hot" : "cold",
    recent,
    usual,
    text: `Last 5: ${recent} avg vs ${usual} usual`,
  };
}

/** An overall row with only what Form watch reads. */
function row(
  playerId: string,
  formIndicator: FormIndicator | null,
  former = false,
): OverallRow {
  return {
    playerId,
    name: `Player ${playerId}`,
    former,
    formIndicator,
  } as OverallRow;
}

describe("formWatch", () => {
  it("lists only current Squad Members in Hot or Cold form, biggest gap first", () => {
    const watch = formWatch([
      row("1", indicator(7.6, 7)),
      row("2", null),
      row("3", indicator(6, 7.5)),
      row("4", indicator(9, 6), true),
    ]);
    expect(watch.map((r) => r.playerId)).toEqual(["3", "1"]);
    expect(watch[0]).toEqual({
      playerId: "3",
      name: "Player 3",
      formIndicator: indicator(6, 7.5),
    });
  });

  it("is empty when nobody qualifies", () => {
    expect(formWatch([row("1", null)])).toEqual([]);
  });
});

describe("squadTables", () => {
  let sequence = 0;
  const did = (
    playerId: string,
    job: SquadAppearance["job"],
    overrides: Partial<SquadAppearance> = {},
  ): SquadAppearance => {
    sequence += 1;
    return {
      playerId,
      name: `Player ${playerId}`,
      matchId: `m${sequence}`,
      matchType: "League",
      playedAt: new Date(Date.UTC(2026, 9, 1, 20, sequence)),
      opponentClubId: "2",
      opponentName: "Opponent FC",
      goalsFor: 2,
      goalsAgainst: 1,
      outcome: "W",
      dnf: false,
      teammateDroppedOut: false,
      positionGroup: null,
      job,
      goals: 0,
      assists: 0,
      shots: 0,
      passesMade: 0,
      passAttempts: 0,
      tacklesMade: 0,
      tackleAttempts: 0,
      rating: 7,
      manOfTheMatch: false,
      redCards: 0,
      saves: 0,
      goalsConceded: 0,
      cleanSheet: false,
      secondsPlayed: 5400,
      ...overrides,
    };
  };

  it("adds each Squad Member up once, and lists them in every Job they did", () => {
    const { overall, jobs } = squadTables([
      did("1", "defensive-midfield", { goals: 1 }),
      did("1", "forward", { goals: 2 }),
      did("1", "forward", { goals: 3 }),
      did("2", "forward", { assists: 1 }),
      // No Job we can tell: in the overall line, in no Job's table.
      did("2", null, { assists: 2 }),
    ]);
    expect(
      overall.map((r) => [r.playerId, r.appearances, r.goals, r.assists]),
    ).toEqual([
      ["1", 3, 6, 0],
      ["2", 2, 0, 3],
    ]);
    expect(overall[0].jobs).toEqual([
      { job: "forward", appearances: 2 },
      { job: "defensive-midfield", appearances: 1 },
    ]);
    expect(
      jobs.map(({ job, rows }) => [
        job,
        rows.map((r) => [r.playerId, r.appearances, r.goals]),
      ]),
    ).toEqual([
      [
        "forward",
        [
          ["1", 2, 5],
          ["2", 1, 0],
        ],
      ],
      ["defensive-midfield", [["1", 1, 1]]],
    ]);
  });
});
