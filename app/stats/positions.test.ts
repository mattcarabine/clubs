import { describe, expect, it } from "vitest";

import type { PositionGroup } from "~/lib/domain";

import {
  countedPosition,
  inMainPosition,
  inPosition,
  MAIN_POSITION_WINDOW,
  mainPosition,
  mainPositions,
} from "./positions";

const apps = (...groups: (PositionGroup | null)[]) =>
  groups.map((positionGroup, id) => ({ id, positionGroup }));

const run = (group: PositionGroup, length: number) =>
  Array<PositionGroup>(length).fill(group);

describe("mainPosition", () => {
  it("is the group with the most of a few Appearances", () => {
    expect(
      mainPosition(
        apps("Forward", "Midfielder", "Midfielder", "Forward", "Midfielder"),
      ),
    ).toBe("Midfielder");
  });

  it("gives a tie to the group played most recently", () => {
    expect(mainPosition(apps("Forward", "Midfielder"))).toBe("Midfielder");
    expect(
      mainPosition(apps("Midfielder", "Forward", "Forward", "Midfielder")),
    ).toBe("Midfielder");
  });

  it("ignores Appearances with no position", () => {
    expect(mainPosition(apps(null, null, "Defender"))).toBe("Defender");
    expect(mainPosition(apps(null))).toBeNull();
    expect(mainPosition([])).toBeNull();
  });

  it("follows a change of position: only the latest 10 Appearances decide it (CLUBS-104)", () => {
    expect(MAIN_POSITION_WINDOW).toBe(10);
    // 96 as a forward, then 6 in midfield: midfield has most of the last 10.
    expect(
      mainPosition(apps(...run("Forward", 96), ...run("Midfielder", 6))),
    ).toBe("Midfielder");
    // 5 of the last 10 each: the one played most recently.
    expect(
      mainPosition(apps(...run("Forward", 96), ...run("Midfielder", 5))),
    ).toBe("Midfielder");
    // 4 in midfield is filling in: still a forward.
    expect(
      mainPosition(apps(...run("Forward", 96), ...run("Midfielder", 4))),
    ).toBe("Forward");
  });

  it("is not moved by one Match elsewhere", () => {
    expect(mainPosition(apps(...run("Midfielder", 30), "Forward"))).toBe(
      "Midfielder",
    );
  });

  it("gives Appearances with no position no place among the latest 10", () => {
    expect(
      mainPosition(
        apps(
          ...run("Forward", 4),
          ...run("Midfielder", 6),
          ...Array<null>(10).fill(null),
        ),
      ),
    ).toBe("Midfielder");
  });
});

describe("mainPositions", () => {
  it("finds each Squad Member's own", () => {
    const rows = [
      { playerId: "a", positionGroup: "Forward" as const },
      { playerId: "b", positionGroup: "Midfielder" as const },
      { playerId: "a", positionGroup: "Midfielder" as const },
      { playerId: "c", positionGroup: null },
    ];
    expect([...mainPositions(rows)]).toEqual([
      ["a", "Midfielder"],
      ["b", "Midfielder"],
      ["c", null],
    ]);
  });
});

describe("countedPosition", () => {
  const rows = apps("Forward", "Forward", "Midfielder", "Midfielder", null);

  it("is the Main Position with main position only on", () => {
    expect(countedPosition(rows, true)).toBe("Midfielder");
  });

  it("is a picked position they have played", () => {
    expect(countedPosition(rows, true, "Forward")).toBe("Forward");
  });

  it("falls back to the Main Position for one they never played", () => {
    expect(countedPosition(rows, true, "Goalkeeper")).toBe("Midfielder");
  });

  it("is null when every position counts, or none is known", () => {
    expect(countedPosition(rows, false)).toBeNull();
    expect(countedPosition(rows, false, "Forward")).toBeNull();
    expect(countedPosition(apps(null), true)).toBeNull();
  });
});

describe("inPosition", () => {
  const rows = apps("Midfielder", "Forward", null);

  it("keeps one Position Group's Appearances, or all for null", () => {
    expect(inPosition(rows, "Forward").map((r) => r.id)).toEqual([1]);
    expect(inPosition(rows, null)).toEqual(rows);
  });
});

describe("inMainPosition", () => {
  const rows = apps("Midfielder", "Forward", "Midfielder", null);

  it("keeps only the Main Position's Appearances when on", () => {
    expect(inMainPosition(rows, true).map((r) => r.id)).toEqual([0, 2]);
  });

  it("keeps everything when off", () => {
    expect(inMainPosition(rows, false)).toEqual(rows);
  });

  it("keeps everything when no Appearance has a position", () => {
    const unknown = apps(null, null);
    expect(inMainPosition(unknown, true)).toEqual(unknown);
  });
});
