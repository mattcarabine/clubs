import { describe, expect, it } from "vitest";

import type { Job, Outcome } from "~/lib/domain";

import type { ClubMatchTotals, SplitMatch } from "./outcome-split";
import { type ResultDrivers, resultDrivers } from "./result-drivers";
import type { SquadAppearance } from "./squad";

const FULL = 90 * 60;

const TOTALS: ClubMatchTotals = {
  goals: 1,
  shots: 10,
  passesMade: 80,
  passAttempts: 100,
  tacklesMade: 5,
  tackleAttempts: 10,
  saves: 2,
  redCards: 0,
  ratingSum: 28,
  ratings: 4,
};

/** A club's totals with this many dribbles, and nothing else in detail. */
const dribbling = (dribbles: number): Partial<ClubMatchTotals> => ({
  detail: {
    shotsOnTarget: 0,
    throughBalls: 0,
    dribbles,
    interceptions: 0,
    ballWon: 0,
    ballLost: 0,
    wonBack: 0,
    defendersBeaten: 0,
    fouls: 0,
  },
});

let sequence = 0;

function match(
  outcome: Outcome,
  ours: Partial<ClubMatchTotals> = {},
  opponent: Partial<ClubMatchTotals> = {},
): SplitMatch {
  sequence += 1;
  return {
    matchId: `m${sequence}`,
    playedAt: new Date(Date.UTC(2026, 9, 1, 19, sequence)),
    outcome,
    dnf: false,
    secondsPlayed: FULL,
    ours: { ...TOTALS, ...ours },
    opponent: { ...TOTALS, ...opponent },
    squadSize: 4,
    opponentHumans: 4,
    droppedOut: [],
    session: sequence,
    sessionPlace: 1,
    ratingGap: null,
  };
}

/** Three dribble counts that vary a little, so the stat has a spread to measure against. */
const around = (dribbles: number) => [dribbles - 1, dribbles, dribbles + 1];

/** The same over 12 Matches, enough a side for a Squad Member to be named. */
const often = (dribbles: number) =>
  [1, 2, 3, 4].flatMap(() => around(dribbles));

function appearance(
  playerId: string,
  outcome: Outcome,
  dribbles: number,
  job: Job | null = "forward",
): SquadAppearance {
  return {
    playerId,
    name: `Player ${playerId}`,
    job,
    outcome,
    goals: 0,
    shots: 0,
    passesMade: 0,
    passAttempts: 0,
    tacklesMade: 0,
    tackleAttempts: 0,
    saves: 0,
    redCards: 0,
    rating: 7,
    secondsPlayed: FULL,
    // EA's code for a completed dribble.
    events: { 174: dribbles },
  } as unknown as SquadAppearance;
}

/** Six more dribbles for us in Wins than in defeats, three Matches of each. */
const MORE_IN_WINS = [
  ...around(12).map((dribbles) => match("W", dribbling(dribbles))),
  ...around(6).map((dribbles) => match("L", dribbling(dribbles))),
];

const ourDribbles = ({ win }: ResultDrivers) =>
  win.find((d) => d.id === "ours-dribbles");

