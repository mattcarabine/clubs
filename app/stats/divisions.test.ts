import { describe, expect, it } from "vitest";

import { divisionName, toDivisionNumber } from "./divisions";

describe("toDivisionNumber", () => {
  it("takes EA's 1 to 6 and nothing else", () => {
    expect([1, 6].map(toDivisionNumber)).toEqual([1, 6]);
    expect([0, 7, 2.5, null].map(toDivisionNumber)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});

describe("divisionName", () => {
  it("counts down from Elite to Division 5", () => {
    expect(divisionName(1)).toBe("Elite");
    expect(divisionName(2)).toBe("Division 1");
    expect(divisionName(6)).toBe("Division 5");
  });
});
