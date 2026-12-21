import { describe, expect, it } from "vitest";

import type { Job } from "~/lib/domain";

import {
  comparableJobs,
  compareSides,
  isSmallSample,
  resolveComparisonPlayers,
  sharedMatchIds,
} from "./comparison";
import { ALL_JOBS } from "./filter";
import { matchRatings } from "./rating-context";
import type { SquadAppearance } from "./squad";

function appearance(
  matchId: string,
  overrides: Partial<SquadAppearance> = {},
): SquadAppearance {
  return {
    playerId: "1",
    name: "Kabeeble",
    matchId,
    matchType: "League",
    playedAt: new Date(Date.UTC(2026, 9, 1, 20, Number(matchId.slice(1)))),
    opponentClubId: "2",
    opponentName: "Opponent FC",
    goalsFor: 2,
    goalsAgainst: 1,
    outcome: "W",
    dnf: false,
    teammateDroppedOut: false,
    positionGroup: "Midfielder",
    job: "defensive-midfield",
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
}

/** A in m1..m5 (3 in defensive midfield, then 2 up front, losing m5); B in m3..m6, all up front. */
const A = [
  appearance("m1"),
  appearance("m2"),
  appearance("m3"),
  appearance("m4", { job: "forward", goals: 2 }),
  appearance("m5", {
    job: "forward",
    outcome: "L",
    goalsFor: 0,
    goalsAgainst: 1,
  }),
];
const B = ["m3", "m4", "m5", "m6"].map((id) =>
  appearance(id, { playerId: "2", job: "forward" }),
);

function inputs() {
  return [
    { playerId: "1", appearances: A },
    { playerId: "2", appearances: B },
  ];
}

describe("sharedMatchIds", () => {
  it("is the Matches both made an Appearance in", () => {
    expect([...sharedMatchIds(A, B)]).toEqual(["m3", "m4", "m5"]);
    expect(sharedMatchIds(A, [])).toEqual(new Set());
  });
});

/** Every rating in A's and B's Matches. */
const RATINGS = matchRatings([...A, ...B]);

describe("comparableJobs", () => {
  it("leads with the Job the thinner side did most", () => {
    const did = (job: Job, times: number) =>
      Array.from({ length: times }, (_, i) => appearance(`m${i}`, { job }));
    expect(
      comparableJobs([
        {
          playerId: "1",
          appearances: [...did("forward", 9), ...did("defensive-midfield", 4)],
        },
        {
          playerId: "2",
          appearances: [
            ...did("forward", 1),
            ...did("defensive-midfield", 8),
            ...did("defence", 5),
          ],
        },
      ]),
    ).toEqual(["defensive-midfield", "forward"]);
  });
});

describe("compareSides", () => {
  it("counts every Match each played under All matches", () => {
    const {
      sides: [a, b],
      shared,
    } = compareSides(inputs(), "all", RATINGS, ALL_JOBS);
    expect(a.totals.appearances).toBe(5);
    expect(a.record).toMatchObject({ played: 5, wins: 4, losses: 1 });
    expect(a.form).toHaveLength(5);
    expect(b.totals.appearances).toBe(4);
    expect(shared).toBeNull();
  });

  it("narrows both sides to the Shared Matches under Played together", () => {
    const {
      sides: [a, b],
      shared,
    } = compareSides(inputs(), "together", RATINGS, ALL_JOBS);
    expect(a.totals.appearances).toBe(3);
    expect(b.totals.appearances).toBe(3);
    expect(a.form.map((p) => p.matchId)).toEqual(["m3", "m4", "m5"]);
    expect(shared).toMatchObject({
      played: 3,
      wins: 2,
      losses: 1,
      goalDifference: 1,
    });
  });

  it("counts the Job both have done", () => {
    const {
      sides: [a, b],
      jobs,
      job,
    } = compareSides(inputs(), "all", RATINGS);
    // B has only been up front, so A's defensive midfield is not on offer.
    expect(jobs).toEqual(["forward"]);
    expect(job).toBe("forward");
    expect(a.totals.appearances).toBe(2);
    expect(b.totals.appearances).toBe(4);
  });

  it("counts each side's own Matches in the Job among the Shared Matches", () => {
    const {
      sides: [a, b],
      shared,
    } = compareSides(inputs(), "together", RATINGS, "forward");
    expect(a.form.map((p) => p.matchId)).toEqual(["m4", "m5"]);
    expect(b.totals.appearances).toBe(3);
    // A Shared Match counts whatever either did in it.
    expect(shared?.played).toBe(3);
  });

  it("falls back to every Job when they never did the same one", () => {
    const { sides, jobs, job } = compareSides(
      [
        { playerId: "1", appearances: A.slice(0, 3) },
        { playerId: "2", appearances: B },
      ],
      "all",
      RATINGS,
    );
    expect(jobs).toEqual([]);
    expect(job).toBeNull();
    expect(sides.map((s) => s.totals.appearances)).toEqual([3, 4]);
  });

  it("has no Shared Matches with only one side", () => {
    const {
      sides: [a],
      shared,
    } = compareSides(inputs().slice(0, 1), "together", RATINGS, ALL_JOBS);
    expect(a.totals.appearances).toBe(5);
    expect(shared).toBeNull();
  });

  it("rates each side against their teammates and links the two (CLUBS-66)", () => {
    const { sides, link } = compareSides(inputs(), "all", RATINGS, ALL_JOBS);
    // Everyone rates 7, so A and B sit level with the team in m3..m5.
    expect(sides.map((s) => s.aboveTeam)).toEqual([
      { matches: 3, gap: 0 },
      { matches: 3, gap: 0 },
    ]);
    expect(link?.straight.matches).toBe(3);
    expect(
      compareSides(inputs().slice(0, 1), "all", RATINGS, ALL_JOBS).link,
    ).toBeNull();
  });
});

describe("resolveComparisonPlayers", () => {
  const members = [
    { playerId: "1", name: "Kabeeble", former: false },
    { playerId: "2", name: "Loltown95", former: true },
  ];
  const ids = (requested: string[]) =>
    resolveComparisonPlayers(requested, members).map((m) => m.playerId);

  it("keeps known Squad Members in order", () => {
    expect(ids(["2", "1"])).toEqual(["2", "1"]);
  });

  it("drops an unknown ID", () => {
    expect(ids(["404", "1"])).toEqual(["1"]);
  });
});

describe("compareSides with a DNF we quit (CLUBS-48)", () => {
  it("counts its stats in the totals and its result in the record (CLUBS-87)", () => {
    const quit = appearance("m9", {
      outcome: "L",
      dnf: true,
      goalsFor: 0,
      goalsAgainst: 3,
      rating: 5,
    });
    const [side] = compareSides(
      [
        {
          playerId: "1",
          appearances: [appearance("m1"), quit],
        },
      ],
      "all",
      matchRatings([appearance("m1"), quit]),
    ).sides;
    expect(side.totals.appearances).toBe(2);
    expect(side.totals.averageRating).toBe(6);
    expect(side.form).toHaveLength(2);
    expect(side.record).toMatchObject({ played: 2, wins: 1, losses: 1 });
  });
});

describe("isSmallSample", () => {
  it("flags one or two Matches, not none or three", () => {
    expect([0, 1, 2, 3].map(isSmallSample)).toEqual([false, true, true, false]);
  });
});
