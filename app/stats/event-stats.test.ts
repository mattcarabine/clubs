import { describe, expect, it } from "vitest";

import type { MatchEvents } from "~/ea/events";

import {
  bestFirst,
  costliestFirst,
  EVENT_STATS,
  type EventAppearance,
  type EventStatLine,
  evenestThreshold,
  eventCounts,
  eventStatValues,
  eventTotals,
  giveaways,
  jobTotals,
  type MatchEventAppearance,
  playerEventProfile,
  resultMovers,
  standing,
  standingGap,
  styleMixes,
  teamShares,
  yardstickTotals,
  yellowCards,
} from "./event-stats";

const FULL_MATCH = 90 * 60;

function appearance(
  events: MatchEvents | null,
  overrides: Partial<EventAppearance> = {},
): EventAppearance {
  return {
    job: "defensive-midfield",
    secondsPlayed: FULL_MATCH,
    redCards: 0,
    events,
    ...overrides,
  };
}

let nextMatch = 0;
function inMatch(
  events: MatchEvents | null,
  overrides: Partial<MatchEventAppearance> = {},
): MatchEventAppearance {
  nextMatch += 1;
  return {
    ...appearance(events),
    matchId: `m${nextMatch}`,
    playerId: "p1",
    goalsFor: 0,
    outcome: "W",
    dnf: false,
    teammateDroppedOut: false,
    ...overrides,
  };
}

describe("yellowCards", () => {
  it.each([
    ["no card", { "215": 10 }, 0, 0],
    ["one immediate yellow", { "95": 1 }, 0, 1],
    ["one delayed yellow", { "213": 1 }, 0, 1],
    ["EA's counters doubling up on one yellow", { "95": 2, "213": 1 }, 0, 1],
    [
      "a second yellow: a red without the straight-red counter",
      { "95": 2 },
      1,
      2,
    ],
    ["a straight red after a yellow", { "95": 1, "96": 1 }, 1, 1],
    ["a straight red alone", { "96": 1 }, 1, 0],
  ])("%s", (_, events, redCards, expected) => {
    expect(yellowCards(appearance(events, { redCards }))).toBe(expected);
  });

  it("is 0 without Match Events", () => {
    expect(yellowCards(appearance(null, { redCards: 1 }))).toBe(0);
  });
});

describe("eventCounts and eventTotals", () => {
  it("adds up the counters behind each count", () => {
    const counts = eventCounts(
      appearance({ "13": 2, "14": 1, "18": 1, "19": 3, "108": 1, "110": 2 }),
    );
    expect(counts).toMatchObject({
      shotsInsideBox: 3,
      shotsOutsideBox: 4,
      ballWonDefensiveThird: 1,
      ballWonAttackingThird: 2,
    });
  });

  it("takes red cards from EA's named stat", () => {
    expect(
      eventCounts(appearance({ "96": 1 }, { redCards: 1 }))?.redCards,
    ).toBe(1);
  });

  it("leaves out Appearances with no Match Events or no minutes", () => {
    const totals = eventTotals([
      appearance({ "217": 2 }),
      appearance(null),
      appearance({ "217": 5 }, { secondsPlayed: 0 }),
    ]);
    expect(totals).toMatchObject({ appearances: 1, seconds: FULL_MATCH });
    expect(totals.counts.shotsOnTarget).toBe(2);
  });
});

describe("EVENT_STATS", () => {
  const totals = eventTotals([
    appearance(
      {
        "214": 1,
        "11": 1,
        "115": 1,
        "217": 3,
        "218": 1,
        "30": 6,
        "31": 2,
        "32": 1,
        "34": 1,
        "111": 15,
        "219": 5,
        "0": 3,
        "1": 1,
      },
      { secondsPlayed: FULL_MATCH / 2 },
    ),
  ]);
  const values = eventStatValues(totals);

  it("scales counts to 90 minutes played", () => {
    expect(values.goalInvolvements).toBe(6);
    expect(values.shotsOnTarget).toBe(6);
  });

  it("works shares out of what was tried", () => {
    expect(values.shotAccuracy).toBe(75);
    expect(values.finishing).toBe(25);
    expect(values.forwardPassShare).toBe(80);
    expect(values.forwardPassAccuracy).toBe(75);
    expect(values.tackleSuccess).toBe(75);
    expect(values.outOfPosition).toBe(25);
  });

  it("is null where nothing was tried", () => {
    expect(values.shotsInsideBox).toBeNull();
    expect(eventStatValues(eventTotals([])).ballLost).toBeNull();
  });

  it("gives every stat a header no longer than a table can take", () => {
    for (const { header } of Object.values(EVENT_STATS)) {
      expect(header.length).toBeLessThanOrEqual(16);
    }
  });
});

