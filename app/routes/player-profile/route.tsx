/**
 * A Squad Member's profile (CLUBS-10): their totals, then one switch for the
 * Job everything counts (CLUBS-107), then tabs (CLUBS-115). The overview
 * answers "how are they doing" in a couple of screens; the rest of the tabs
 * hold the detail, each at its own address (`?tab=`). The coaching notes and
 * EA's own totals (CLUBS-19) ignore the Job and the filters.
 */
import { env } from "cloudflare:workers";
import {
  data,
  Link,
  type ShouldRevalidateFunctionArgs,
  useSearchParams,
} from "react-router";

import { latestWriteups, writeupHistory } from "~/ai/writeups";

import {
  buttonClassName,
  FilterBar,
  FormBadge,
  LondonTime,
  MilestoneList,
  MoreLink,
  PageHeader,
  RouteError,
  SectionHeading,
  TabNav,
} from "~/components";
import { getDb } from "~/db/client";
import { JOBS } from "~/lib/domain";
import { formatCount } from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import {
  comparePath,
  getPlayerProfile,
  listMilestones,
  type PlayerProfile as Profile,
  playerSummaryKey,
  statsFilterFromRequest,
} from "~/stats";
import { isDefaultStatsFilter } from "~/stats/filter";
import { playerPreview } from "~/stats/link-preview";

import type { Route } from "./+types/route";
import { BuildProgression } from "./build";
import { PlayerChoices, playerChoicesSubtitle } from "./choices";
import { COACHING_WEEKS_SHOWN, CoachingNotes } from "./coaching-notes";
import { EaTotals } from "./ea-totals";
import { typicalOpponent, type Versus } from "./figures";
import { GoalContributionsChart, PassCompletionChart } from "./form-charts";
import { Giveaways, hasGiveaways } from "./giveaways";
import { JobTiles } from "./job-tiles";
import { MatchesTab } from "./matches-tab";
import { NoMatches } from "./no-matches";
import { Overview } from "./overview";
import { PARTS, type PartId, PartOfGameTab } from "./part-of-game";
import {
  onlyTabChanged,
  PROFILE_TABS,
  type ProfileTab,
  profileTab,
  withTab,
} from "./tabs";

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) {
    return pageMeta({
      title: "A Bloo Bloo — Squad member not found",
      description: "No squad member has this ID.",
      path: location.pathname,
    });
  }
  const { member, overall } = loaderData.profile;
  return pageMeta({
    ...playerPreview(member.name, overall),
    path: location.pathname,
    type: "article",
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <RouteError
      error={error}
      subject="Squad member"
      notFoundDescription="No squad member has this ID. They appear here after their first match."
      back={{ to: "/squad", children: "Squad" }}
    />
  );
}

/** Every tab reads the same data, so changing tab asks the server for nothing. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return !onlyTabChanged(currentUrl, nextUrl) && defaultShouldRevalidate;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const filter = statsFilterFromRequest(request);
  const [profile, coachingNotes, written, milestones] = await Promise.all([
    getPlayerProfile(db, params.playerId, filter),
    writeupHistory(db, "coaching", params.playerId, COACHING_WEEKS_SHOWN),
    latestWriteups(
      db,
      "player-summary",
      JOBS.map((job) => playerSummaryKey(params.playerId, job)),
    ),
    listMilestones(db, env.EA_CLUB_NAME, {
      who: { playerId: params.playerId },
      limit: PROFILE_MILESTONES,
    }),
  ]);
  if (!profile) throw data("Not Found", { status: 404 });
  // The Job the page counts, or with no Appearance to count, any written about.
  const { countedJob } = profile;
  const summary =
    (countedJob ? [countedJob] : JOBS).flatMap((job) => {
      const piece = written.get(playerSummaryKey(params.playerId, job));
      return piece ? [{ job, ...piece }] : [];
    })[0] ?? null;
  return {
    clubName: env.EA_CLUB_NAME,
    filter,
    profile,
    coachingNotes,
    summary,
    milestones,
  };
}

/** The latest Milestones a profile shows; the Milestones page has the rest. */
const PROFILE_MILESTONES = 4;

