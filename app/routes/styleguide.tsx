import { type ReactNode, useState } from "react";
import {
  AiWriteup,
  BarChart,
  CampaignPanel,
  ChartFrame,
  ChartLegend,
  ChoiceBars,
  ClubLeaders,
  ColumnPicker,
  DataTable,
  type DataTableColumn,
  DateRangePicker,
  EmptyState,
  FormBadge,
  FormGuide,
  GapBandChart,
  GapBandLegend,
  HeadToHeadBar,
  JobPicker,
  LastUpdatedBadge,
  LineChart,
  LoadingState,
  MatchHeadline,
  MilestoneCard,
  type MilestoneCardData,
  MilestoneRow,
  MixBar,
  OutcomeBadge,
  PageHeader,
  PlayerChip,
  RageQuitBadge,
  ScoreBar,
  SectionHeading,
  SessionHeader,
  Skeleton,
  SmallSampleTag,
  Sparkline,
  StackedColumnChart,
  StatGrid,
  StatTile,
  StepChart,
  type StepChartPoint,
  StoryCard,
  StoryDeck,
  type StoryDeckCard,
  Tag,
  Ticker,
  TopPerformersStrip,
  useColumnLayout,
  WinRateCompareChart,
  YardstickList,
} from "~/components";
import { crestUrl } from "~/ea/crest";
import {
  type Job,
  type MatchType,
  type Outcome,
  POSITION_GROUP_ABBR,
  type PositionGroup,
} from "~/lib/domain";
import { formatDecimal, formatPercentage } from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import { choiceMix } from "~/stats/choices";
import type { LeaderBoard } from "~/stats/club-leaders";
import { type DateRange, dateRangeLabel } from "~/stats/filter";
import type { MilestoneEntry } from "~/stats/milestones-query";
import type { TopPerformer } from "~/stats/top-performers";
import type { GapBand } from "~/stats/win-chance";
import type { Route } from "./+types/styleguide";

export function meta({ location }: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: "A Bloo Bloo — Styleguide",
      description: "Every A Bloo Bloo component and token, live.",
      path: location.pathname,
    }),
    { name: "robots", content: "noindex" },
  ];
}

// Sample data only: every component here is fed by props, never by a query.
const DIVISION_LEVELS = [
  "Division 5",
  "Division 4",
  "Division 3",
  "Division 2",
  "Division 1",
  "Elite",
];

/** Our club, a regular and a small sample. */
const CHOICE_MIXES = [
  [62, 180, 430, 148],
  [56, 122, 194, 96],
  [3, 9, 22, 12],
].flatMap(([bestChoices, goodChoices, noGoodOptions, poorChoices]) => {
  const mix = choiceMix({
    bestChoices,
    goodChoices,
    noGoodOptions,
    poorChoices,
  });
  return mix ? [mix] : [];
});

const GAP_BANDS: GapBand[] = [
  {
    from: null,
    to: -300,
    played: 4,
    wins: 0,
    draws: 1,
    losses: 3,
    expectedWins: 0.3,
  },
  {
    from: -200,
    to: -100,
    played: 5,
    wins: 2,
    draws: 1,
    losses: 2,
    expectedWins: 1.2,
  },
  {
    from: 0,
    to: 100,
    played: 9,
    wins: 4,
    draws: 3,
    losses: 2,
    expectedWins: 5.1,
  },
  {
    from: 100,
    to: 200,
    played: 6,
    wins: 5,
    draws: 0,
    losses: 1,
    expectedWins: 4.3,
  },
  {
    from: 300,
    to: null,
    played: 2,
    wins: 2,
    draws: 0,
    losses: 0,
    expectedWins: 1.9,
  },
];

const DIVISION_STEPS: StepChartPoint[] = [
  { label: "1 Nov", level: 0, note: "Season start" },
  { label: "2 Nov", level: 1, marker: "up", note: "Promotion" },
  { label: "5 Nov", level: 2, marker: "up", note: "Promotion" },
  { label: "9 Nov", level: 1, marker: "down", note: "Relegation" },
  { label: "12 Nov", level: 2, marker: "up", note: "Promotion" },
];