describe("standingGap", () => {
  it("is the gap as a share of the larger figure, above zero when good for us", () => {
    expect(standingGap("high", 3, 2)).toBeCloseTo(1 / 3);
    expect(standingGap("high", 2, 3)).toBeCloseTo(-1 / 3);
    expect(standingGap("low", 3, 6)).toBeCloseTo(0.5);
    expect(standingGap("low", 6, 3)).toBeCloseTo(-0.5);
  });

  it("stays within -1 to 1 against a tiny or empty figure", () => {
    expect(standingGap("low", 0.39, 0.02)).toBeCloseTo(-0.949);
    expect(standingGap("low", 1, 0)).toBe(-1);
    expect(standingGap("high", 1, 0)).toBe(1);
    expect(standingGap("high", 0, 0)).toBe(0);
  });

  it("is null for a figure that only describes style, or with a side missing", () => {
    expect(standingGap("neither", 3, 2)).toBeNull();
    expect(standingGap("high", null, 2)).toBeNull();
    expect(standingGap("low", 3, null)).toBeNull();
  });
});

describe("costliestFirst", () => {
  it("puts the furthest behind first and one with no yardstick last", () => {
    const line = (
      id: EventStatLine["id"],
      value: number,
      yardstick: number | null,
    ): EventStatLine => ({ id, value, yardstick, standing: null });
    expect(
      costliestFirst([
        line("outOfPosition", 9, null),
        line("ballLost", 3, 6),
        line("foulsConceded", 6, 3),
        line("passesFailed", 4, 4),
      ]).map((l) => l.id),
    ).toEqual(["foulsConceded", "passesFailed", "ballLost", "outOfPosition"]);
  });
});

describe("bestFirst", () => {
  const line = (
    id: EventStatLine["id"],
    value: number | null,
    yardstick: number | null,
  ): EventStatLine => ({
    id,
    value,
    yardstick,
    standing: standing(EVENT_STATS[id].better, value, yardstick),
  });
  const ids = (lines: readonly EventStatLine[]) => lines.map((l) => l.id);

  it("puts the furthest ahead first and the furthest behind last", () => {
    const lines = [
      line("shotsOnTarget", 0.04, 0.69), // 94% fewer
      line("ballWon", 1.44, 1.56), // level
      line("dribbles", 2.88, 2.38), // 21% more
      line("interceptions", 2.45, 1.81), // 35% more
      line("goalInvolvements", 0.39, 1.01), // 61% fewer
    ];
    expect(ids(bestFirst(lines))).toEqual([
      "interceptions",
      "dribbles",
      "ballWon",
      "goalInvolvements",
      "shotsOnTarget",
    ]);
  });

  it("counts less as ahead where less is better", () => {
    const lines = [
      line("foulsConceded", 0.39, 0.2), // nearly double: the worst
      line("ballLostOwnThird", 0.56, 0.41),
      line("ballLost", 1.3, 3.06), // 58% fewer: the best
      line("passesFailed", 3.61, 5.22),
    ];
    expect(ids(bestFirst(lines))).toEqual([
      "ballLost",
      "passesFailed",
      "ballLostOwnThird",
      "foulsConceded",
    ]);
  });

  it("leaves a line with nothing to set it against last, and ties as given", () => {
    const lines = [
      line("tacklesWon", 2, null),
      line("foulsWon", null, 1),
      line("interceptions", 2, 3),
      line("ballWon", 4, 2),
      line("dribbles", 2, 1),
    ];
    expect(ids(bestFirst(lines))).toEqual([
      "ballWon",
      "dribbles",
      "interceptions",
      "tacklesWon",
      "foulsWon",
    ]);
  });
});

