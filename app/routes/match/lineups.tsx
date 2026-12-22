/**
 * "Line-ups": who played for each club, by Position Group, with the basics or
 * the detail from their Match Events (CLUBS-86).
 */
import { useState } from "react";
import { Link } from "react-router";

import {
  Chip,
  LINKED_ROW,
  LINKED_ROW_HEADER,
  ROW_HEADER_LINK,
  SectionHeading,
  Tag,
  useRowLink,
} from "~/components";
import type { PositionGroup } from "~/lib/domain";
import { formatDecimal, NO_VALUE } from "~/lib/number-format";
import { playerPath } from "~/lib/paths";
import type { MatchAppearance } from "~/stats";
import { isPlayedAppearance } from "~/stats/counted";
import { groupBy } from "~/stats/summaries";

import { DETAIL_STATS } from "./match-stats";

export function Lineups({
  names,
  ours,
  theirs,
}: {
  /** Our Club's name, then the Opponent's. */
  names: readonly [string, string];
  ours: readonly MatchAppearance[];
  theirs: readonly MatchAppearance[];
}) {
  const [chosen, setChosen] = useState<LineupView>("basics");
  const appearances = [...ours, ...theirs];
  const hasDetail = appearances.some((a) => a.detail);
  const hasQuitter = appearances.some((a) => !isPlayedAppearance(a));
  // A Match without detail has no chips to switch back with.
  const view = hasDetail ? chosen : "basics";
  return (
    <section aria-label="Line-ups">
      <SectionHeading
        title="Line-ups"
        subtitle={
          hasQuitter
            ? "Best rated first. EA wipes the basic stats of anyone who rage quit."
            : "Best rated first."
        }
        aside={
          hasDetail && (
            <fieldset>
              <legend className="sr-only">Line-up stats to show</legend>
              <div className="flex gap-1">
                {LINEUP_VIEWS.map(({ id, label }) => (
                  <Chip
                    key={id}
                    pressed={view === id}
                    onClick={() => setChosen(id)}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </fieldset>
          )
        }
      />
      <div className="flex flex-col gap-6">
        <Lineup name={names[0]} appearances={ours} view={view} />
        <Lineup name={names[1]} appearances={theirs} view={view} />
      </div>
      {view === "detail" && (
        <p className="mt-3 text-ink-muted text-sm">
          {DETAIL_STATS.map(
            ({ abbr, label }) => `${abbr}: ${label.toLowerCase()}`,
          ).join(", ")}
          .
        </p>
      )}
    </section>
  );
}

const POSITION_ORDER: readonly (PositionGroup | null)[] = [
  "Goalkeeper",
  "Defender",
  "Midfielder",
  "Forward",
  null,
];

const POSITION_HEADING: Record<PositionGroup, string> = {
  Goalkeeper: "Goalkeepers",
  Defender: "Defenders",
  Midfielder: "Midfielders",
  Forward: "Forwards",
};

type LineupView = "basics" | "detail";

const LINEUP_VIEWS: readonly { id: LineupView; label: string }[] = [
  { id: "basics", label: "Basics" },
  { id: "detail", label: "Detail" },
];

type LineupColumn = {
  abbr: string;
  title: string;
  cell: (a: MatchAppearance) => string | number;
  emphasis?: boolean;
  /** Shown for a player who rage quit, whose other stats EA zeroes. */
  keptOnQuit?: boolean;
};

/** Leads both views, so it stays in view on a phone without scrolling the table. */
const RATING_COLUMN: LineupColumn = {
  abbr: "Rtg",
  title: "Rating",
  cell: (a) => formatDecimal(a.rating),
  emphasis: true,
};

/** The "Detail" view of a line-up: what each player did beyond the basics. */
const DETAIL_COLUMNS: LineupColumn[] = [
  RATING_COLUMN,
  ...DETAIL_STATS.map(
    ({ abbr, label, pick }): LineupColumn => ({
      abbr,
      title: label,
      // EA keeps a rage quitter's detail, so it shows; a dash when EA sent none.
      cell: (a) => (a.detail ? pick(a.detail) : NO_VALUE),
      keptOnQuit: true,
    }),
  ),
];

/** The "Basics" view: EA's named stats. */
const BASIC_COLUMNS: LineupColumn[] = [
  RATING_COLUMN,
  { abbr: "G", title: "Goals", cell: (a) => a.goals },
  { abbr: "A", title: "Assists", cell: (a) => a.assists },
  { abbr: "Sh", title: "Shots", cell: (a) => a.shots },
  {
    abbr: "Pas",
    title: "Passes completed of attempted",
    cell: (a) => `${a.passesMade}/${a.passAttempts}`,
  },
  { abbr: "Tkl", title: "Tackles", cell: (a) => a.tacklesMade },
  { abbr: "Sv", title: "Saves", cell: (a) => a.saves },
];

function Lineup({
  name,
  appearances,
  view,
}: {
  name: string;
  appearances: readonly MatchAppearance[];
  view: LineupView;
}) {
  const columns = view === "detail" ? DETAIL_COLUMNS : BASIC_COLUMNS;
  const groups = groupBy(
    [...appearances].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1)),
    (a) => a.positionGroup,
  );
  const columnCount = columns.length + 1;

  return (
    <div className="min-w-0">
      <h3 className="mb-2 font-bold text-lg">{name}</h3>
      {appearances.length === 0 ? (
        <p className="text-base text-ink-soft">
          EA sent no player stats for this side.
        </p>
      ) : (
        <section
          className="overflow-x-auto bg-shale-900"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region
          tabIndex={0}
          aria-label={`${name} line-up`}
        >
          <table className="w-full border-separate border-spacing-0 text-sm tabular">
            <caption className="sr-only">{`${name} line-up`}</caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 border-shale-700 border-b bg-shale-800 px-3 py-2 text-left font-semibold text-ink-soft"
                >
                  Player
                </th>
                {columns.map((c) => (
                  <th
                    key={c.abbr}
                    scope="col"
                    className="border-shale-700 border-b bg-shale-800 px-2.5 py-2 text-right font-semibold text-ink-soft"
                  >
                    <abbr title={c.title} className="no-underline">
                      {c.abbr}
                    </abbr>
                  </th>
                ))}
              </tr>
            </thead>
            {POSITION_ORDER.filter((group) => groups.has(group)).map(
              (group) => (
                <tbody key={group ?? "unknown"}>
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={columnCount}
                      className="border-shale-700 border-b bg-shale-950/40 px-3 pt-3 pb-1 text-left font-medium text-ink-muted"
                    >
                      {group ? POSITION_HEADING[group] : "Position unknown"}
                    </th>
                  </tr>
                  {groups.get(group)?.map((a) => (
                    <LineupRow
                      key={a.playerId}
                      appearance={a}
                      columns={columns}
                    />
                  ))}
                </tbody>
              ),
            )}
          </table>
        </section>
      )}
    </div>
  );
}

function LineupRow({
  appearance: a,
  columns,
}: {
  appearance: MatchAppearance;
  columns: readonly LineupColumn[];
}) {
  const rowLink = useRowLink();
  // Our Squad Members' rows link to their profiles; Opponents' players have none.
  const href = a.isOurClub ? playerPath(a.playerId) : undefined;
  // EA keeps nothing but zeroes for a player who rage quit, so show none.
  const quit = !isPlayedAppearance(a);
  const sentOff = a.redCards > 0;
  const yellows = a.detail?.yellowCards ?? 0;
  const cell =
    "whitespace-nowrap border-shale-700 border-b px-2.5 py-2.5 text-right group-hover:bg-shale-800";
  return (
    <tr className={href ? LINKED_ROW : "group"} onClick={rowLink(href)}>
      <th
        scope="row"
        className={`sticky left-0 z-10 whitespace-nowrap border-shale-700 border-b bg-shale-900 px-3 py-2.5 text-left font-semibold text-ink shadow-[1px_0_0_var(--color-shale-700)] group-hover:bg-shale-800 ${href ? LINKED_ROW_HEADER : ""}`}
      >
        {/* On phones a tag goes under the name, so it never widens the pinned column. */}
        <span
          className={`flex gap-2 ${quit || a.manOfTheMatch ? "flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2" : "items-center"}`}
        >
          {href ? (
            <Link to={href} className={ROW_HEADER_LINK}>
              {a.name}
            </Link>
          ) : (
            <span>{a.name}</span>
          )}
          {a.manOfTheMatch && <Tag>Man of the match</Tag>}
          {yellows > 0 && <YellowCards count={yellows} />}
          {sentOff && <RedCardIcon />}
          {quit && <Tag tone="warning">Rage quit</Tag>}
        </span>
      </th>
      {columns.map((c) => (
        <td
          key={c.abbr}
          className={`${cell} ${c.emphasis ? "font-bold text-ink" : "text-ink-soft"}`}
        >
          {quit && !c.keptOnQuit ? NO_VALUE : c.cell(a)}
        </td>
      ))}
    </tr>
  );
}

/** One or two small yellow cards, named for screen readers. */
function YellowCards({ count }: { count: number }) {
  const label = count > 1 ? `${count} yellow cards` : "Yellow card";
  return (
    <span role="img" aria-label={label} title={label} className="flex gap-0.5">
      {Array.from({ length: count }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: identical cards
          key={i}
          className="inline-block h-4 w-3 shrink-0 -rotate-6 rounded-[2px] bg-booking"
        />
      ))}
    </span>
  );
}

/** A small upright red card, tilted as if shown by the referee; named for screen readers. */
function RedCardIcon() {
  return (
    <span
      role="img"
      aria-label="Red card"
      title="Sent off"
      className="inline-block h-4 w-3 shrink-0 rotate-6 rounded-[2px] bg-loss"
    />
  );
}
