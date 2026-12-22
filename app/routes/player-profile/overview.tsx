import { Link } from "react-router";

import type { JobWriteup, Writeup } from "~/ai/writeups";
import {
  Disclosure,
  EmptyState,
  LondonTime,
  MoreLink,
  SectionHeading,
  SmallSampleTag,
  type VersusBar,
  VersusBars,
  type VersusRow,
} from "~/components";
import { inJobWords, JOB_WORDS, type Job } from "~/lib/domain";
import {
  formatCount,
  formatDecimal,
  formatPercentage,
  NO_VALUE,
} from "~/lib/number-format";
import { matchPath } from "~/lib/paths";
import { openingSentences, paragraphs } from "~/lib/text";
import type { FormPoint, PlayerProfile } from "~/stats";
import {
  bestFirst,
  costliestFirst,
  type EventStatId,
  type EventStatLine,
  INFLUENCE,
  type MoverSide,
  type PlayerEventProfile,
  type ResultMover,
  type ResultMovers,
} from "~/stats/event-stats";

import { COACHING_SIGN_OFF, coachingFocus, weekLabel } from "./coaching-notes";
import { statRows, type Versus, yardstickNote } from "./figures";
import { JobTable } from "./job-table";
import { NoMatches } from "./no-matches";

/** How many of a list the overview shows before the rest is folded away. */
const SHOWN = 3;

/** How many of their latest matches the overview draws. */
const LATEST_MATCHES = 10;

type JobSummary = Writeup & { job: Job };

type OverviewProps = {
  profile: PlayerProfile;
  versus: Versus;
  /** The summary of the job counted, once written. */
  summary: JobSummary | null;
  /** The filters leave matches out, which the summary ignores. */
  filtered: boolean;
  /** The latest week's notes, once written. */
  note: JobWriteup | null;
  /** The search params of the tabs the overview leads to. */
  links: { matches: string; coaching: string };
};

/**
 * A profile's first tab (CLUBS-115): who they are in a couple of sentences,
 * what they add and give away, when we win, their latest matches and what to
 * work on. Everything else is behind the other tabs.
 */
export function Overview({
  profile,
  versus,
  summary,
  filtered,
  note,
  links,
}: OverviewProps) {
  const { jobs } = profile;
  return (
    <div className="grid gap-x-18 gap-y-14 lg:grid-cols-2">
      {summary && (
        <Summary summary={summary} name={versus.name} filtered={filtered} />
      )}
      <Figures
        profile={profile}
        versus={versus}
        matchesSearch={links.matches}
      />
      {note && (
        <section
          aria-label="Latest coaching"
          className="bg-shale-900 p-5 sm:p-8 lg:col-span-2"
        >
          <h2 className="font-bold text-2xl leading-tight">
            Latest from {COACHING_SIGN_OFF}
          </h2>
          <p className="mt-1 mb-3 text-base text-ink-muted">
            {weekLabel(note.jobSubjectKey)}, every job together.
            {filtered && " The filters don't change this."}
          </p>
          <p className="wrap-anywhere max-w-[62ch] text-ink-soft text-lg leading-relaxed">
            {coachingFocus(note.text)}
          </p>
          <MoreLink to={{ search: links.coaching }} className="mt-3">
            Read their coaching notes
          </MoreLink>
        </section>
      )}
      {/* With one job, the tabs already say all of this. */}
      {jobs.length > 1 && (
        <Disclosure
          label="See their jobs side by side"
          className="min-w-0 lg:col-span-2"
        >
          <p className="mb-3 text-base text-ink-muted">
            Each figure is set against a typical opponent doing the same job.
            Most are per 90 minutes.
          </p>
          <JobTable jobs={jobs} />
        </Disclosure>
      )}
    </div>
  );
}

