import type { PositionGroup } from "~/lib/domain";

import { Chip, ChipGroup } from "./chip";

/** Every position together, the picker's last chip. */
export const ALL_POSITIONS = "all";

export type PositionPick = PositionGroup | typeof ALL_POSITIONS;

type PositionPickerProps = {
  /**
   * The Position Groups this Squad Member played in the filtered Matches,
   * their Main Position first.
   */
  positions: readonly PositionGroup[];
  /** The one whose Appearances the page counts, or every position. */
  value: PositionPick;
  onChange: (next: PositionPick) => void;
};

/**
 * A profile's position chips (CLUBS-104): one per Position Group the Squad
 * Member has played, where they play now first, then "All positions". One is
 * always pressed. Presentational: the FilterBar wires it to `?positions=`.
 */
export function PositionPicker({
  positions,
  value,
  onChange,
}: PositionPickerProps) {
  return (
    <ChipGroup label="Position">
      {positions.map((position, i) => (
        <Chip
          key={position}
          pressed={value === position}
          title={
            i === 0
              ? `Their matches as a ${position.toLowerCase()}, where they play now`
              : `Their matches as a ${position.toLowerCase()}`
          }
          onClick={() => onChange(position)}
        >
          {position}
        </Chip>
      ))}
      <Chip
        pressed={value === ALL_POSITIONS}
        title="Every match, whatever position they played"
        onClick={() => onChange(ALL_POSITIONS)}
      >
        All positions
      </Chip>
    </ChipGroup>
  );
}
