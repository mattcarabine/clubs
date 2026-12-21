import { describe, expect, it } from "vitest";

import type { Outcome } from "~/lib/domain";
import type { MatchSummary } from "~/stats/matches";
import { sessionLeadMatch } from "~/stats/sessions";
import type { SquadAppearance } from "~/stats/squad";
import { summariseRecord } from "~/stats/summaries";

import {
  type BackPageInput,
  backPage,
  backPageAlt,
  backPageHtml,
  MAX_RESULTS,
} from "./back-page";

const KAB = {
  playerId: "kab",
  name: "Kabeeble",
  appearances: 2,
  goals: 3,
  assists: 1,
  averageRating: 8.1,
  manOfTheMatch: 1,
};

type TestMatch = MatchSummary & { kab?: Partial<SquadAppearance> };

function match(
  matchId: string,
  outcome: Outcome,
  [goalsFor, goalsAgainst]: [number, number],
  {
    opponent = "Kebab Over6pack",
    dnf = false,
    kab,
  }: { opponent?: string; dnf?: boolean; kab?: Partial<SquadAppearance> } = {},
): TestMatch {
  return {
    matchId,
    matchType: "League",
    playedAt: new Date("2026-12-20T23:30:00Z"),
    opponent: { clubId: "1", name: opponent, crestUrl: null },
    goalsFor,
    goalsAgainst,
    outcome,
    dnf,
    awardedScore: null,
    skillRatings: { ours: null, opponent: null, oursBefore: null },
    kab,
  };
}

/** Kabeeble's Appearance in a Match built with `kab`. */
function appearance({ kab, ...m }: TestMatch): SquadAppearance {
  return {
    ...m,
    opponentName: m.opponent.name,
    playerId: "kab",
    goals: 0,
    assists: 0,
    rating: 7,
    manOfTheMatch: false,
    ...kab,
  } as SquadAppearance;
}

function input(
  matches: TestMatch[],
  overrides: Partial<BackPageInput> = {},
): BackPageInput {
  return {
    start: matches[0].playedAt,
    record: summariseRecord(matches),
    matches,
    lead: sessionLeadMatch(matches) as MatchSummary,
    appearances: matches.filter((m) => m.kab).map(appearance),
    players: [KAB],
    headlines: new Map(),
    splash: null,
    caption: null,
    ...overrides,
  };
}

describe("backPage", () => {
  it("is the next morning's paper, led by the Session's lead Match", () => {
    const page = backPage(
      input(
        [
          match("m1", "W", [5, 0]),
          match("m2", "L", [2, 5]),
          match("m3", "L", [0, 1]),
        ],
        {
          splash: "Flame-grilled!",
          caption: "Bloos served up",
        },
      ),
    );
    expect(page).toMatchObject({
      date: "Monday 21 December",
      record: "Won 1 · Lost 2",
      splash: "Flame-grilled!",
      score: "2–5",
      caption: "Bloos served up",
      more: 0,
    });
  });

  it("dates a night that starts after midnight for that same morning", () => {
    const start = new Date("2026-12-21T00:20:00Z");
    expect(backPage(input([match("m1", "W", [1, 0])], { start })).date).toBe(
      "Monday 21 December",
    );
  });

  it("says who rage quit, and never that a side behind won", () => {
    const page = backPage(input([match("m1", "W", [1, 3], { dnf: true })]));
    expect(page).toMatchObject({
      score: "1–3",
      caption: "Kebab Over6pack quit on us",
      results: [{ quit: "quit" }],
    });
    expect(
      backPage(input([match("m1", "L", [0, 0], { dnf: true })])),
    ).toMatchObject({
      caption: "We quit against Kebab Over6pack",
      results: [{ quit: "we quit" }],
    });
  });

  it("makes do without written words: a plain splash, then the headline or the bare result", () => {
    const lost = match("m1", "L", [2, 5]);
    expect(backPage(input([lost]))).toMatchObject({
      splash: "Beaten!",
      caption: "We lost 5–2 to Kebab Over6pack",
    });
    expect(
      backPage(
        input([lost], { headlines: new Map([["m1", "Bloos skewered"]]) }),
      ),
    ).toMatchObject({ caption: "Bloos skewered" });
    expect(backPage(input([match("m1", "W", [3, 1])]))).toMatchObject({
      splash: "Get in!",
      caption: "We beat Kebab Over6pack 3–1",
    });
    expect(backPage(input([match("m1", "D", [1, 1])]))).toMatchObject({
      splash: "All square!",
      caption: "We drew 1–1 with Kebab Over6pack",
    });
  });

  it("shows the star by their best Match of the night", () => {
    const star = (kab: Partial<SquadAppearance>, dnf = false) =>
      backPage(
        input([
          match("m1", "L", [0, 1], { kab: { rating: 6 } }),
          match("m2", "W", [5, 0], { kab, dnf }),
        ]),
      ).star;
    expect(star({ goals: 2, assists: 1, rating: 10 }, true)).toEqual({
      name: "Kabeeble",
      rating: "10/10",
      line: "2 goals, 1 assist before Kebab Over6pack quit",
    });
    expect(star({ rating: 8.8, manOfTheMatch: true })).toMatchObject({
      rating: "8.8",
      line: "Man of the match against Kebab Over6pack",
    });
    expect(star({ rating: 7.2 })?.line).toBe(
      "Our best player against Kebab Over6pack",
    );
  });

  it("goes without a star when nobody played", () => {
    const quiet = backPage(input([match("m1", "D", [0, 0])], { players: [] }));
    expect(quiet.star).toBeNull();
  });

  it("counts the results that don't fit", () => {
    const many = Array.from({ length: MAX_RESULTS + 3 }, (_, i) =>
      match(`m${i}`, "W", [1, 0]),
    );
    const page = backPage(input(many));
    expect(page.results).toHaveLength(MAX_RESULTS - 1);
    expect(page.more).toBe(4);
    expect(backPage(input(many.slice(0, MAX_RESULTS))).more).toBe(0);
  });
});

describe("backPageHtml", () => {
  it("shows names and the model's words as text, never markup", () => {
    const page = backPage(
      input([match("m1", "W", [1, 0], { opponent: "<img src=x>", kab: {} })], {
        splash: "</h1><script>",
        caption: `"A" & <b>`,
        players: [{ ...KAB, name: "<i>Kab</i>" }],
      }),
    );
    const html = backPageHtml(page);
    expect(html).toContain("&lt;/h1&gt;&lt;script&gt;");
    expect(html).toContain("&quot;A&quot; &amp; &lt;b&gt;");
    expect(html).not.toMatch(/<img|<i>|<b>"|<\/h1><script>/);
    expect(html.match(/<script>/g)).toHaveLength(1);
  });
});

describe("backPageAlt", () => {
  it("says what the picture says", () => {
    const page = backPage(
      input([match("m1", "W", [3, 1], { kab: { goals: 2, rating: 9 } })]),
    );
    expect(backPageAlt(page)).toBe(
      "The Bloo Print back page: “Get in!” 3–1. We beat Kebab Over6pack 3–1. Star player: Kabeeble (9.0), 2 goals against Kebab Over6pack. Won 1.",
    );
  });
});