const NOW = new Date("2026-10-17T21:30:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

const MILESTONE_MATCH: MilestoneEntry["match"] = {
  matchId: "sg-milestone",
  matchType: "League",
  playedAt: minutesAgo(40),
  opponent: { clubId: "1", name: "Northside Athletic", crestUrl: null },
  goalsFor: 6,
  goalsAgainst: 1,
  outcome: "W",
  dnf: false,
  awardedScore: null,
  skillRatings: { ours: null, opponent: null, oursBefore: null },
};

const SAMPLE_MILESTONES: MilestoneCardData[] = [
  {
    category: "landmark",
    subject: "player",
    playerId: "sg-player",
    name: "Kopite Kev",
    headline: "Kopite Kev — 50th goal",
    badge: "Landmark",
    figure: "50",
    comment:
      "Fifty up, and he brought it up with a tap-in he will pretend was a screamer. Three in his last two Matches says there is more to come.",
    match: MILESTONE_MATCH,
    sessionId: "sg-milestone",
  },
  {
    category: "record",
    subject: "club",
    playerId: null,
    name: "A Bloo Bloo",
    headline: "A Bloo Bloo — Record Win, by 5 goals",
    badge: "Record",
    figure: "+5",
    comment:
      "A 6-1 hammering and the biggest Win since records began. Northside never laid a glove on us.",
    match: MILESTONE_MATCH,
    sessionId: "sg-milestone",
  },
  {
    category: "streak",
    subject: "player",
    playerId: "sg-player",
    name: "Kopite Kev",
    headline: "Kopite Kev — Scored in 4 in a row",
    badge: "Streak",
    figure: "4",
    comment:
      "Four Matches, four games on the scoresheet. Defences have started marking the tap-in zone, and it has not helped.",
    match: MILESTONE_MATCH,
    sessionId: "sg-milestone",
  },
];

const SAMPLE_LEADERS: LeaderBoard[] = [
  {
    stat: "goals",
    group: "honours",
    label: "Goals",
    leaders: [
      { playerId: "sg-1", name: "Kopite Kev", value: 98, figure: "98" },
      { playerId: "sg-2", name: "Wingback Wes", value: 86, figure: "86" },
      { playerId: "sg-3", name: "Big Sam", value: 52, figure: "52" },
    ],
  },
  {
    stat: "average-rating",
    group: "honours",
    label: "Average rating",
    leaders: [
      { playerId: "sg-2", name: "Wingback Wes", value: 7.9, figure: "7.9" },
      { playerId: "sg-1", name: "Kopite Kev", value: 7.6, figure: "7.6" },
    ],
  },
  {
    stat: "perfect-ratings",
    group: "honours",
    label: "Perfect ratings",
    leaders: [{ playerId: "sg-1", name: "Kopite Kev", value: 2, figure: "2" }],
  },
];

/** A hero for each result, including both rage quits, as /styleguide shows them. */
const HERO_STATES: {
  name: string;
  matchType: MatchType;
  outcome: Outcome;
  dnf: boolean;
  score: [number, number];
}[] = [
  {
    name: "Kebab Over6pack",
    matchType: "Playoff",
    outcome: "L",
    dnf: false,
    score: [3, 7],
  },
  {
    name: "Cosmos FC",
    matchType: "League",
    outcome: "D",
    dnf: false,
    score: [2, 2],
  },
  {
    name: "The Oak Tree",
    matchType: "League",
    outcome: "W",
    dnf: true,
    score: [3, 0],
  },
  {
    name: "Real Gravesend Rovers Football Club",
    matchType: "League",
    outcome: "L",
    dnf: true,
    score: [0, 3],
  },
];

const PERFORMER = { goals: 0, assists: 0, manOfTheMatch: false };

const PERFORMERS: TopPerformer[] = [
  {
    ...PERFORMER,
    playerId: "1",
    name: "Kopite Kev",
    goals: 2,
    assists: 1,
    rating: 9.4,
    manOfTheMatch: true,
  },
  { ...PERFORMER, playerId: "2", name: "TrentBoi_99", assists: 2, rating: 8.6 },
  { ...PERFORMER, playerId: "3", name: "nutmeg_nora", goals: 1, rating: 8.1 },
  {
    ...PERFORMER,
    playerId: "4",
    name: "Big Sam Allardyce Fan",
    goals: 1,
    rating: 7.4,
  },
  {
    ...PERFORMER,
    playerId: "5",
    name: "xX_Gloves_Xx",
    assists: 1,
    rating: 7.2,
  },
  { ...PERFORMER, playerId: "6", name: "Jonteeu", assists: 1, rating: null },
];

type SquadRow = {
  name: string;
  positionGroup: PositionGroup;
  apps: number;
  goals: number;
  assists: number;
  rating: number | null;
  passPct: number;
};

const SQUAD: SquadRow[] = [
  {
    name: "TrentBoi_99",
    positionGroup: "Midfielder",
    apps: 42,
    goals: 11,
    assists: 19,
    rating: 7.8,
    passPct: 86,
  },
  {
    name: "Kopite Kev",
    positionGroup: "Forward",
    apps: 40,
    goals: 31,
    assists: 7,
    rating: 8.1,
    passPct: 74,
  },
  {
    name: "xX_Gloves_Xx",
    positionGroup: "Goalkeeper",
    apps: 44,
    goals: 0,
    assists: 1,
    rating: 7.2,
    passPct: 69,
  },
  {
    name: "Big Sam Allardyce Fan",
    positionGroup: "Defender",
    apps: 38,
    goals: 3,
    assists: 4,
    rating: 7.0,
    passPct: 88,
  },
  {
    name: "nutmeg_nora",
    positionGroup: "Midfielder",
    apps: 21,
    goals: 6,
    assists: 9,
    rating: null,
    passPct: 81,
  },
];

const SQUAD_COLUMNS: DataTableColumn<SquadRow>[] = [
  {
    id: "name",
    header: "Squad Member",
    cell: (r) => r.name,
    sortValue: (r) => r.name,
    firstSort: "asc",
  },
  {
    id: "pos",
    header: "Pos",
    cell: (r) => POSITION_GROUP_ABBR[r.positionGroup],
  },
  {
    id: "apps",
    header: "Played",
    cell: (r) => r.apps,
    sortValue: (r) => r.apps,
    align: "right",
  },
  {
    id: "goals",
    header: "Goals",
    cell: (r) => r.goals,
    sortValue: (r) => r.goals,
    align: "right",
  },
  {
    id: "assists",
    header: "Assists",
    cell: (r) => r.assists,
    sortValue: (r) => r.assists,
    align: "right",
  },
  {
    id: "rating",
    header: "Avg rating",
    cell: (r) => formatDecimal(r.rating),
    sortValue: (r) => r.rating,
    align: "right",
  },
  {
    id: "pass",
    header: "Pass %",
    cell: (r) => `${r.passPct}%`,
    sortValue: (r) => r.passPct,
    align: "right",
  },
];

/** A DataTable with a column layout: right-click or drag a header, or use Columns. */
function CustomisableTable() {
  const layout = useColumnLayout("styleguide-columns", SQUAD_COLUMNS);
  return (
    <>
      <div className="mb-2 flex justify-end">
        <ColumnPicker columns={SQUAD_COLUMNS} layout={layout} />
      </div>
      <DataTable
        caption="Squad Members this Season"
        columns={SQUAD_COLUMNS}
        layout={layout}
        rows={SQUAD}
        rowKey={(r) => r.name}
        initialSort={{ columnId: "goals", direction: "desc" }}
      />
    </>
  );
}

const MATCH_LABELS = [
  "5 Oct",
  "6 Oct",
  "8 Oct",
  "9 Oct",
  "11 Oct",
  "12 Oct",
  "13 Oct",
  "15 Oct",
  "16 Oct",
  "17 Oct",
];
const GOAL_SERIES = [
  { id: "for", label: "Goals for", values: [2, 3, 1, 4, 2, null, 3, 5, 2, 3] },
  {
    id: "against",
    label: "Goals against",
    values: [1, 1, 2, 0, 2, null, 3, 1, 2, 1],
  },
];

// Several Appearances share a date, so the axis labels each date once.
const APPEARANCE_DATES = [
  "11 Oct",
  "11 Oct",
  "11 Oct",
  "13 Oct",
  "13 Oct",
  "15 Oct",
  "15 Oct",
  "15 Oct",
  "17 Oct",
  "17 Oct",
];
const CONTRIBUTION_SERIES = [
  { id: "goals", label: "Goals", values: [1, 0, 2, 0, 1, 0, 3, 1, 0, 2] },
  { id: "assists", label: "Assists", values: [0, 1, 1, 0, 2, 1, 0, 1, 0, 1] },
];

const SWATCHES = [
  ["shale-950", "Page"],
  ["shale-900", "Panel"],
  ["shale-800", "Raised"],
  ["shale-700", "Line"],
  ["sound-900", "Sound deep"],
  ["sound-700", "Sound"],
  ["sound-300", "Sound light"],
  ["rave", "Rave"],
  ["loss", "Loss"],
  ["stale", "Stale"],
  ["ink", "Ink"],
  ["ink-muted", "Ink muted"],
] as const;

const SAMPLE_STORY: StoryDeckCard[] = [
  {
    id: "intro",
    label: "Intro",
    content: (
      <StoryCard kicker="Season Review" title="Season 3" tone="club">
        <p className="font-display font-bold text-ink text-xl uppercase tracking-wide">
          Thu 1 Oct – Thu 12 Nov
        </p>
        <p>
          Twelve Wins, two Promotions and one almighty wobble in Division 3.
        </p>
      </StoryCard>
    ),
  },
  {
    id: "record",
    label: "Record",
    content: (
      <StoryCard
        kicker="The record"
        title="W12 D3 L6"
        figure={21}
        figureCaption="Matches"
      >
        <p>48 scored, 30 conceded.</p>
      </StoryCard>
    ),
  },
  {
    id: "golden-boot",
    label: "Golden Boot",
    content: (
      <StoryCard
        kicker="Golden Boot"
        title="Kopite Kev"
        figure={14}
        figureCaption="goals"
      >
        <p>
          Fourteen goals in 19 Appearances, and a hat-trick against the Sparrows
          nobody will let him forget.
        </p>
        <p className="text-ink-muted">in 19 Appearances</p>
      </StoryCard>
    ),
  },
];

export default function Styleguide() {
  return (
    <div className="grid gap-12">
      <PageHeader
        title="Styleguide"
        subtitle="Every shared component with sample props. Import them from ~/components."
        aside={<LastUpdatedBadge updatedAt={minutesAgo(4)} now={NOW} />}
      />

      <Section id="palette" title="Palette">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {SWATCHES.map(([token, name]) => (
            <li key={token} className="min-w-0 text-sm">
              <span
                className="block h-12 border border-shale-700"
                style={{ background: `var(--color-${token})` }}
              />
              <span className="mt-1 block text-ink">{name}</span>
              <code className="block truncate text-ink-muted text-xs">
                {token}
              </code>
            </li>
          ))}
        </ul>
        <div className="mt-6 grid gap-2">
          <p className="font-display font-extrabold text-6xl text-ink uppercase italic leading-none">
            Full time 3–1
          </p>
          <p className="font-display font-bold text-2xl text-ink-soft uppercase tracking-wide">
            Sofia Sans Extra Condensed, for numerals and names
          </p>
          <p className="max-w-prose text-ink-soft">
            Sofia Sans carries tables and running text. It stays readable at
            small sizes and has tabular figures, so columns of stats line up.
          </p>
        </div>
      </Section>

      <Section id="score-bar" title="ScoreBar">
        <div className="grid gap-10">
          <ScoreBar
            size="hero"
            label="League"
            meta={["Full time", "Sat 17 Oct, 22:30"]}
            outcome="W"
            home={{
              name: "A Bloo Bloo",
              score: 3,
              isOurClub: true,
              detail: "Skill rating 1632",
            }}
            away={{
              name: "Northside Athletic",
              score: 1,
              crestUrl: crestUrl("99060111"),
              detail: "Skill rating 1418",
            }}
            stats={[
              { label: "Shots", home: "11", away: "6" },
              { label: "Pass %", home: "83%", away: "72%" },
              { label: "Tackles", home: "14", away: "9" },
            ]}
          />
          {HERO_STATES.map((state) => (
            <ScoreBar
              key={state.name}
              size="hero"
              label={state.matchType}
              meta={[
                state.dnf ? (
                  <RageQuitBadge key="quit" dnf outcome={state.outcome} />
                ) : (
                  "Full time"
                ),
                "Sat 17 Oct, 22:49",
              ]}
              outcome={state.outcome}
              home={{
                name: "A Bloo Bloo",
                score: state.score[0],
                isOurClub: true,
              }}
              away={{ name: state.name, score: state.score[1] }}
            />
          ))}
          <div className="grid gap-3 lg:grid-cols-2">
            <ScoreBar
              label="Playoff"
              meta={[
                <RageQuitBadge key="quit" dnf outcome="L" />,
                "Wed 14 Oct, 22:17",
              ]}
              outcome="L"
              home={{ name: "A Bloo Bloo", score: 0, isOurClub: true }}
              away={{ name: "Real Gravesend Rovers Football Club", score: 3 }}
            />
            <ScoreBar
              label="League"
              meta={["Wed 14 Oct, 22:35"]}
              outcome="D"
              home={{ name: "A Bloo Bloo", score: 2, isOurClub: true }}
              away={{ name: "Cosmos FC", score: 2 }}
            />
          </div>
        </div>
      </Section>

      <Section id="top-performers" title="TopPerformersStrip">
        <div className="grid gap-6">
          <TopPerformersStrip performers={PERFORMERS.slice(0, 1)} />
          <TopPerformersStrip performers={PERFORMERS} />
        </div>
      </Section>

      <Section id="head-to-head-bar" title="HeadToHeadBar">
        <div className="grid gap-6">
          <HeadToHeadBar
            size="hero"
            label="Head-to-head"
            status="7 Matches"
            ourClub="A Bloo Bloo"
            opponent="Northside Athletic"
            record={{ wins: 4, draws: 1, losses: 2 }}
          />
          <HeadToHeadBar
            label="Most played"
            status="3 Matches"
            ourClub="A Bloo Bloo"
            opponent="Real Gravesend Rovers Football Club"
            record={{ wins: 0, draws: 1, losses: 2 }}
          />
        </div>
      </Section>

      <Section id="ticker" title="Ticker">
        <Ticker
          label="Latest"
          items={[
            { id: "1", headline: "W 3–1", detail: "vs Northside Athletic" },
            { id: "2", headline: "D 2–2", detail: "vs Cosmos FC" },
            { id: "3", headline: "Kopite Kev", detail: "31 goals this Season" },
            {
              id: "4",
              headline: "L 0–3",
              detail: "vs Real Gravesend Rovers (we rage quit)",
            },
            { id: "5", headline: "Unbeaten", detail: "in 6 League Matches" },
          ]}
        />
      </Section>

      <Section id="stat-tile" title="StatTile">
        <StatGrid>
          <StatTile
            featured
            label="Win rate"
            value="64%"
            delta={{ text: "+6 pts vs last Season", tone: "positive" }}
            trend={[48, 52, 50, 55, 58, 61, 60, 64]}
          />
          <StatTile
            label="Goals per Match"
            value="2.8"
            delta={{ text: "+0.4 vs last Season", tone: "positive" }}
            trend={[2.1, 2.4, 2.2, 2.6, 3.1, 2.8]}
          />
          <StatTile
            label="Conceded per Match"
            value="1.3"
            delta={{ text: "+0.2 vs last Season", tone: "negative" }}
          />
          <StatTile
            label="Matches"
            value="47"
            delta={{ text: "Same as last Season", tone: "neutral" }}
          />
        </StatGrid>
      </Section>

      <Section id="form-guide" title="FormGuide">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <FormGuide results={["W", "W", "D", "L", "W", "W"]} size="md" />
          <FormGuide results={["L", "D", "W", "W", "W"]} />
          <span className="flex items-center gap-2 text-ink-soft text-sm">
            OutcomeBadge <OutcomeBadge outcome="W" />
          </span>
        </div>
      </Section>

      <Section id="session-header" title="SessionHeader">
        <div className="flex flex-col gap-4">
          <SessionHeader
            to="/styleguide"
            start={minutesAgo(150)}
            end={minutesAgo(30)}
            matchCount={5}
            shownCount={5}
            record={{
              wins: 3,
              draws: 1,
              losses: 1,
              goalsFor: 11,
              goalsAgainst: 6,
              winPercentage: 60,
            }}
            form={["W", "D", "W", "L", "W"]}
            topPerformer={{
              name: "Kopite Kev",
              appearances: 5,
              goals: 4,
              assists: 2,
              averageRating: 8.1,
              manOfTheMatch: 2,
            }}
            teaser="Three Wins from five, and Kopite Kev was unplayable."
          />
          <SessionHeader
            to="/styleguide"
            start={minutesAgo(60)}
            end={minutesAgo(60)}
            matchCount={3}
            shownCount={1}
            record={{
              wins: 1,
              draws: 0,
              losses: 0,
              goalsFor: 2,
              goalsAgainst: 0,
              winPercentage: 100,
            }}
            form={["W"]}
            topPerformer={null}
          />
        </div>
      </Section>

      <Section id="ai-writeup" title="AiWriteup">
        <div className="grid gap-4 lg:grid-cols-2">
          <AiWriteup
            label="Session recap"
            writtenAt={minutesAgo(20)}
            text={
              "Three Wins from five and a night Kopite Kev will want framed.\n\nHe scored four, set up two more and took Man of the Match twice. The one blot was a 1-3 loss in the fourth Match, where we had 5 shots to their 14."
            }
          />
          <AiWriteup
            label="Coaching notes"
            writtenAt={minutesAgo(20)}
            text={
              "Four goals from 9 shots says Kopite Kev's finishing is there.\n\nPass % fell to 71% while passes per 90 rose; he is forcing it.\n\nFocus for next week: one more touch before the final ball."
            }
            signOff="The Gaff"
            points
          />
        </div>
      </Section>

      <Section id="milestone-card" title="MilestoneCard">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {SAMPLE_MILESTONES.map((milestone) => (
            <MilestoneCard
              key={milestone.headline}
              clubName="A Bloo Bloo"
              milestone={milestone}
            />
          ))}
        </div>
      </Section>

      <Section id="milestone-row" title="MilestoneRow">
        <ul className="flex max-w-3xl flex-col gap-2">
          {SAMPLE_MILESTONES.map((milestone) => (
            <li key={milestone.headline}>
              <MilestoneRow milestone={milestone} />
            </li>
          ))}
        </ul>
      </Section>

      <Section id="club-leaders" title="ClubLeaders">
        <ClubLeaders
          boards={SAMPLE_LEADERS}
          subtitle="EA's career totals; Perfect ratings since tracking began"
        />
      </Section>

      <Section id="match-headline" title="MatchHeadline">
        <div className="grid gap-6 lg:grid-cols-2">
          <MatchHeadline
            size="hero"
            text="Kebab Over6pack run riot as Bloo Bloo collapse"
          />
          <div className="min-w-0">
            <MatchHeadline text="Bloo Bloo and Kebab Over6pack share the spoils in a madcap, end-to-end thriller!" />
          </div>
        </div>
      </Section>

      <Section id="story" title="StoryDeck and StoryCard">
        <p className="mb-3 text-ink-muted text-sm">
          The Season Review's cards. Tap or swipe on phones; scroll on desktop.
          Focus the deck to step through it with the arrow keys.
        </p>
        <StoryDeck
          label="Sample Season Review"
          fill="panel"
          cards={SAMPLE_STORY}
        />
      </Section>

      <Section id="campaign-panel" title="CampaignPanel">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <CampaignPanel
            division="Division 4"
            progress={{
              points: 7,
              pointsTarget: 10,
              chances: { left: 2, total: 3 },
              league: ["W", "D", "L", "W"],
              stage: { kind: "league" },
            }}
          />
          <CampaignPanel
            division="Division 2"
            progress={{
              points: 17,
              pointsTarget: 17,
              chances: { left: 3, total: 3 },
              league: ["W", "W", "W", "D", "W", "W", "D"],
              stage: {
                kind: "promotion-series",
                matches: 4,
                winsNeeded: 4,
                results: ["W", "W"],
              },
            }}
          />
          <CampaignPanel
            division="Division 3"
            progress={{
              points: 5,
              pointsTarget: 13,
              chances: { left: 0, total: 3 },
              league: ["L", "W", "D", "D", "L", "L"],
              stage: { kind: "relegation-match", divisionBelow: "Division 4" },
            }}
          />
          <CampaignPanel division="Division 2">
            <p className="text-ink-soft text-sm">
              Before tracking starts: the Division alone, with a note.
            </p>
          </CampaignPanel>
        </div>
      </Section>

      <Section id="player-chip" title="PlayerChip">
        <div className="flex flex-wrap gap-2">
          <PlayerChip
            name="Kopite Kev"
            positionGroup="Forward"
            stat="31"
            to="/squad"
          />
          <PlayerChip name="TrentBoi_99" positionGroup="Midfielder" />
          <PlayerChip
            name="xX_Gloves_Xx"
            positionGroup="Goalkeeper"
            stat="12 CS"
          />
          <PlayerChip name="Old Timer" positionGroup="Defender" former />
        </div>
      </Section>

      <Section id="last-updated-badge" title="LastUpdatedBadge">
        <div className="flex flex-wrap gap-3">
          <LastUpdatedBadge updatedAt={minutesAgo(0)} now={NOW} />
          <LastUpdatedBadge updatedAt={minutesAgo(4)} now={NOW} />
          <LastUpdatedBadge updatedAt={minutesAgo(95)} now={NOW} />
        </div>
      </Section>

      <Section id="form-badge" title="FormBadge">
        <div className="flex flex-wrap items-center gap-3">
          <FormBadge status="hot" detail="Last 5: 8.1 avg vs 7.3 usual" />
          <FormBadge status="cold" detail="Last 5: 6.4 avg vs 7.2 usual" />
          <FormBadge
            status="hot"
            detail="Last 5: 8.1 avg vs 7.3 usual"
            compact
          />
        </div>
      </Section>

      <Section id="job-picker" title="JobPicker">
        <JobPickerDemo />
      </Section>

      <Section id="tag" title="Tag">
        <div className="flex flex-wrap gap-3">
          <Tag>Performance</Tag>
          <Tag>Pass %</Tag>
          <SmallSampleTag />
        </div>
      </Section>

      <Section id="yardstick-list" title="YardstickList and MixBar">
        <div className="grid gap-6 bg-shale-900 p-4 lg:grid-cols-2">
          <YardstickList
            label="Example figures"
            against="typical opposing midfielder"
            items={[
              {
                id: "interceptions",
                label: "Interceptions",
                value: 2.4,
                yardstick: 1.7,
                standing: "better",
                format: (v) => formatDecimal(v, 2),
              },
              {
                id: "dribbles",
                label: "Dribbles",
                value: 3.6,
                yardstick: 1.8,
                standing: "muchBetter",
                format: (v) => formatDecimal(v, 2),
              },
              {
                id: "passesFailed",
                label: "Passes that failed",
                value: 9.5,
                yardstick: 5.9,
                standing: "muchWorse",
                format: (v) => formatDecimal(v, 2),
              },
              {
                id: "ballLost",
                label: "Ball lost",
                value: 4.1,
                yardstick: 3.2,
                standing: "worse",
                format: (v) => formatDecimal(v, 2),
              },
              {
                id: "forwardShare",
                label: "Passes played forward",
                value: 48,
                yardstick: 46,
                standing: null,
                format: formatPercentage,
              },
            ]}
          />
          <MixBar
            label="Which way they pass"
            note="of 214 passes"
            parts={[
              { label: "Forward", share: 48 },
              { label: "Sideways", share: 31 },
              { label: "Backward", share: 21 },
            ]}
          />
        </div>
      </Section>

      <Section id="choice-bars" title="ChoiceBars">
        <ChoiceBars
          label="Example choices"
          groups={[
            { rows: [{ id: "club", name: "Our club", mix: CHOICE_MIXES[0] }] },
            {
              label: "Squad members",
              rows: [
                {
                  id: "a",
                  name: "Kabeeble",
                  mix: CHOICE_MIXES[1],
                  detail: "3 points above a typical opposing midfielder (35%)",
                  to: "#choice-bars",
                },
                { id: "b", name: "Trevor", mix: CHOICE_MIXES[2] },
              ],
            },
          ]}
        />
      </Section>

      <Section id="data-table" title="DataTable">
        <CustomisableTable />
      </Section>

      <Section id="charts" title="Charts">
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartFrame
            title="Goals by Match"
            subtitle="Last 10 Competitive Matches"
            legend={<ChartLegend entries={GOAL_SERIES} />}
          >
            <LineChart
              label="Goals for and against by Match"
              labels={MATCH_LABELS}
              series={GOAL_SERIES}
            />
          </ChartFrame>
          <ChartFrame
            title="Win % by day, compared"
            subtitle="Last 7 days against the 7 days before"
            legend={
              <ChartLegend
                mark="box"
                entries={[
                  { id: "current", label: "Last 7 days" },
                  { id: "previous", label: "7 days before" },
                ]}
              />
            }
          >
            <WinRateCompareChart
              label="Win % by day of the week, compared"
              sides={{ current: "Last 7 days", previous: "7 days before" }}
              buckets={[
                {
                  label: "Tue",
                  current: {
                    label: "Tue",
                    played: 12,
                    wins: 8,
                    winPercentage: 67,
                  },
                  previous: {
                    label: "Tue",
                    played: 10,
                    wins: 4,
                    winPercentage: 40,
                  },
                  smallSample: false,
                },
                {
                  label: "Sat",
                  current: {
                    label: "Sat",
                    played: 3,
                    wins: 1,
                    winPercentage: 33,
                  },
                  previous: null,
                  smallSample: true,
                },
              ]}
            />
          </ChartFrame>
          <ChartFrame title="Top scorers" subtitle="This Season">
            <BarChart
              label="Goals by Squad Member"
              data={SQUAD.map((r) => ({
                id: r.name,
                label: r.name,
                value: r.goals,
              })).sort((a, b) => b.value - a.value)}
            />
          </ChartFrame>
          <ChartFrame
            title="Goal contributions"
            subtitle="Goals and assists by Appearance"
            legend={<ChartLegend entries={CONTRIBUTION_SERIES} mark="box" />}
          >
            <StackedColumnChart
              label="Goals and assists by Appearance"
              labels={APPEARANCE_DATES}
              series={CONTRIBUTION_SERIES}
            />
          </ChartFrame>
          <ChartFrame
            title="Results by rating gap"
            subtitle="Wins, draws and defeats by Skill Rating gap, against the Win % expected"
            legend={<GapBandLegend />}
          >
            <GapBandChart
              label="Results by Skill Rating gap"
              bands={GAP_BANDS}
            />
          </ChartFrame>
          <ChartFrame
            title="Division timeline"
            subtitle="Each Season start, Promotion and Relegation"
          >
            <StepChart
              label="Division over time"
              levels={DIVISION_LEVELS}
              points={DIVISION_STEPS}
              endLabel="Now"
              markerLabels={{ up: "Promotion", down: "Relegation" }}
            />
          </ChartFrame>
        </div>
        <div className="mt-4 max-w-xs">
          <p className="mb-1 text-ink-soft text-sm">
            Sparkline, as used inside StatTile
          </p>
          <Sparkline
            label="Goals in the last 8 Matches"
            values={[1, 3, 2, 4, 2, 5, 3, 4]}
          />
        </div>
      </Section>

      <Section id="empty-state" title="EmptyState">
        <EmptyState
          title="No Matches yet"
          description="Matches appear here a few minutes after full time, once the next Poll picks them up."
        />
      </Section>

      <Section id="date-range-picker" title="DateRangePicker">
        <DateRangePickerExample />
      </Section>

      <Section id="loading" title="Loading">
        <LoadingState label="Loading Matches" />
        <div className="mt-4 grid max-w-sm gap-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </Section>
    </div>
  );
}

/** The job chips on their own, applying to local state rather than the URL. */
function JobPickerDemo() {
  const [job, setJob] = useState<Job | null>("forward");
  return (
    <JobPicker
      jobs={["forward", "defensive-midfield"]}
      value={job}
      onChange={setJob}
      allowAll
    />
  );
}

/** The FilterBar's date picker on its own, applying to local state rather than the URL. */
function DateRangePickerExample() {
  const [range, setRange] = useState<DateRange>({
    kind: "custom",
    from: "2026-10-03",
    to: "2026-10-07",
  });
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DateRangePicker
        value={range}
        firstMatchDate="2026-09-20"
        onApply={setRange}
      />
      <p className="text-ink-muted text-sm">
        Applied: {dateRangeLabel(range, NOW)}
      </p>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      data-testid={`sg-${id}`}
      aria-labelledby={`sg-${id}-title`}
      className="min-w-0"
    >
      <div id={`sg-${id}-title`}>
        <SectionHeading title={title} />
      </div>
      {children}
    </section>
  );
}
