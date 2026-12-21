import { describe, expect, it } from "vitest";

import type { MatchSummary } from "~/stats/matches";
import { summariseRecord } from "~/stats/summaries";

import {
  COMPONENT,
  discordText,
  type SessionLayout,
  type SessionPostInput,
  seasonReviewPostBody,
  sessionLayouts,
} from "./message";
import { retryAfterMs } from "./webhook";

function match(
  matchId: string,
  outcome: MatchSummary["outcome"],
  [goalsFor, goalsAgainst]: [number, number],
  opponent = "Kebab Over6pack",
): MatchSummary {
  return {
    matchId,
    matchType: "League",
    playedAt: new Date("2026-10-17T19:30:00Z"),
    opponent: { clubId: "1", name: opponent, crestUrl: null },
    goalsFor,
    goalsAgainst,
    outcome,
    dnf: false,
    awardedScore: null,
    skillRatings: { ours: null, opponent: null, oursBefore: null },
  };
}

function input(overrides: Partial<SessionPostInput> = {}): SessionPostInput {
  const matches = [match("m1", "W", [3, 1]), match("m2", "L", [0, 2])];
  return {
    url: "https://clubs.marabine.co.uk/sessions/m1",
    start: matches[0].playedAt,
    record: summariseRecord(matches),
    matches,
    players: [
      {
        name: "Kabeeble",
        appearances: 2,
        goals: 3,
        assists: 1,
        averageRating: 8.1,
        manOfTheMatch: 1,
      },
    ],
    headlines: new Map([["m1", "Kabeeble the hero"]]),
    recap: "What a night. Three goals.\n\nThe rest stays on the site.",
    milestones: [],
    ...overrides,
  };
}

describe("discordText", () => {
  it("escapes Markdown, links and mentions, on one line", () => {
    expect(discordText("@everyone **[x](https://e.example)**\n<@1>")).toBe(
      "@\u200beveryone \\*\\*\\[x\\]\\(https\\://e.example\\)\\*\\* \\<@\u200b1\\>",
    );
  });

  it("leaves plain text alone", () => {
    expect(discordText("Kabeeble's double, 3–1")).toBe(
      "Kabeeble's double, 3–1",
    );
  });
});

