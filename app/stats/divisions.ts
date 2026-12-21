/**
 * The Clubs League's Divisions as EA numbers them. Client-safe: no queries.
 */

/** EA's `currentDivision`: 1 is Elite, 2 is Division 1, ... 6 is Division 5. */
export type DivisionNumber = 1 | 2 | 3 | 4 | 5 | 6;

/** EA's `currentDivision` as a Division number, or null when it isn't one. */
export function toDivisionNumber(value: number | null): DivisionNumber | null {
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 6
    ? (value as DivisionNumber)
    : null;
}

/** "Division 4", "Elite". */
export function divisionName(division: DivisionNumber): string {
  return division === 1 ? "Elite" : `Division ${division - 1}`;
}