describe("resultDrivers", () => {
  it("puts what we do more of in Wins under why we win", () => {
    const drivers = resultDrivers(MORE_IN_WINS, []);
    expect(drivers.lose).toEqual([]);
    expect(ourDribbles(drivers)).toMatchObject({
      label: "Dribbles per 90",
      text: "In wins we complete 6.0 more dribbles per 90 than in draws and defeats",
      wins: "12.0",
      dropped: "6.0",
      smallSample: true,
      player: null,
    });
  });

  it("puts what the Opponent does more of in Dropped Points under why we lose", () => {
    const { win, lose } = resultDrivers(
      [
        ...around(6).map((dribbles) => match("W", {}, dribbling(dribbles))),
        ...around(12).map((dribbles) => match("D", {}, dribbling(dribbles))),
      ],
      [],
    );
    expect(win).toEqual([]);
    expect(lose[0]).toMatchObject({
      id: "opponent-dribbles",
      text: "In draws and defeats opponents complete 6.0 more dribbles per 90 than in wins",
    });
  });

  it("leaves out a good thing we do less of when we win, and the result itself", () => {
    const { win, lose } = resultDrivers(
      [
        ...around(6).map((dribbles) =>
          match("W", { ...dribbling(dribbles), goals: 3 }),
        ),
        ...around(12).map((dribbles) =>
          match("L", { ...dribbling(dribbles), goals: 0 }),
        ),
      ],
      [],
    );
    const ids = [...win, ...lose].map((d) => d.id);
    expect(ids).not.toContain("ours-dribbles");
    expect(ids).not.toContain("ours-goals");
  });

  it("names the Squad Member whose own figure moves most the same way", () => {
    const apps = [
      // Steady either way.
      ...often(3).map((dribbles) => appearance("1", "W", dribbles)),
      ...often(3).map((dribbles) => appearance("1", "L", dribbles)),
      // All the difference is theirs.
      ...often(9).map((dribbles) => appearance("2", "W", dribbles)),
      ...often(3).map((dribbles) => appearance("2", "L", dribbles)),
    ];
    const dribbles = ourDribbles(resultDrivers(MORE_IN_WINS, apps));
    expect(dribbles?.player).toMatchObject({
      playerId: "2",
      name: "Player 2",
      job: "forward",
      wins: "9.0",
      dropped: "3.0",
    });
  });

  it("never names someone on a small sample (CLUBS-110)", () => {
    const apps = [
      // The biggest split by far, but from only 3 defeats.
      ...often(12).map((dribbles) => appearance("1", "W", dribbles)),
      ...around(2).map((dribbles) => appearance("1", "L", dribbles)),
      ...often(9).map((dribbles) => appearance("2", "W", dribbles)),
      ...often(7).map((dribbles) => appearance("2", "L", dribbles)),
    ];
    const dribbles = ourDribbles(resultDrivers(MORE_IN_WINS, apps));
    expect(dribbles?.player?.playerId).toBe("2");
  });

  it("never names someone for changing Job (CLUBS-107)", () => {
    // 9 dribbles up front in Wins and 3 in defence in defeats is where they
    // played, not how. With no Job at all there is nothing to go by.
    const moved = [
      ...often(9).map((dribbles) => appearance("1", "W", dribbles)),
      ...often(3).map((dribbles) => appearance("1", "L", dribbles, "defence")),
      ...often(9).map((dribbles) => appearance("2", "W", dribbles, null)),
      ...often(3).map((dribbles) => appearance("2", "L", dribbles, null)),
    ];
    const dribbles = ourDribbles(resultDrivers(MORE_IN_WINS, moved));
    expect(dribbles).toBeDefined();
    expect(dribbles?.player).toBeNull();
  });

  it("finds nothing with fewer than 3 Matches a side", () => {
    expect(
      resultDrivers(
        [
          ...around(12).map((dribbles) => match("W", dribbling(dribbles))),
          match("L", dribbling(2)),
        ],
        [],
      ),
    ).toEqual({ win: [], lose: [] });
  });

  it("never gives the number of shots or pass completion as a reason (CLUBS-112)", () => {
    expect(
      resultDrivers(
        [
          ...around(12).map((shots) =>
            match("W", { shots, goals: shots / 4, passesMade: 90 }),
          ),
          ...around(6).map((shots) =>
            match("L", { shots, goals: shots / 4, passesMade: 60 }),
          ),
        ],
        [],
      ),
    ).toEqual({ win: [], lose: [] });
  });

  it("keeps conversion as a reason, for them as well as us (CLUBS-112)", () => {
    const { win, lose } = resultDrivers(
      [
        ...around(4).map((goals) => match("W", { goals }, { goals: 1 })),
        ...around(1).map((goals) =>
          match("L", { goals: 1 }, { goals: goals + 3 }),
        ),
      ],
      [],
    );
    expect(win.map((d) => d.id)).toEqual(["ours-conversion"]);
    expect(lose.map((d) => d.id)).toEqual(["opponent-conversion"]);
  });
});
