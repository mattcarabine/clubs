/**
 * Analysis (CLUBS-25, with Trends merged in by ADR 0008), in the order ADR
 * 0012 sets: what matters most first, and only what our Matches can show.
 * Above the FilterBar, what ignores it: EA's own ups and downs and the State
 * of the club. Then, over the filtered Matches: our record, who we were up
 * against, why we win and lose, each Squad Member by Job, line-ups and
 * choices on the ball.
 */
import { env } from "cloudflare:workers";

import { CLUB_SUBJECT, latestWriteup } from "~/ai/writeups";
import {
  AiWriteup,
  EmptyState,
  FilterBar,
  PageHeader,
  RecordStrip,
  SectionHeading,
} from "~/components";
import { getDb } from "~/db/client";
import { formatLondonShortDate } from "~/lib/london-time";
import { formatCount } from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import {
  clubSnapshots,
  divisionHistory,
  getOutcomeSplit,
  getPeriodComparison,
  LEADERBOARD_SOURCE,
  listKickoffs,
  listMatches,
  MIN_SPLIT_MATCHES,
  skillRatingHistory,
  statsFilterFromRequest,
  summariseClubSnapshots,
  summariseRecord,
  unlistedByDay,
  unlistedMatches,
  wantsComparison,
} from "~/stats";

import type { Route } from "./+types/route";
import { ChoicesSection } from "./choices";
import { CompareControl, ComparisonSection } from "./compare";
import { DriversSection } from "./drivers";
import { LineupsSection } from "./lineups";
import { OpponentsSection } from "./opponents";
import { SquadSection } from "./squad";
import { toDivisionSteps, UpsAndDownsSection } from "./ups-and-downs";

export function meta({ location }: Route.MetaArgs) {
  return pageMeta({
    title: "A Bloo Bloo — Analysis",
    description:
      "Our skill rating and division over time, who we struggle against, and what changes when we win.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const filter = statsFilterFromRequest(request);
  const [split, stateOfTheClub, snapshots, kickoffs, matches, leaderboards] =
    await Promise.all([
      getOutcomeSplit(db, filter),
      latestWriteup(db, "club", CLUB_SUBJECT),
      clubSnapshots(db),
      listKickoffs(db),
      listMatches(db, filter),
      clubSnapshots(db, LEADERBOARD_SOURCE),
    ]);
  const skillRating = skillRatingHistory(snapshots);
  const divisions = divisionHistory(leaderboards);
  const comparison = await getPeriodComparison(
    db,
    filter,
    matches,
    wantsComparison(new URL(request.url).searchParams),
    new Date(),
  );
  return {
    filter,
    comparison,
    club: summariseClubSnapshots(snapshots),
    division: divisions.at(-1)?.division ?? null,
    divisionSteps: toDivisionSteps(divisions),
    record: summariseRecord(matches),
    skillRating: {
      labels: skillRating.map((p) => formatLondonShortDate(p.takenAt)),
      values: skillRating.map((p) => p.skillRating),
      unlisted: unlistedByDay(unlistedMatches(snapshots, kickoffs)),
    },
    split,
    stateOfTheClub,
  };
}

export default function Analysis({ loaderData }: Route.ComponentProps) {
  const {
    filter,
    club,
    division,
    divisionSteps,
    record,
    comparison,
    skillRating,
    split,
    stateOfTheClub,
  } = loaderData;
  return (
    <>
      <PageHeader
        title="Analysis"
        subtitle="How our results are going, and what's different when we win."
      />
      {/* EA's numbers and the State of the club ignore the filter, so they sit above the FilterBar. */}
      <UpsAndDownsSection
        club={club}
        division={division}
        divisionSteps={divisionSteps}
        skillRating={skillRating}
      />
      {stateOfTheClub && (
        <section aria-label="State of the club" className="mb-8">
          <SectionHeading
            title="State of the club"
            subtitle="Updated after each session, looking back over every match."
          />
          <AiWriteup
            label="State of the club"
            text={stateOfTheClub.text}
            writtenAt={stateOfTheClub.writtenAt}
          />
        </section>
      )}
      <FilterBar filter={filter} />
      {record.played > 0 && (
        <section
          aria-label="Our record"
          className="mb-6 border-sound-700 border-t-2 bg-shale-900 px-3 py-3 sm:px-4"
        >
          <RecordStrip record={record} />
        </section>
      )}
      {comparison.available && (
        <CompareControl active={comparison.view !== null} />
      )}
      <div className="flex flex-col gap-10">
        {comparison.view && <ComparisonSection comparison={comparison.view} />}
        <OpponentsSection
          byHumans={split.byHumans}
          byStrength={split.byStrength}
        />
        {split.ready ? (
          <>
            <DriversSection
              leadReasons={split.leadReasons}
              drivers={split.drivers}
              performance={split.performance}
            />
            <SquadSection players={split.players} />
          </>
        ) : (
          <EmptyState
            title="Not enough matches yet"
            description={notEnoughMatches(split.record)}
          />
        )}
        {/* Line-ups and choices need only Matches, not a ready Outcome Split. */}
        {record.played > 0 && <LineupsSection lineups={split.lineups} />}
        {split.choices && <ChoicesSection choices={split.choices} />}
      </div>
    </>
  );
}

/** "…: 2 more wins and 1 more draw or defeat." */
function notEnoughMatches(record: { wins: number; dropped: number }): string {
  const winsNeeded = MIN_SPLIT_MATCHES - record.wins;
  const droppedNeeded = MIN_SPLIT_MATCHES - record.dropped;
  const needed: string[] = [];
  if (winsNeeded > 0) {
    needed.push(formatCount(winsNeeded, "more win", "more wins"));
  }
  if (droppedNeeded > 0) {
    needed.push(
      formatCount(
        droppedNeeded,
        "more draw or defeat",
        "more draws or defeats",
      ),
    );
  }
  return `To compare wins with draws and defeats we need at least ${MIN_SPLIT_MATCHES} of each in these filters: ${needed.join(" and ")}.`;
}