export default function PlayerProfile({ loaderData }: Route.ComponentProps) {
  const { clubName, filter, profile, coachingNotes, summary, milestones } =
    loaderData;
  const { member, overall } = profile;
  const [params] = useSearchParams();
  const tab = profileTab(params);
  const versus: Versus = {
    name: member.name,
    against: typicalOpponent(profile.countedJob),
  };
  const tabSearch = (to: ProfileTab) => `?${withTab(params, to)}`;

  return (
    <>
      <PageHeader
        title={member.name}
        badge={
          profile.formIndicator && (
            <FormBadge
              status={profile.formIndicator.status}
              detail={profile.formIndicator.text}
            />
          )
        }
        subtitle={
          <>
            <span className="block">{totalsSentence(overall)}</span>
            <span className="mt-1 block text-base text-ink-muted">
              {member.personaName &&
                member.personaName !== member.name &&
                `${member.personaName}. `}
              {member.former && "Former squad member. "}
              Tracked since{" "}
              <LondonTime date={member.trackedSince} format="day" />
            </span>
          </>
        }
        aside={
          <Link
            to={comparePath(params, [member.playerId])}
            className={buttonClassName()}
          >
            Compare with someone
          </Link>
        }
      />

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <JobTiles jobs={profile.jobs} value={profile.countedJob} />
        <FilterBar filter={filter} className="" />
      </div>

      <TabNav
        label={`${member.name}'s profile`}
        current={tab}
        tabs={PROFILE_TABS.map(({ id, label }) => ({
          id,
          label,
          to: { search: tabSearch(id) },
        }))}
      />

      <div className="mt-8 sm:mt-10">
        {tab === "overview" && (
          <Overview
            profile={profile}
            versus={versus}
            summary={summary}
            filtered={!isDefaultStatsFilter({ ...filter, job: undefined })}
            note={coachingNotes[0] ?? null}
            links={{
              matches: tabSearch("matches"),
              coaching: tabSearch("coaching"),
            }}
          />
        )}
        {isPartOfGame(tab) && (
          <GameTab part={tab} profile={profile} versus={versus} />
        )}
        {tab === "matches" && (
          <div className="grid gap-14">
            <MatchesTab profile={profile} />
            {milestones.length > 0 && (
              <section aria-label="Milestones">
                <SectionHeading
                  title="Milestones"
                  subtitle="Their latest landmarks and standout performances, in any job. The filters don't change this."
                  aside={
                    <MoreLink to={`/milestones?who=${member.playerId}`}>
                      All their milestones
                    </MoreLink>
                  }
                />
                <MilestoneList
                  clubName={clubName}
                  milestones={milestones}
                  showProfile={false}
                  className="grid gap-3 lg:grid-cols-2"
                />
              </section>
            )}
          </div>
        )}
        {tab === "coaching" && <CoachingNotes notes={coachingNotes} />}
        {tab === "ea" && (
          <div className="grid gap-14">
            <section aria-label="EA totals">
              <SectionHeading
                title="EA totals"
                subtitle="EA's own numbers, including matches from before tracking began. The job and filters above don't change them."
              />
              <EaTotals
                career={profile.career}
                season={profile.season}
                trackedAppearances={overall.appearances}
              />
            </section>
            <section aria-label="Build progression" className="min-w-0">
              <SectionHeading
                title="Build progression"
                subtitle="Their overall and position in EA, newest first"
              />
              <BuildProgression history={profile.build} />
            </section>
          </div>
        )}
      </div>
    </>
  );
}

/** The one line that adds every Job together: "174 matches, 111 goals, 133 assists, 28 times man of the match". */
function totalsSentence({
  appearances,
  goals,
  assists,
  manOfTheMatch,
}: Profile["overall"]): string {
  return [
    formatCount(appearances, "match", "matches"),
    formatCount(goals, "goal", "goals"),
    formatCount(assists, "assist", "assists"),
    `${formatCount(manOfTheMatch, "time", "times")} man of the match`,
  ].join(", ");
}

function isPartOfGame(tab: ProfileTab): tab is PartId {
  return tab in PARTS;
}

/** A part of their game, with what only that part has under its figures. */
function GameTab({
  part,
  profile,
  versus,
}: {
  part: PartId;
  profile: Profile;
  versus: Versus;
}) {
  const { events, form } = profile;
  if (form.length === 0) return <NoMatches />;
  return (
    <PartOfGameTab
      part={part}
      versus={versus}
      events={events}
      aside={
        part === "passing" &&
        events &&
        hasGiveaways(events) && (
          <section aria-label="How they give the ball away">
            <SectionHeading
              title="How they give the ball away"
              subtitle="Passes that go astray, and the ball lost when tackled or dribbling"
            />
            <Giveaways events={events} versus={versus} />
          </section>
        )
      }
    >
      {part === "attacking" ? (
        <GoalContributionsChart profile={profile} />
      ) : part === "passing" ? (
        <>
          {events?.choices && (
            <section aria-label="Choices on the ball">
              <SectionHeading
                title="Choices on the ball"
                subtitle={playerChoicesSubtitle(events.choices, versus.against)}
              />
              <PlayerChoices
                name={versus.name}
                choices={events.choices}
                against={versus.against}
              />
            </section>
          )}
          <PassCompletionChart form={form} />
        </>
      ) : null}
    </PartOfGameTab>
  );
}
