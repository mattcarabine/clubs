import { POSITION_GROUP_ABBR, type PositionGroup } from "~/lib/domain";

type PlayerNameProps = {
  name: string;
  /** Shown as an abbreviation beside the name, from `sm` up, so a pinned table column stays narrow on phones. */
  positionGroup?: PositionGroup;
  /** Mutes the name and labels it, for Former Squad Members in all-time views. */
  former?: boolean;
};

/** A Squad Member in a list: their name, and their Position Group if it helps. EA has no player images, so there is no avatar. */
export function PlayerName({
  name,
  positionGroup,
  former = false,
}: PlayerNameProps) {
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-baseline gap-2 ${former ? "text-ink-soft" : "text-ink"}`}
    >
      <span className="min-w-0 truncate font-semibold">{name}</span>
      {positionGroup && (
        <abbr
          title={positionGroup}
          className="hidden text-ink-muted text-xs no-underline sm:inline"
        >
          {POSITION_GROUP_ABBR[positionGroup]}
        </abbr>
      )}
      {former && (
        <span className="font-normal text-ink-muted text-xs">Former</span>
      )}
    </span>
  );
}
