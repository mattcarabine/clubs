import { describe, expect, it } from "vitest";

import { coachingWeek } from "~/lib/coaching-week";

import { coachingBriefs } from "./coaching-brief";
import type { SquadAppearance } from "./squad";

let sequence = 0;

function appearance(
  playedAt: string,
  overrides: Partial<SquadAppearance> = {},
): SquadAppearance {
  sequence += 1;
  return {
    playerId: "1",
    name: "Kabeeble",
    matchId: `m${sequence}`,
    matchType: "League",
    playedAt: new Date(playedAt),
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

// Mon 12 Oct 2026 00:00 BST (11 Oct 23:00 UTC) to Mon 19 Oct 00:00 BST.
const WEEK = coachingWeek("2026-10-12");

describe("coachingBriefs", () => {
  it("covers only Squad Members who played in the week, by name", () => {
    const briefs = coachingBriefs(
      [
        appearance("2026-10-05T19:00:00Z", { playerId: "3", name: "Zed" }),
        appearance("2026-10-14T19:00:00Z", { playerId: "2", name: "Trevor" }),
        appearance("2026-10-15T19:00:00Z"),
      ],
      WEEK,
    );
    expect(briefs.map((b) => b.name)).toEqual(["Kabeeble", "Trevor"]);
  });

  it("uses London week edges: 23:30 UTC on Sunday 11 Oct is in, 23:30 UTC on Sunday 18 Oct is not", () => {
    const briefs = coachingBriefs(
      [
        appearance("2026-10-11T22:30:00Z", { goals: 1 }),
        appearance("2026-10-11T23:30:00Z", { goals: 2 }),
        appearance("2026-10-18T22:30:00Z", { goals: 3 }),
        appearance("2026-10-18T23:30:00Z", { goals: 4 }),
      ],
      WEEK,
    );
    const [brief] = briefs;
    expect(brief.week.map((a) => a.goals)).toEqual([2, 3]);
    expect(brief.weekTotals.goals).toBe(5);
    // Nothing after the week counts, so the brief never drifts.
    expect(brief.allTime.goals).toBe(6);
  });

  it("splits all-time stats by Job, most Appearances first, and names the copy with nameFor", () => {
    const briefs = coachingBriefs(
      [
        appearance("2026-10-01T19:00:00Z", { job: "forward" }),
        appearance("2026-10-13T19:00:00Z", { job: "defensive-midfield" }),
        appearance("2026-10-14T19:00:00Z", { job: "defensive-midfield" }),
      ],
      WEEK,
      (name) => name.toUpperCase(),
    );
    const [brief] = briefs;
    expect(brief.name).toBe("KABEEBLE");
    expect(brief.byJob.map((b) => [b.job, b.totals.appearances])).toEqual([
      ["defensive-midfield", 2],
      ["forward", 1],
    ]);
    // Wins against Dropped Points never mixes Jobs either.
    expect(brief.byJob.map((b) => b.outcomeSplit.wins.appearances)).toEqual([
      2, 1,
    ]);
  });

  it("sets now against before only within one Job (CLUBS-107)", () => {
    // 20 Matches up front with 2 goals each, then a week in midfield with none.
    const forward = Array.from({ length: 20 }, (_, i) =>
      appearance(`2026-09-${String(i + 1).padStart(2, "0")}T19:00:00Z`, {
        job: "forward",
        goals: 2,
        rating: 9,
      }),
    );
    const midfield = Array.from({ length: 6 }, (_, i) =>
      appearance(`2026-10-13T${19 + (i % 4)}:${10 + i}:00Z`, {
        job: "defensive-midfield",
        rating: 6,
      }),
    );
    const [brief] = coachingBriefs([...forward, ...midfield], WEEK);
    // Six Matches in midfield are too few to compare, and none is "cold":
    // the goals and ratings they had as a forward are not the yardstick.
    expect(brief.jobsInWeek).toMatchObject([
      {
        job: "defensive-midfield",
        weekTotals: { appearances: 6 },
        recentChanges: { ready: false },
      },
    ]);
    expect(brief.formIndicator).toBeNull();
    expect(brief.formReady).toBe(false);
    // The whole record is still there for the coach to read.
    expect(brief.allTime.appearances).toBe(26);
    expect(brief.byJob.map((b) => b.job)).toEqual([
      "forward",
      "defensive-midfield",
    ]);
  });

  it("has an entry for each Job done in the week, most Appearances first", () => {
    const [brief] = coachingBriefs(
      [
        appearance("2026-10-13T19:00:00Z", { job: "forward", goals: 3 }),
        appearance("2026-10-13T20:00:00Z"),
        appearance("2026-10-13T21:00:00Z"),
      ],
      WEEK,
    );
    expect(
      brief.jobsInWeek.map((j) => [
        j.job,
        j.weekTotals.appearances,
        j.weekTotals.goals,
      ]),
    ).toEqual([
      ["defensive-midfield", 2, 0],
      ["forward", 1, 3],
    ]);
    // One line still adds the whole week up.
    expect(brief.weekTotals).toMatchObject({ appearances: 3, goals: 3 });
  });
});