describe("standing", () => {
  it("reads the gap the way that is good for us", () => {
    expect(standing("high", 2.5, 2)).toBe("better");
    expect(standing("high", 2, 2.5)).toBe("worse");
    expect(standing("low", 2, 2.5)).toBe("better");
    expect(standing("low", 2.5, 2)).toBe("worse");
  });

  it("says much better or worse once one is half as much again as the other", () => {
    expect(standing("high", 3, 2)).toBe("muchBetter");
    expect(standing("high", 2, 3)).toBe("muchWorse");
    expect(standing("low", 3, 6)).toBe("muchBetter");
    expect(standing("low", 1, 0)).toBe("muchWorse");
    expect(standing("high", 2.9, 2)).toBe("better");
  });

  it("calls a gap under a tenth level", () => {
    expect(standing("high", 2.05, 2)).toBe("level");
    expect(standing("low", 0, 0)).toBe("level");
  });

  it("has nothing to say about style, or without both figures", () => {
    expect(standing("neither", 3, 2)).toBeNull();
    expect(standing("high", null, 2)).toBeNull();
    expect(standing("high", 3, null)).toBeNull();
  });
});

describe("yardstickTotals", () => {
  const opponents = jobTotals([
    appearance({ "6": 4 }, { job: "defensive-midfield" }),
    appearance({ "6": 2 }, { job: "defensive-midfield" }),
    appearance({ "6": 9 }, { job: "defence" }),
    appearance({ "6": 50 }, { job: null }),
  ]);

  it("is the opposing humans in the same Job, over the same minutes", () => {
    const own = [appearance({ "6": 1 }, { secondsPlayed: FULL_MATCH / 2 })];
    const yardstick = yardstickTotals(own, opponents);
    expect(yardstick?.seconds).toBe(FULL_MATCH / 2);
    // Opposing midfielders: 6 interceptions in 180 minutes, so 3 per 90.
    expect(yardstick && EVENT_STATS.interceptions.value(yardstick)).toBe(3);
  });

  it("weights each Job by the time spent in it", () => {
    const own = [
      appearance({}, { job: "defensive-midfield" }),
      appearance({}, { job: "defence" }),
    ];
    const yardstick = yardstickTotals(own, opponents);
    // Half the time against 3 per 90, half against 9.
    expect(yardstick && EVENT_STATS.interceptions.value(yardstick)).toBe(6);
  });

  it("is null when no opponent did their Job", () => {
    const own = [appearance({}, { job: "forward" })];
    expect(yardstickTotals(own, opponents)).toBeNull();
  });
});

describe("teamShares", () => {
  it("sets a Squad Member's counts against the team's in the Matches they played", () => {
    const own = [
      inMatch(
        { "214": 1, "115": 1, "217": 3, "109": 2, "106": 1 },
        {
          matchId: "a",
          goalsFor: 4,
        },
      ),
    ];
    const team = [
      ...own,
      inMatch(
        { "217": 1, "109": 2, "106": 3 },
        { matchId: "a", playerId: "p2" },
      ),
      // Another Match they did not play in never counts.
      inMatch({ "217": 9 }, { matchId: "b", playerId: "p2" }),
    ];
    const { shares, evenShare } = teamShares(own, team);
    expect(evenShare).toBe(50);
    expect(shares).toEqual([
      { id: "goals", own: 2, team: 4, share: 50, better: "high" },
      { id: "shotsOnTarget", own: 3, team: 4, share: 75, better: "high" },
      { id: "ballWon", own: 2, team: 4, share: 50, better: "high" },
      { id: "ballLost", own: 1, team: 4, share: 25, better: "low" },
    ]);
  });

  it("leaves out a Match a teammate dropped out of: the team's total is not whole (CLUBS-103)", () => {
    const whole = inMatch({ "217": 1 }, { matchId: "a" });
    const short = inMatch(
      { "217": 5 },
      { matchId: "b", teammateDroppedOut: true },
    );
    const team = [
      whole,
      short,
      inMatch({ "217": 3 }, { matchId: "a", playerId: "p2" }),
    ];
    const { shares, evenShare } = teamShares([whole, short], team);
    expect(shares).toEqual([
      { id: "shotsOnTarget", own: 1, team: 4, share: 25, better: "high" },
    ]);
    expect(evenShare).toBe(50);
  });

  it("counts a rage quit's real score in the goals share", () => {
    const own = [
      inMatch({ "214": 1 }, { matchId: "a", goalsFor: 2 }),
      inMatch({ "214": 1 }, { matchId: "b", goalsFor: 3, dnf: true }),
    ];
    const goals = teamShares(own, own).shares.find((s) => s.id === "goals");
    expect(goals).toMatchObject({ own: 2, team: 5, share: 40 });
  });

  it("leaves out a share with nothing to share out", () => {
    const own = [inMatch({ "215": 5 })];
    expect(teamShares(own, own).shares).toEqual([]);
  });
});

