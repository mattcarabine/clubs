import { describe, expect, it } from "vitest";

import {
  afterFirstSentence,
  capitalise,
  clampText,
  errorMessage,
  firstSentence,
  fromSentence,
  openingSentences,
  paragraphs,
  restOfText,
  uncapitalise,
} from "./text";

describe("capitalise", () => {
  it("upper-cases the first letter only", () => {
    expect(capitalise("goals per 90")).toBe("Goals per 90");
  });
});

describe("uncapitalise", () => {
  it("lower-cases the first letter only", () => {
    expect(uncapitalise("They quit EA")).toBe("they quit EA");
  });
});

describe("errorMessage", () => {
  it("reads an Error's message and stringifies anything else", () => {
    expect(errorMessage(new Error("Timed out"))).toBe("Timed out");
    expect(errorMessage("plain")).toBe("plain");
  });
});

describe("paragraphs", () => {
  it("splits at blank lines and folds single line breaks", () => {
    expect(paragraphs("One\ntwo.\n\n  \nThree.\r\n\r\nFour.")).toEqual([
      "One two.",
      "Three.",
      "Four.",
    ]);
  });

  it("gives nothing for blank text", () => {
    expect(paragraphs(" \n\n ")).toEqual([]);
  });
});

describe("firstSentence", () => {
  it("keeps the first sentence and its end mark", () => {
    expect(firstSentence("A late collapse. Then a rally!")).toBe(
      "A late collapse.",
    );
    expect(firstSentence("What a night! Kab scored twice.")).toBe(
      "What a night!",
    );
  });

  it("does not split on a decimal point", () => {
    expect(firstSentence("Rated 8.5 all night? Yes. Again.")).toBe(
      "Rated 8.5 all night?",
    );
  });

  it("returns the whole text, trimmed, when it has no end mark", () => {
    expect(firstSentence("  A run of five wins  ")).toBe("A run of five wins");
  });

  it("stops at the first paragraph", () => {
    expect(firstSentence("No full stop here\n\nSecond.")).toBe(
      "No full stop here",
    );
  });
});

describe("afterFirstSentence", () => {
  it("gives the rest of the first paragraph", () => {
    expect(
      afterFirstSentence("A split night. Kab scored. He left.\n\nThe end."),
    ).toBe("Kab scored. He left.");
  });

  it("moves to the second paragraph when the first is one sentence", () => {
    expect(afterFirstSentence("A split night.\n\nKab scored.\n\nEnd.")).toBe(
      "Kab scored.",
    );
  });

  it("is empty when there is nothing more", () => {
    expect(afterFirstSentence("A split night.")).toBe("");
    expect(afterFirstSentence("")).toBe("");
  });
});

describe("restOfText", () => {
  it("keeps every paragraph after the first sentence", () => {
    expect(restOfText("A split night. Kab scored.\n\nThe end.")).toBe(
      "Kab scored.\n\nThe end.",
    );
    expect(restOfText("A split night.\n\nKab scored.")).toBe("Kab scored.");
  });

  it("is empty when there is nothing more", () => {
    expect(restOfText("A split night.")).toBe("");
    expect(restOfText("")).toBe("");
  });
});

describe("clampText", () => {
  it("leaves text that fits alone", () => {
    expect(clampText("Five wins", 9)).toBe("Five wins");
  });

  it("cuts at the last whole word and adds an ellipsis", () => {
    const clamped = clampText("Playoff · Sat 17 Oct · Loss", 20);
    expect(clamped).toBe("Playoff · Sat 17…");
    expect(clamped.length).toBeLessThanOrEqual(20);
  });

  it("cuts a single long word mid-word", () => {
    expect(clampText("Supercalifragilistic", 6)).toBe("Super…");
  });
});

describe("openingSentences", () => {
  it("takes the whole sentences that fit, from the first paragraph only", () => {
    const text = "One two. Three four! Five six?\n\nSeven.";
    expect(openingSentences(text, 20)).toBe("One two. Three four!");
    expect(openingSentences(text, 200)).toBe("One two. Three four! Five six?");
  });

  it("always has one, and never stops at a decimal point", () => {
    expect(openingSentences("He scored 2.50 a game. More.", 5)).toBe(
      "He scored 2.50 a game.",
    );
    expect(openingSentences("No full stop")).toBe("No full stop");
    expect(openingSentences("")).toBe("");
  });
});

describe("fromSentence", () => {
  const next = /next week/i;
  it("runs from the matching sentence to the end of its paragraph", () => {
    expect(
      fromSentence("Good.\n\nHe shot 1.96. Next week: press. Run.", next),
    ).toBe("Next week: press. Run.");
  });

  it("is the last paragraph when nothing matches", () => {
    expect(fromSentence("Good.\n\nKeep going. Shoot.", next)).toBe(
      "Keep going. Shoot.",
    );
    expect(fromSentence("", next)).toBe("");
  });
});
