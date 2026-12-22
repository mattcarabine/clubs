/**
 * Compare (CLUBS-20): two Squad Members side by side as a tale of the
 * tape. Squad Member A is on the left in blue, B on the right in orange.
 *
 *   /compare?players=A,B&scope=together&job=defensive-midfield
 *
 * Recorded mode shows the headline stats, both rating runs on one chart and
 * Our Club's record, over every Match each played or only their Shared
 * Matches ("Played together"), both in one Job they have each done
 * (CLUBS-107) unless "All jobs" is picked.
 * Below them, "Rise and fall together?" (CLUBS-66) asks whether the two rate
 * well and badly in the same Matches, over every Shared Match.
 * EA totals mode shows the headline stats only: EA has no per-Match data.
 */
import { env } from "cloudflare:workers";
import { redirect, useSearchParams } from "react-router";

import {
  ChartFrame,
  ChartLegend,
  Chip,
  ChipGroup,
  ChoiceBars,
  EmptyState,
  FilterBar,
  JobFilter,
  LineChart,
  PageHeader,
  SERIES_COLORS,
  SectionHeading,
  SMALL_SAMPLE_NOTE,
  StatGrid,
  StatTile,
  TaleOfTheTape,
  type TapeRow,
} from "~/components";
import { getDb } from "~/db/client";
import { inJobWords } from "~/lib/domain";
import {
  formatCount,
  formatDecimal,
  formatPercentage,
  formatSigned,
  formatSignedDecimal,
  NO_VALUE,
} from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import {
  COMPARISON_SCOPE_LABEL,
  COMPARISON_SCOPES,
  type ComparedTotals,
  type ComparisonScope,
  canonicalComparisonParams,
  type EaSeasonTotals,
  getComparison,
  getEaComparison,
  isSmallSample,
  parseComparisonParams,
  parseStatsFilter,
  parseStatsSource,
  type RecordSummary,
  writeComparisonScope,
} from "~/stats";

import {
  EVENT_STATS,
  type EventStatId,
  formatEventStat,
  INFLUENCE,
} from "~/stats/event-stats";

import type { Route } from "./+types/route";
import { PlayerPlates } from "./player-plates";
import { RatingLink } from "./rating-link";

