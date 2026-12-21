import { describe, expect, it } from "vitest";

import { MAX_PARAGRAPH_LENGTH, playerSummaryWriteups } from "./player-summary";

const JOBS = ["defensive-midfield", "forward"] as const;

function summary(job: string, paragraphs: unknown[] = ["Plays."]) {
  return { job, paragraphs };
}

describe("playerSummaryWriteups", () => {
  it("stores one write-up per Job, its paragraphs joined", () => {
    expect(
      playerSummaryWriteups(
        {
          summaries: [
            summary("defensive-midfield", [
              "Wins  the ball\nhigh.",
              "Gives it away.",
            ]),
            summary("forward"),
          ],
        },
        "7",
        JOBS,
      ),
    ).toEqual([
      {
        kind: "player-summary",
        subjectKey: "7/defensive-midfield",
        text: "Wins the ball high.\n\nGives it away.",
      },
      { kind: "player-summary", subjectKey: "7/forward", text: "Plays." },
    ]);
  });

  const forward = summary("forward");
  it.each([
    ["a missing Job", { summaries: [forward] }],
    [
      "a Job not in the input",
      {
        summaries: [summary("defensive-midfield"), forward, summary("defence")],
      },
    ],
    ["a Job twice", { summaries: [forward, forward] }],
    [
      "no paragraphs",
      { summaries: [summary("defensive-midfield", []), forward] },
    ],
    [
      "four paragraphs",
      {
        summaries: [
          summary("defensive-midfield", ["a", "b", "c", "d"]),
          forward,
        ],
      },
    ],
    [
      "an empty paragraph",
      { summaries: [summary("defensive-midfield", ["a", " "]), forward] },
    ],
    [
      "a non-text paragraph",
      { summaries: [summary("defensive-midfield", ["a", 3]), forward] },
    ],
    [
      "a paragraph too long",
      {
        summaries: [
          summary("defensive-midfield", ["a".repeat(MAX_PARAGRAPH_LENGTH + 1)]),
          forward,
        ],
      },
    ],
    ["an extra field", { summaries: [], title: "b" }],
    ["plain text", "a"],
  ])("stores nothing for %s", (_, output) => {
    expect(playerSummaryWriteups(output, "7", JOBS)).toEqual([]);
  });
});