/** What they add, give away and win with, then their latest matches, in the job counted. */
function Figures({
  profile: { events, form, countedJob, totals },
  versus,
  matchesSearch,
}: {
  profile: PlayerProfile;
  versus: Versus;
  matchesSearch: string;
}) {
  if (form.length === 0) {
    return (
      <div className="lg:col-span-2">
        <NoMatches />
      </div>
    );
  }
  return (
    <>
      {events ? (
        <>
          <Ranked
            title="What they add"
            better="More is better."
            more="More of what they add"
            versus={versus}
            events={events}
            ids={INFLUENCE.adds}
            order={bestFirst}
          />
          <Ranked
            title="What they give away"
            better="Less is better."
            more="More of what they give away"
            versus={versus}
            events={events}
            ids={INFLUENCE.costs}
            order={costliestFirst}
          />
          <WhenWeWin movers={events.movers} />
        </>
      ) : (
        <div className="lg:col-span-2">
          <EmptyState
            title="No detailed stats in these matches"
            description="EA sent none of the detail behind what they add and give away for these matches."
          />
        </div>
      )}
      <LatestMatches
        form={form}
        usual={totals.averageRating}
        job={countedJob}
        moreSearch={matchesSearch}
      />
    </>
  );
}

/**
 * How they do the job counted, in words (CLUBS-94): the opening, with the
 * rest folded away. From every recorded Match, whatever the filters.
 */