export function meta({ location }: Route.MetaArgs) {
  return pageMeta({
    title: "A Bloo Bloo — Compare",
    description: "Two squad members side by side: who does what better.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const comparison = parseComparisonParams(params);
  const db = getDb(env.DB);
  const filter = parseStatsFilter(params);
  const data =
    parseStatsSource(params) === "ea"
      ? {
          source: "ea" as const,
          ...(await getEaComparison(db, comparison)),
        }
      : {
          source: "recorded" as const,
          ...(await getComparison(db, filter, comparison)),
        };
  // A repeated or unknown ID leaves its side to the picker: drop it from the URL.
  const canonical = canonicalComparisonParams(
    params,
    comparison,
    data.players.map((p) => p.playerId),
  );
  if (canonical) throw redirect(`/compare?${canonical}`);
  return { ...data, filter, comparison };
}

type CompareData = Route.ComponentProps["loaderData"];
type CompareDataFor<Source> = Extract<CompareData, { source: Source }>;

/** Each Squad Member's colour, from the fixed series order: A blue, B orange. */
const SIDE_COLORS = [SERIES_COLORS[1], SERIES_COLORS[3]] as const;

export default function Compare({ loaderData }: Route.ComponentProps) {
  const { filter, source, members, players } = loaderData;
  const [a, b] = players;
  return (
    <>
      <PageHeader
        title="Compare"
        subtitle={
          a && b
            ? `${a.name} and ${b.name}, side by side`
            : "Two squad members, side by side"
        }
      />
      <FilterBar filter={filter} source={source} />
      <PlayerPlates
        members={members}
        players={players}
        formIndicators={
          loaderData.source === "recorded"
            ? loaderData.sides.map((s) => s.formIndicator)
            : undefined
        }
      />
      {!a ? (
        <EmptyState
          title="Pick two squad members"
          description="Choose a squad member above, then another to compare them with."
        />
      ) : (
        <>
          {!b && (
            <p className="mb-6 text-ink-soft text-sm">
              Pick a second squad member under "Compare to" to set them side by
              side.
            </p>
          )}
          {loaderData.source === "ea" ? (
            <EaComparison {...loaderData} />
          ) : (
            <RecordedComparison {...loaderData} />
          )}
        </>
      )}
    </>
  );
}

function names(data: CompareData): readonly [string, string | null] {
  return [data.players[0]?.name ?? "", data.players[1]?.name ?? null];
}

function RecordedComparison(data: CompareDataFor<"recorded">) {
  const { sides, shared, comparison, link, players, jobs, job } = data;
  const twoSides = sides.length === 2;
  const scope = twoSides ? comparison.scope : "all";
  const where = inJobWords(job);
  return (
    <>
      <JobFilter jobs={jobs} value={job} allowAll />
      {twoSides && jobs.length === 0 && (
        <p data-testid="no-shared-job" className="mb-6 text-ink-soft text-sm">
          They haven't done the same job in these matches, so this sets
          everything each did side by side.
        </p>
      )}
      {twoSides && <ScopeToggle scope={scope} />}
      {/* Side by side from `lg`: two long tables stacked are a long scroll. */}
      <div className="mb-10 grid grid-cols-1 gap-x-8 gap-y-10 lg:grid-cols-2">
        <section aria-label="Headline stats" className="min-w-0">
          <SectionHeading
            title="Headline stats"
            subtitle={
              scope === "together"
                ? `Only the ${formatCount(shared?.played ?? 0, "match", "matches")} they played together${where && `, and what each did${where}`}`
                : `Every match each played${where}`
            }
          />
          <TaleOfTheTape
            caption="Headline stats"
            names={names(data)}
            rows={recordedRows(sides)}
          />
        </section>
        {sides.some((s) => s.eventStats) && (
          <section aria-label="Influence" className="min-w-0">
            <SectionHeading
              title="Influence"
              subtitle="What each adds, then what each gives away. Most are per 90 minutes."
            />
            <TaleOfTheTape
              caption="Influence"
              names={names(data)}
              rows={influenceRows(sides)}
            />
          </section>
        )}
      </div>
      {sides.some((s) => s.choices) && (
        <section aria-label="Choices on the ball" className="mb-8">
          <SectionHeading
            title="Choices on the ball"
            subtitle="How EA judged each of their passes and shots"
          />
          <ChoiceBars
            label="Choices on the ball"
            groups={[
              {
                rows: sides.flatMap(({ choices }, i) =>
                  choices
                    ? [
                        {
                          id: players[i].playerId,
                          name: players[i].name,
                          mix: choices,
                        },
                      ]
                    : [],
                ),
              },
            ]}
          />
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <RatingChart data={data} />
        <section aria-label="Team record" className="min-w-0">
          {shared ? (
            <>
              <SectionHeading
                title="Team record"
                subtitle="Our results in the matches they played together"
              />
              <SharedRecord record={shared} />
            </>
          ) : (
            <>
              <SectionHeading
                title="Team record"
                subtitle={`Our results in the matches each played${where}`}
              />
              <TaleOfTheTape
                caption="Team record"
                names={names(data)}
                rows={recordRows(sides.map((s) => s.record))}
              />
            </>
          )}
        </section>
      </div>
      {link && players[1] && (
        <RatingLink link={link} names={[players[0].name, players[1].name]} />
      )}
    </>
  );
}

function EaComparison(data: CompareDataFor<"ea">) {
  return (
    <>
      <section aria-label="Headline stats" className="mb-6">
        <SectionHeading
          title="Headline stats"
          subtitle="EA's season totals, including matches from before this site started"
        />
        <TaleOfTheTape
          caption="Headline stats"
          names={names(data)}
          rows={eaRows(data.sides)}
        />
      </section>
      <p className="max-w-prose border-shale-700 border-l-2 pl-3 text-ink-muted text-sm">
        EA has no figures for single matches, so the rating chart, team record
        and "Played together" need our recorded matches.
      </p>
    </>
  );
}

/** "All matches" or "Played together" (`?scope=together`). */
function ScopeToggle({ scope }: { scope: ComparisonScope }) {
  const [, setSearchParams] = useSearchParams();
  return (
    <div className="mb-6">
      <ChipGroup label="Matches">
        {COMPARISON_SCOPES.map((option) => (
          <Chip
            key={option}
            pressed={scope === option}
            onClick={() =>
              setSearchParams(
                (params) => writeComparisonScope(params, option),
                { preventScrollReset: true },
              )
            }
          >
            {COMPARISON_SCOPE_LABEL[option]}
          </Chip>
        ))}
      </ChipGroup>
    </div>
  );
}

/** A pair of figures, one per side; B is null until there is a second Squad Member. */
function pair<T>(
  sides: readonly T[],
  pick: (side: T) => number | null,
): [number | null, number | null] {
  const value = (side: T | undefined) => (side ? pick(side) : null);
  return [value(sides[0]), value(sides[1])];
}

/** Whether each side's figures rest on a small sample of `matches`. */
function smallSamples<T>(
  sides: readonly T[],
  matches: (side: T) => number,
): [boolean, boolean] {
  const [a, b] = pair(sides, matches);
  return [a !== null && isSmallSample(a), b !== null && isSmallSample(b)];
}

/** The headline stats over Recorded Appearances; a side with none shows "–" throughout. */
function recordedRows(sides: readonly ComparedTotals[]): TapeRow[] {
  const smallSample = smallSamples(sides, (s) => s.totals.appearances);
  const stat = (
    label: string,
    pick: (side: ComparedTotals["totals"]) => number | null,
    format: (value: number) => string = String,
  ): TapeRow => ({
    label,
    values: pair(sides, (s) =>
      s.totals.appearances === 0 ? null : pick(s.totals),
    ),
    format,
    better: "higher",
    smallSample,
  });
  return [
    stat("Played", (t) => t.appearances),
    stat("Goals", (t) => t.goals),
    stat("Assists", (t) => t.assists),
    stat("Goals and assists", (t) => t.goalContributions),
    stat(
      "Goals and assists per 90",
      (t) => t.goalContributionsPer90,
      (v) => formatDecimal(v, 2),
    ),
    stat("Pass %", (t) => t.passPercentage, formatPercentage),
    stat("Tackle %", (t) => t.tacklePercentage, formatPercentage),
    stat("Average rating", (t) => t.averageRating, formatDecimal),
    {
      label: "Above team",
      values: pair(sides, (s) => s.aboveTeam.gap),
      format: formatSignedDecimal,
      better: "higher",
      smallSample: smallSamples(sides, (s) => s.aboveTeam.matches),
      bars: false,
    },
    // Consistency (CLUBS-74): a dash under 5 rated Appearances.
    {
      label: "Floor",
      values: pair(sides, (s) => s.consistency.floor),
      format: formatDecimal,
      better: "higher",
    },
    {
      label: "Spread",
      values: pair(sides, (s) => s.consistency.spread),
      format: (v) => formatDecimal(v, 2),
      better: "lower",
      bars: false,
    },
    stat("Man of the match", (t) => t.manOfTheMatch),
    stat("Form", (t) => t.form, formatDecimal),
  ];
}

/** Influence (CLUBS-86): the stats that add to a result (higher leads), then the ones that give it away (lower leads). */
function influenceRows(sides: readonly ComparedTotals[]): TapeRow[] {
  const smallSample = smallSamples(sides, (s) => s.totals.appearances);
  const row = (id: EventStatId, better: TapeRow["better"]): TapeRow => ({
    label: EVENT_STATS[id].label,
    values: pair(sides, (s) => s.eventStats?.[id] ?? null),
    format: (value) => formatEventStat(id, value),
    better,
    smallSample,
  });
  return [
    ...INFLUENCE.adds.map((id) => row(id, "higher")),
    ...INFLUENCE.costs.map((id) => row(id, "lower")),
  ];
}

/** EA's season totals: no per-90s or Form, since EA sends no minutes or per-Match ratings. */
function eaRows(sides: readonly (EaSeasonTotals | null)[]): TapeRow[] {
  const stat = (
    label: string,
    pick: (season: EaSeasonTotals) => number | null,
    format: (value: number) => string = String,
  ): TapeRow => ({
    label,
    values: pair(sides, (s) => (s ? pick(s) : null)),
    format,
    better: "higher",
  });
  return [
    stat("Games", (s) => s.gamesPlayed),
    stat("Goals", (s) => s.goals),
    stat("Assists", (s) => s.assists),
    stat("Goals and assists", (s) =>
      s.goals === null || s.assists === null ? null : s.goals + s.assists,
    ),
    stat("Pass %", (s) => s.passSuccessRate, formatPercentage),
    stat("Tackle %", (s) => s.tackleSuccessRate, formatPercentage),
    stat("Average rating", (s) => s.averageRating, formatDecimal),
    stat("Man of the match", (s) => s.manOfTheMatch),
    stat("Win %", (s) => s.winRate, formatPercentage),
  ];
}

/** Our Club's record in each side's Matches, as a tape. */
function recordRows(records: readonly RecordSummary[]): TapeRow[] {
  const smallSample = smallSamples(records, (r) => r.played);
  const row = (
    label: string,
    pick: (record: RecordSummary) => number | null,
    better: TapeRow["better"],
    format: (value: number) => string = String,
    bars = true,
  ): TapeRow => ({
    label,
    values: pair(records, (r) => (r.played === 0 ? null : pick(r))),
    format,
    better,
    smallSample,
    bars,
  });
  return [
    row("Played", (r) => r.played, null),
    row("Won", (r) => r.wins, "higher"),
    row("Drawn", (r) => r.draws, null),
    row("Lost", (r) => r.losses, "lower"),
    row(
      "Goal difference",
      (r) => r.goalDifference,
      "higher",
      formatSigned,
      false,
    ),
    row("Win %", (r) => r.winPercentage, "higher", formatPercentage),
  ];
}

/** Under "Played together", one record for the Shared Matches. */
function SharedRecord({ record }: { record: RecordSummary }) {
  const empty = record.played === 0;
  const figure = (
    value: number | null,
    format: (value: number) => string = String,
  ) => (empty || value === null ? NO_VALUE : format(value));
  return (
    <>
      <StatGrid>
        <StatTile label="Played" value={record.played} featured />
        <StatTile label="Won" value={figure(record.wins)} />
        <StatTile label="Drawn" value={figure(record.draws)} />
        <StatTile label="Lost" value={figure(record.losses)} />
        <StatTile
          label="Goal difference"
          value={figure(record.goalDifference, formatSigned)}
        />
        <StatTile
          label="Win %"
          value={figure(record.winPercentage, formatPercentage)}
        />
      </StatGrid>
      {isSmallSample(record.played) && (
        <p className="mt-2 text-ink-muted text-xs">{SMALL_SAMPLE_NOTE}</p>
      )}
    </>
  );
}

/** Both rating runs on one chart, by Appearance, each with its 5-Match average. */
function RatingChart({ data }: { data: CompareDataFor<"recorded"> }) {
  const runs = data.sides.map((side, i) => ({
    name: data.players[i].name,
    color: SIDE_COLORS[i],
    form: side.form,
  }));
  const length = Math.max(0, ...runs.map((r) => r.form.length));
  if (length === 0) {
    return (
      <EmptyState
        title="No ratings to chart"
        description="Neither of them played in these filters."
      />
    );
  }
  const series = runs.flatMap(({ name, color, form }, i) => {
    const values = (
      pick: (p: ComparedTotals["form"][number]) => number | null,
    ) => Array.from({ length }, (_, n) => (form[n] ? pick(form[n]) : null));
    return [
      {
        id: `rating-${i}`,
        label: `${name} rating`,
        color,
        values: values((p) => p.rating),
      },
      {
        id: `rolling-${i}`,
        label: `${name} last 5 average`,
        color,
        dashed: true,
        values: values((p) => p.ratingRolling),
      },
    ];
  });
  return (
    <ChartFrame
      title="Match rating"
      subtitle="Each match they played, oldest first. The dashed line is their average over the last five."
      legend={<ChartLegend entries={series} />}
    >
      <LineChart
        label="Match rating"
        labels={Array.from({ length }, (_, n) => `Match ${n + 1}`)}
        series={series}
        formatValue={formatDecimal}
        includeZero={false}
        height={260}
      />
    </ChartFrame>
  );
}