describe("evenestThreshold", () => {
  it("splits the values as evenly as it can, at 1 or more", () => {
    expect(evenestThreshold([0, 0, 1, 2, 3, 5])).toBe(2);
    expect(evenestThreshold([1, 2, 3, 4, 5, 6])).toBe(4);
    expect(evenestThreshold([0, 0, 0, 0, 3])).toBe(3);
  });

  it("is null when nothing splits them", () => {
    expect(evenestThreshold([2, 2, 2])).toBeNull();
    expect(evenestThreshold([0, 0])).toBeNull();
    expect(evenestThreshold([])).toBeNull();
  });
});

describe("resultMovers", () => {
  const matches = (
    count: number,
    events: MatchEvents,
    outcome: MatchEventAppearance["outcome"],
  ) => Array.from({ length: count }, () => inMatch(events, { outcome }));

  it("finds what goes with winning, and with dropping points", () => {
    const {
      up,
      down,
      matches: read,
    } = resultMovers([
      // Wins come with 3 interceptions and no stray passes.
      ...matches(6, { "6": 3 }, "W"),
      ...matches(6, { "6": 0, "216": 4 }, "L"),
      ...matches(1, { "6": 3, "216": 4 }, "D"),
    ]);
    expect(read).toBe(13);
    expect(up).toEqual([
      {
        id: "interceptions",
        label: "3 or more interceptions",
        threshold: 3,
        more: { played: 7, wins: 6, winPercentage: (6 / 7) * 100 },
        fewer: { played: 6, wins: 0, winPercentage: 0 },
        gap: (6 / 7) * 100,
        smallSample: true,
      },
    ]);
    expect(down.map((m) => m.id)).toEqual(["passesFailed"]);
    expect(down[0].gap).toBeCloseTo(-100);
  });

  it("needs enough Matches on both sides", () => {
    const { up, down } = resultMovers([
      ...matches(4, { "6": 3 }, "W"),
      ...matches(8, { "6": 0 }, "L"),
    ]);
    expect([...up, ...down]).toEqual([]);
  });

  it("leaves rage quits out", () => {
    const quit = Array.from({ length: 6 }, () =>
      inMatch({ "6": 3 }, { outcome: "W", dnf: true }),
    );
    const { matches: read, up } = resultMovers([
      ...quit,
      ...matches(6, { "6": 0 }, "L"),
    ]);
    expect(read).toBe(6);
    expect(up).toEqual([]);
  });
});

describe("styleMixes", () => {
  it("shares out passes, shots and where the ball is won and lost", () => {
    const mixes = styleMixes(
      eventTotals([
        appearance({ "30": 3, "31": 1, "34": 2, "32": 2, "13": 1 }),
      ]),
    );
    expect(mixes).toEqual([
      {
        id: "passDirection",
        total: 8,
        parts: [
          { label: "Forward", share: 50 },
          { label: "Sideways", share: 25 },
          { label: "Backward", share: 25 },
        ],
      },
      {
        id: "shots",
        total: 1,
        parts: [
          { label: "Inside the box", share: 100 },
          { label: "Outside the box", share: 0 },
        ],
      },
    ]);
  });
});

