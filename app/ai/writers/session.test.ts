import { describe, expect, it } from "vitest";

import {
  backPageWriteups,
  MAX_PIECE_LENGTH,
  MAX_REPORT_LENGTH,
  MAX_SPLASH_LENGTH,
  sessionWriteups,
} from "./session";

describe("sessionWriteups", () => {
  const ids = ["m1", "m2"];
  const reply = {
    recap: "What a night.",
    matchReports: [
      { matchId: "m1", report: "Won it late.", headline: "Late show" },
      { matchId: "m2", report: "Lost it early.", headline: "Early bath" },
    ],
    stateOfTheClub: "Flying.",
  };

  it("stores the recap, a report and headline per Match and the State of the club", () => {
    expect(sessionWriteups(reply, "m1", ids, true)).toEqual([
      { kind: "session", subjectKey: "m1", text: "What a night." },
      { kind: "match", subjectKey: "m1", text: "Won it late." },
      { kind: "headline", subjectKey: "m1", text: "Late show" },
      { kind: "match", subjectKey: "m2", text: "Lost it early." },
      { kind: "headline", subjectKey: "m2", text: "Early bath" },
      { kind: "club", subjectKey: "club", text: "Flying." },
    ]);
  });

  it("cuts a headline over 80 characters to fit, on one line", () => {
    const long = `Bloo Bloo\n${"collapse ".repeat(12)}`;
    const [, , headline] = sessionWriteups(
      {
        ...reply,
        matchReports: [{ matchId: "m1", report: "Won.", headline: long }],
      },
      "m1",
      ["m1"],
      true,
    );
    expect(headline.kind).toBe("headline");
    expect(headline.text.length).toBeLessThanOrEqual(80);
    expect(headline.text).toMatch(/^Bloo Bloo collapse .*…$/);
  });

  it("takes nothing when a Match is missing its report, or a piece is blank (CLUBS-48)", () => {
    const [first] = reply.matchReports;
    expect(
      sessionWriteups({ ...reply, matchReports: [first] }, "m1", ids, true),
    ).toEqual([]);
    expect(
      sessionWriteups({ ...reply, stateOfTheClub: " " }, "m1", ids, true),
    ).toEqual([]);
    expect(
      sessionWriteups(
        {
          ...reply,
          matchReports: [{ ...first, report: "" }, reply.matchReports[1]],
        },
        "m1",
        ids,
        true,
      ),
    ).toEqual([]);
  });

  it("takes no State of the club unless it was asked for", () => {
    const { stateOfTheClub: _, ...withoutClub } = reply;
    expect(sessionWriteups(withoutClub, "m1", ids, false)).toHaveLength(5);
    expect(sessionWriteups(reply, "m1", ids, false)).toEqual([]);
    expect(sessionWriteups(withoutClub, "m1", ids, true)).toEqual([]);
  });

  it("takes the recap whatever the back page holds (CLUBS-106)", () => {
    expect(
      sessionWriteups({ ...reply, backPage: "junk" }, "m1", ids, true),
    ).toEqual(sessionWriteups(reply, "m1", ids, true));
  });

  it.each([
    ["an unexpected field", { ...reply, link: "https://spam.example" }],
    [
      "a report for another Match",
      { ...reply, matchReports: [{ matchId: "elsewhere", report: "Spam." }] },
    ],
    [
      "a second report for one Match",
      {
        ...reply,
        matchReports: [
          { matchId: "m1", report: "One.", headline: "One" },
          { matchId: "m1", report: "Two.", headline: "Two" },
        ],
      },
    ],
    [
      "an extra field in a report",
      {
        ...reply,
        matchReports: [
          { matchId: "m1", report: "One.", headline: "One", extra: true },
        ],
      },
    ],
    [
      "a recap over its cap",
      { ...reply, recap: "x".repeat(MAX_PIECE_LENGTH + 1) },
    ],
    [
      "a report over its cap",
      {
        ...reply,
        matchReports: [
          {
            matchId: "m1",
            report: "x".repeat(MAX_REPORT_LENGTH + 1),
            headline: "One",
          },
        ],
      },
    ],
    [
      "a report without a headline",
      { ...reply, matchReports: [{ matchId: "m1", report: "One." }] },
    ],
    ["a missing recap", { matchReports: [], stateOfTheClub: "Fine." }],
    ["plain text", "Just text"],
    ["null", null],
  ])("stores nothing from a reply with %s", (_, output) => {
    expect(sessionWriteups(output, "m1", ids, true)).toEqual([]);
  });
});

describe("backPageWriteups", () => {
  const words = (backPage: unknown) =>
    backPageWriteups({ recap: "What a night.", backPage }, ["m1", "m2"]).map(
      (d) => [d.subjectKey, d.text],
    );
  const pick = (pieces: object) => ({
    candidates: [{ matchId: "m1", splashes: ["Early bath!"] }],
    matchId: "m2",
    ...pieces,
  });

  it("stores the splash and caption by the Match picked for them (CLUBS-109)", () => {
    expect(
      words(pick({ splash: "Late\nshow!", caption: "Bloos nick it" })),
    ).toEqual([
      ["m2/splash", "Late show!"],
      ["m2/caption", "Bloos nick it"],
    ]);
  });

  it("drops a caption that breaks the house style, and keeps the splash", () => {
    expect(words(pick({ splash: "Sunk!", caption: "Bloos sunk 2-5" }))).toEqual(
      [["m2/splash", "Sunk!"]],
    );
    expect(words(pick({ splash: "Sunk!", caption: " " }))).toHaveLength(1);
  });

  it.each([
    [
      "too long",
      pick({ splash: "x".repeat(MAX_SPLASH_LENGTH + 1), caption: "Hm" }),
    ],
    ["blank", pick({ splash: " ", caption: "Won it" })],
    ["a losing score first", pick({ splash: "Bloos 2-5!", caption: "Won it" })],
    [
      "with extra fields",
      pick({ splash: "Get in!", caption: "Won it", more: 1 }),
    ],
    [
      "about a Match outside the Session",
      pick({ matchId: "m3", splash: "Get in!", caption: "Won it" }),
    ],
    ["about no Match", { splash: "Get in!", caption: "Won it" }],
    ["plain text", "Get in!"],
    ["missing", undefined],
  ])("stores nothing when the splash is %s", (_, backPage) => {
    expect(words(backPage)).toEqual([]);
  });
});
