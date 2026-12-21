import { describe, expect, it } from "vitest";

import type { Outcome } from "~/lib/domain";

import { leadReasons } from "./lead-reasons";
import type { ClubMatchDetail, SplitMatch } from "./outcome-split";

const MINUTE = 60;

type Side = Partial<ClubMatchDetail> | null;

/** One Match with only what a Lead Reason reads; null is a club EA sent no detail for. */
function match(
  outcome: Outcome,
  ours: Side,
  opponent: Side = {},
  minutes = 90,
): SplitMatch {
  const totals = (detail: Side) => ({
    detail: detail && {
      defendersBeaten: 0,
      ballLost: 0,
      wonBack: 0,
      ...detail,
    },
  });
  return {
    outcome,
    secondsPlayed: minutes * MINUTE,
    ours: totals(ours),
    opponent: totals(opponent),
  } as SplitMatch;
}

const many = (count: number, make: () => SplitMatch) =>
  Array.from({ length: count }, make);

const reason = (matches: SplitMatch[], id: string) =>
  leadReasons(matches).find((r) => r.id === id);

describe("leadReasons", () => {
  const HALF = { defendersBeaten: 5, ballLost: 5 };
  const MOST = { defendersBeaten: 8, ballLost: 2 };

  it("sets our Win % when better at one-on-ones than the Opponent against when worse", () => {
    const matches = [
      ...many(3, () => match("W", MOST, HALF)),
      match("L", MOST, HALF),
      match("W", HALF, MOST),
      ...many(3, () => match("D", HALF, MOST)),
      // Level: neither better nor worse.
      match("W", HALF, HALF),
    ];
    expect(reason(matches, "one-on-ones")).toEqual({
      id: "one-on-ones",
      good: { played: 4, wins: 3, winPercentage: 75 },
      bad: { played: 4, wins: 1, winPercentage: 25 },
      smallSample: true,
    });
  });

  it("compares the share won, not the count", () => {
    // They beat more defenders, but lose the ball far more often.
    const busy = { defendersBeaten: 10, ballLost: 30 };
    const matches = [
      ...many(3, () => match("W", HALF, busy)),
      ...many(3, () => match("L", busy, HALF)),
    ];
    expect(reason(matches, "one-on-ones")?.good.wins).toBe(3);
  });

  it("splits winning the ball back at 10 and 8 per 90, leaving out what's between", () => {
    const matches = [
      ...many(3, () => match("W", { wonBack: 10 })),
      ...many(3, () => match("L", { wonBack: 7 })),
      match("L", { wonBack: 8 }),
      match("L", { wonBack: 9 }),
      // 5 in 45 minutes is 10 per 90.
      match("L", { wonBack: 5 }, {}, 45),
    ];
    expect(reason(matches, "won-back")).toMatchObject({
      good: { played: 4, wins: 3 },
      bad: { played: 3, wins: 0 },
    });
  });

  it("leaves out a Match with no detail, or one quit in its first 20 minutes", () => {
    const usable = [
      ...many(3, () => match("W", { ...MOST, wonBack: 12 }, HALF)),
      ...many(3, () => match("L", { ...HALF, wonBack: 2 }, MOST)),
    ];
    const unusable = [
      match("W", null, HALF),
      match("W", { ...MOST, wonBack: 12 }, HALF, 19),
    ];
    expect(leadReasons([...usable, ...unusable])).toEqual(leadReasons(usable));
  });

  it("needs 3 Matches on both sides, and calls fewer than 10 a small sample", () => {
    const good = (count: number) =>
      many(count, () => match("W", { wonBack: 12 }));
    const bad = (count: number) =>
      many(count, () => match("L", { wonBack: 2 }));
    expect(leadReasons([...good(12), ...bad(2)])).toEqual([]);
    expect(reason([...good(12), ...bad(9)], "won-back")?.smallSample).toBe(
      true,
    );
    expect(reason([...good(10), ...bad(10)], "won-back")?.smallSample).toBe(
      false,
    );
  });
});