describe("sessionLayouts", () => {
  const picture = { png: new Blob(["png"]), alt: "The back page" };

  /** Every `content`, `label` and `description` in a layout, in order. */
  function texts(layout: SessionLayout): string[] {
    const found: string[] = [];
    JSON.stringify(layout.body.components, (key, value) => {
      if (["content", "label", "description"].includes(key)) found.push(value);
      return value;
    });
    return found;
  }
  const types = ({ body }: SessionLayout) => body.components.map((c) => c.type);

  it("leads with the picture, the whole write-up folded away, and the button, pinging nobody", () => {
    const [first] = sessionLayouts(input(), picture);
    expect(first.body.allowed_mentions).toEqual({ parse: [] });
    expect(first.file).toEqual({ name: "back-page.png", content: picture.png });
    expect(first.body.components).toEqual([
      {
        type: COMPONENT.gallery,
        items: [
          {
            media: { url: "attachment://back-page.png" },
            description: "The back page",
          },
        ],
      },
      {
        type: COMPONENT.fold,
        items: [
          {
            label: "The write-up",
            description: "How the night went, in full",
            components: [
              {
                type: COMPONENT.text,
                content:
                  "What a night. Three goals.\n\nThe rest stays on the site.",
              },
            ],
          },
        ],
      },
      {
        type: COMPONENT.row,
        components: [
          {
            type: COMPONENT.button,
            style: 5,
            label: "Full session",
            url: "https://clubs.marabine.co.uk/sessions/m1",
          },
        ],
      },
    ]);
  });

  it("falls back to no folds, then to no picture", () => {
    const [, plainer, plainest] = sessionLayouts(input(), picture);
    expect(types(plainer)).toEqual([
      COMPONENT.gallery,
      COMPONENT.text,
      COMPONENT.row,
    ]);
    expect(texts(plainer)).toContain("What a night. Three goals.");
    expect(plainest.file).toBeUndefined();
    expect(types(plainest)).toEqual([COMPONENT.container]);
    expect(JSON.stringify(plainest.body)).not.toContain(
      `"type":${COMPONENT.fold}`,
    );
  });

  it("says it all in text without a picture", () => {
    const [first] = sessionLayouts(input(), null);
    expect(texts(first)).toEqual([
      "## Won 1, lost 1\n-# Saturday 17 October · 3 scored, 3 conceded",
      "**Kabeeble** was star of the night: 3 goals, 1 assist, rated 8.1.",
      "Results",
      "2 matches",
      [
        "🟩 **W 3–1** [Kebab Over6pack](https://clubs.marabine.co.uk/matches/m1)",
        "-# Kabeeble the hero",
        "🟥 **L 0–2** [Kebab Over6pack](https://clubs.marabine.co.uk/matches/m2)",
      ].join("\n"),
      "Player ratings",
      "Average over the night",
      "**Kabeeble** 8.1",
      "The write-up",
      "How the night went, in full",
      "What a night. Three goals.\n\nThe rest stays on the site.",
      "Full session",
    ]);
  });

  it("lists the Session's Milestones, escaped, even without a recap", () => {
    const [first] = sessionLayouts(
      input({
        recap: null,
        milestones: ["Loltown95 — 50th goal", "@everyone — **Hat-trick**"],
      }),
      picture,
    );
    expect(texts(first)).toContain(
      "**Milestones**\nLoltown95 — 50th goal\n@\u200beveryone — \\*\\*Hat\\-trick\\*\\*",
    );
    expect(texts(first)).not.toContain("The write-up");
  });

  it("says which side rage quit, never DNF", () => {
    const matches = [
      { ...match("m1", "W", [3, 0]), dnf: true },
      { ...match("m2", "L", [0, 3]), dnf: true },
    ];
    const [first] = sessionLayouts(input({ matches }), null);
    const all = texts(first).join("\n");
    expect(all).toContain("(they rage quit)");
    expect(all).toContain("(we rage quit)");
    expect(all).not.toContain("DNF");
  });

  it("is just the picture and the button with nothing written", () => {
    const [first] = sessionLayouts(input({ recap: null }), picture);
    expect(types(first)).toEqual([COMPONENT.gallery, COMPONENT.row]);
  });

  it("stays within Discord's 4,000 characters however long the Session", () => {
    const matches = Array.from({ length: 200 }, (_, i) =>
      match(`m${i}`, "W", [9, 0], "x".repeat(40)),
    );
    const long = input({
      matches,
      record: summariseRecord(matches),
      headlines: new Map(matches.map((m) => [m.matchId, "y".repeat(80)])),
      recap: `${"z- ".repeat(1_500)}\n\n${"z ".repeat(2_000)}`,
      milestones: matches.map((m) => `${"w".repeat(30)} — ${m.matchId}`),
    });
    for (const layout of [
      ...sessionLayouts(long, picture),
      ...sessionLayouts(long, null),
    ]) {
      expect(texts(layout).join("").length).toBeLessThanOrEqual(4_000);
      expect(texts(layout).join("")).toMatch(/…and \d+ more/);
    }
  });
});

describe("seasonReviewPostBody", () => {
  it("announces the review with its link, record and the first three Award winners, pinging nobody", () => {
    const award = (title: string, name: string) => ({
      title,
      name,
      value: "9",
      unit: "goals",
    });
    const body = seasonReviewPostBody({
      url: "https://clubs.marabine.co.uk/seasons/3/review",
      number: 3,
      record: { wins: 12, draws: 3, losses: 6 },
      awards: [
        award("Player of the Season", "@everyone"),
        award("Golden Boot", "Kabeeble"),
        award("Playmaker", "Trevor"),
        award("Most Improved", "Dan"),
      ],
    });
    expect(body.allowed_mentions).toEqual({ parse: [] });
    const [embed] = body.embeds;
    expect(embed.title).toBe("Season 3 Review is in");
    expect(embed.url).toBe("https://clubs.marabine.co.uk/seasons/3/review");
    expect(embed.description).toMatch(/^W12 D3 L6\./);
    expect(embed.fields).toEqual([
      { name: "Player of the Season", value: "@​everyone · 9 goals" },
      { name: "Golden Boot", value: "Kabeeble · 9 goals" },
      { name: "Playmaker", value: "Trevor · 9 goals" },
    ]);
  });
});

describe("retryAfterMs", () => {
  it("reads the body's retry_after in seconds", () => {
    expect(retryAfterMs('{"retry_after":1.5}', "9")).toBe(1_500);
  });

  it("falls back to the Retry-After header, else no wait", () => {
    expect(retryAfterMs("not json", "2")).toBe(2_000);
    expect(retryAfterMs("{}", null)).toBe(0);
  });
});