function Summary({
  summary: { job, text, writtenAt },
  name,
  filtered,
}: {
  summary: JobSummary;
  name: string;
  filtered: boolean;
}) {
  const opening = openingSentences(text);
  const [first = "", ...rest] = paragraphs(text);
  const others = [first.slice(opening.length).trim(), ...rest].filter(Boolean);
  return (
    <section
      aria-label="Player summary"
      className="wrap-anywhere max-w-[46rem] lg:col-span-2"
    >
      <p className="font-medium text-[1.375rem] leading-snug sm:text-[1.625rem] sm:leading-[1.4]">
        {opening}
      </p>
      {filtered && (
        <p className="mt-2 text-base text-ink-muted">
          From every match on record. The filters don't change this.
        </p>
      )}
      {others.length > 0 && (
        <Disclosure label="Read the full summary" className="mt-3">
          <div className="space-y-3 text-ink-soft leading-relaxed">
            {others.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <p className="mt-3 text-ink-muted text-sm">
            How {name} plays {JOB_WORDS[job].where}, from every match on record.
            Filed <LondonTime date={writtenAt} format="moment" />
          </p>
        </Disclosure>
      )}
    </section>
  );
}

/** The first few rows, then the rest folded away under `more`. */
function FoldedBars({
  label,
  more,
  rows,
  max,
}: {
  label: string;
  more: string;
  rows: readonly VersusRow[];
  max?: number;
}) {
  return (
    <>
      <VersusBars label={label} rows={rows.slice(0, SHOWN)} max={max} />
      {rows.length > SHOWN && (
        <Disclosure label={more} className="mt-2">
          <VersusBars label={more} rows={rows.slice(SHOWN)} max={max} />
        </Disclosure>
      )}
    </>
  );
}

/** Some of their stats beside a typical opponent's, in the order that tells most. */
function Ranked({
  title,
  better,
  more,
  versus,
  events,
  ids,
  order,
}: {
  title: string;
  /** Which way is good: "More is better." */
  better: string;
  /** The label of what is folded away. */
  more: string;
  versus: Versus;
  events: PlayerEventProfile;
  ids: readonly EventStatId[];
  order: (lines: readonly EventStatLine[]) => EventStatLine[];
}) {
  const ranked = order(ids.map((id) => events.lines[id])).map(({ id }) => id);
  return (
    <section aria-label={title} className="min-w-0">
      <SectionHeading
        title={title}
        subtitle={`${yardstickNote(versus)} ${better}`}
      />
      <FoldedBars
        label={title}
        more={more}
        rows={statRows(versus, events, ranked)}
      />
    </section>
  );
}

/** How often we won when they did more of something and when they did less (CLUBS-85), the biggest gap first. */
function WhenWeWin({ movers }: { movers: ResultMovers }) {
  const rows = [...movers.up, ...movers.down]
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
    .map(moverRow);
  return (
    <section aria-label="When we win" className="min-w-0">
      <SectionHeading
        title="When we win"
        subtitle={`How often we won, over ${formatCount(movers.matches, "match", "matches")}. A pattern, not proof. Rage quits are left out.`}
      />
      {rows.length === 0 ? (
        <EmptyState
          title="No clear pattern yet"
          description="Nothing they do more or less of goes with a clear change in how often we win. More matches may show one."
        />
      ) : (
        <FoldedBars
          label="When we win"
          more="More on when we win"
          rows={rows}
          max={100}
        />
      )}
    </section>
  );
}

/** Green is the side we won more on. */
function moverRow({
  id,
  label,
  more,
  fewer,
  gap,
  smallSample,
}: ResultMover): VersusRow {
  const bar = (label: string, side: MoverSide, ahead: boolean): VersusBar => ({
    label,
    value: side.winPercentage,
    text: formatPercentage(side.winPercentage),
    note: `of ${side.played}`,
    tone: ahead ? "good" : "other",
  });
  return {
    id,
    title: label,
    aside: smallSample && <SmallSampleTag />,
    bars: [
      bar("When they do", more, gap > 0),
      bar("When they don't", fewer, gap < 0),
    ],
  };
}

/** Their latest matches as columns of match rating, green at their usual or better. */
function LatestMatches({
  form,
  usual,
  job,
  moreSearch,
}: {
  form: readonly FormPoint[];
  usual: number | null;
  job: Job | null;
  moreSearch: string;
}) {
  const latest = form.slice(-LATEST_MATCHES);
  const usualShown = formatDecimal(usual);
  const where = inJobWords(job);
  // Judged on the figures shown, so a column never disagrees with its label.
  const isGood = (rating: number) =>
    usual !== null && Number(rating.toFixed(1)) >= Number(usual.toFixed(1));
  return (
    <section aria-label="Latest matches" className="min-w-0">
      <SectionHeading
        title={
          latest.length === 1 ? "Last match" : `Last ${latest.length} matches`
        }
        subtitle={
          usual === null
            ? "Match rating. EA rated none of these."
            : `Match rating. Green is ${usualShown} or better, their usual${where}.`
        }
      />
      <ol className="flex h-52 items-end gap-1.5 border-shale-600 border-b sm:gap-3">
        {latest.map(({ matchId, playedAt, rating }) => (
          <li key={matchId} className="h-full min-w-0 max-w-16 flex-1">
            <Link
              to={matchPath(matchId)}
              className="group flex h-full flex-col justify-end text-center font-semibold text-sm tabular sm:text-base"
            >
              <span className="sr-only">
                <LondonTime date={playedAt} format="moment" />, rated{" "}
              </span>
              <span className="group-hover:underline">
                {rating === null ? NO_VALUE : formatDecimal(rating)}
              </span>
              {rating !== null && (
                <span
                  aria-hidden
                  data-usual={isGood(rating) ? "met" : "missed"}
                  className={`mt-1 block group-hover:brightness-110 ${isGood(rating) ? "bg-rave" : "bg-shale-600"}`}
                  // A perfect 10 leaves room for its figure above the column.
                  style={{ height: `${rating * 8.5}%` }}
                />
              )}
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 flex justify-between text-ink-muted text-sm">
        <LondonTime date={latest[0].playedAt} format="day" />
        {latest.length > 1 && (
          <LondonTime date={latest[latest.length - 1].playedAt} format="day" />
        )}
      </p>
      <MoreLink to={{ search: moreSearch }} className="mt-3">
        More on their {formatCount(form.length, "match", "matches")}
        {where}
      </MoreLink>
    </section>
  );
}