describe("giveaways", () => {
  // 16 of 20 short passes, 5 of 10 long, 1 of 2 crosses; 6 failed forward, 2 sideways.
  const own = eventTotals([
    appearance({
      "24": 16,
      "25": 4,
      "28": 5,
      "29": 5,
      "36": 1,
      "37": 1,
      "31": 6,
      "35": 2,
      "105": 1,
      "106": 4,
    }),
  ]);
  const theirs = eventTotals([
    appearance({ "24": 17, "25": 3, "28": 2, "29": 8, "36": 1 }),
  ]);

  it("shares out the failed passes by kind and by direction", () => {
    const found = giveaways(own, null);
    // "216" is absent, so only the 5 losses on the ball count here.
    expect(found?.overall).toEqual({
      total: 5,
      parts: [
        { label: "Passes astray", share: 0 },
        { label: "Lost on the ball", share: 100 },
      ],
    });
    expect(found?.byLength).toEqual({
      total: 10,
      parts: [
        { label: "Short passes", share: 40 },
        { label: "Medium passes", share: 0 },
        { label: "Long passes", share: 50 },
        { label: "Crosses", share: 10 },
      ],
    });
    expect(found?.byDirection).toEqual({
      total: 8,
      parts: [
        { label: "Forward", share: 75 },
        { label: "Sideways", share: 25 },
        { label: "Backward", share: 0 },
      ],
    });
  });

  it("sets each kind tried often enough beside the Yardstick", () => {
    expect(giveaways(own, theirs)?.passTypes).toEqual([
      {
        id: "short",
        label: "Short passes",
        attempted: 20,
        failed: 4,
        value: 80,
        yardstick: 85,
        standing: "worse",
      },
      {
        id: "long",
        label: "Long passes",
        attempted: 10,
        failed: 5,
        value: 50,
        yardstick: 20,
        standing: "muchBetter",
      },
    ]);
  });

  it("judges the share that failed, and needs enough tries on the other side", () => {
    const sharp = eventTotals([
      appearance({ "24": 99, "25": 1, "36": 6, "37": 6 }),
    ]);
    const usual = eventTotals([appearance({ "24": 90, "25": 10, "36": 1 })]);
    const [short, crosses] = giveaways(sharp, usual)?.passTypes ?? [];
    expect(short).toMatchObject({
      value: 99,
      yardstick: 90,
      standing: "muchBetter",
    });
    expect(crosses).toMatchObject({
      value: 50,
      yardstick: null,
      standing: null,
    });
  });

  it("is null with no passes to speak of", () => {
    expect(giveaways(eventTotals([appearance({ "6": 1 })]), null)).toBeNull();
  });
});

describe("playerEventProfile", () => {
  it("is null without Match Events", () => {
    expect(playerEventProfile([inMatch(null)], [], new Map())).toBeNull();
  });

  it("puts each Event Stat beside its Yardstick", () => {
    const own = [inMatch({ "6": 4 })];
    const opponents = jobTotals([appearance({ "6": 2 })]);
    const profile = playerEventProfile(own, own, opponents);
    expect(profile?.appearances).toBe(1);
    expect(profile?.lines.interceptions).toEqual({
      id: "interceptions",
      value: 4,
      yardstick: 2,
      standing: "muchBetter",
    });
  });

  it("sets their Choice Mix beside the Yardstick's and the team's in their Matches", () => {
    // 200 choices in one Match with Match Events, and one without any.
    const played = inMatch({ "177": 10, "176": 30, "175": 100, "182": 60 });
    const before = inMatch(null);
    const team = [
      played,
      { ...played, playerId: "p2", events: { "176": 100, "175": 100 } },
      // A teammate in the Match they have no Match Events for is left out.
      { ...before, playerId: "p2", events: { "182": 500 } },
    ];
    // One opposing midfielder who played 9 minutes: 30 choices, scaled to 300.
    const opponents = jobTotals([
      appearance({ "176": 15, "175": 15 }, { secondsPlayed: 9 * 60 }),
    ]);
    const choices = playerEventProfile(
      [played, before],
      team,
      opponents,
    )?.choices;
    expect(choices?.own).toMatchObject({ total: 200, goodOrBest: 20 });
    expect(choices?.team).toMatchObject({ total: 400, goodOrBest: 35 });
    // Held to the 30 choices really made, not the 300 they scale to.
    expect(choices?.yardstick).toMatchObject({
      total: 30,
      goodOrBest: 50,
      smallSample: true,
    });
  });
});
