import { type ReactNode, useState } from "react";
import {
  AiWriteup,
  BarChart,
  buttonClassName,
  ChartFrame,
  ChartLegend,
  ChoiceBars,
  ClubLeaders,
  ColumnPicker,
  DataTable,
  type DataTableColumn,
  DateRangePicker,
  Disclosure,
  EmptyState,
  FormBadge,
  JobPicker,
  LastUpdatedBadge,
  LineChart,
  LoadingState,
  MatchBlocks,
  MatchRow,
  type MilestoneItemData,
  MilestoneList,
  MixBar,
  MoreLink,
  PageHeader,
  PlayerName,
  RecordStrip,
  SectionHeading,
  Skeleton,
  SmallSampleTag,
  Sparkline,
  StackedColumnChart,
  StandingWord,
  StatGrid,
  StatTile,
  StepChart,
  type StepChartPoint,
  TabNav,
  Tag,
  TaleOfTheTape,
  type TapeRow,
  useColumnLayout,
  VersusBars,
} from "~/components";
import {
  type Job,
  type MatchType,
  type Outcome,
  POSITION_GROUP_ABBR,
  type PositionGroup,
} from "~/lib/domain";
import { formatDecimal } from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import { choiceMix } from "~/stats/choices";
import type { LeaderBoard } from "~/stats/club-leaders";
import { type DateRange, dateRangeLabel } from "~/stats/filter";
import type { MilestoneEntry } from "~/stats/milestones-query";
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

const DIVISION_LEVELS = ["Division 5", "Division 4", "Division 3"];
const DIVISION_STEPS: StepChartPoint[] = [
  { label: "1 Nov", level: 0, note: "First reading" },
  { label: "2 Nov", level: 1, marker: "up", note: "Promotion" },
  { label: "5 Nov", level: 2, marker: "up", note: "Promotion" },
  { label: "9 Nov", level: 1, marker: "down", note: "Relegation" },
  { label: "12 Nov", level: 0, marker: "reset", note: "Season reset" },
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

const SAMPLE_MILESTONES: MilestoneItemData[] = [
  {
    id: 1,
    playerId: "sg-player",
    name: "Kopite Kev",
    title: "50th goal",
    comment:
      "Fifty up, and he brought it up with a tap-in he will pretend was a screamer. Three in his last two matches says there is more to come.",
    match: MILESTONE_MATCH,
  },
  {
    id: 2,
    playerId: null,
    name: "A Bloo Bloo",
    title: "Record win, by 5 goals",
    comment:
      "A 6-1 hammering and the biggest win since records began. Northside never laid a glove on us.",
    match: MILESTONE_MATCH,
  },
];

const TAPE_ROWS: TapeRow[] = [
  { label: "Goals", values: [12, 9], format: String, better: "higher" },
  { label: "Fouls", values: [4, 1], format: String, better: "lower" },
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

/** A Match for the score blocks and rows, whatever its result. */
function result(
  outcome: Outcome,
  opponent: string,
  goalsFor: number,
  goalsAgainst: number,
  extra: { matchType?: MatchType; dnf?: boolean } = {},
) {
  return {
    matchId: opponent,
    matchType: "League" as MatchType,
    playedAt: minutesAgo(30),
    opponent: { clubId: opponent, name: opponent, crestUrl: null },
    goalsFor,
    goalsAgainst,
    outcome,
    dnf: false,
    ...extra,
  };
}

const RESULTS = [
  result("W", "Northside Athletic", 3, 1),
  result("D", "Cosmos FC", 2, 2, { matchType: "Playoff" }),
  result("L", "Real Gravesend Rovers Football Club", 0, 4, { dnf: true }),
];

const HEADLINES: Record<string, string> = {
  "Northside Athletic": "Northside go south as Kev bags a hat-trick",
  "Real Gravesend Rovers Football Club":
    "Bloos dig their own hole as Gravesend bury four in a night to forget",
};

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
    header: "Squad member",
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
        caption="Squad members this season"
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
          <p className="font-display font-extrabold text-6xl leading-none">
            Full time 3–1
          </p>
          <p className="font-bold text-2xl">
            Extra Condensed is for page titles, records and scores
          </p>
          <p className="max-w-prose text-ink-soft">
            Sofia Sans carries everything else. It stays readable at small sizes
            and has tabular figures, so columns of stats line up.
          </p>
        </div>
      </Section>

      <Section id="match-blocks" title="MatchBlocks">
        <MatchBlocks matches={RESULTS} headlines={HEADLINES} />
      </Section>

      <Section id="match-rows" title="MatchRow">
        <ul className="divide-y divide-shale-700">
          {RESULTS.map((match) => (
            <li key={match.matchId}>
              <MatchRow match={match} headline={HEADLINES[match.matchId]} />
            </li>
          ))}
        </ul>
      </Section>

      <Section id="buttons" title="Buttons">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClassName("primary")}>
            Compare
          </button>
          <button type="button" className={buttonClassName()}>
            Cancel
          </button>
          <button type="button" disabled className={buttonClassName()}>
            Not yet
          </button>
        </div>
      </Section>

      <Section id="stat-tile" title="StatTile">
        <StatGrid>
          <StatTile
            featured
            label="Win rate"
            value="64%"
            delta={{ text: "+6 pts vs last season", tone: "positive" }}
            trend={[48, 52, 50, 55, 58, 61, 60, 64]}
          />
          <StatTile
            label="Goals per match"
            value="2.8"
            delta={{ text: "+0.4 vs last season", tone: "positive" }}
            trend={[2.1, 2.4, 2.2, 2.6, 3.1, 2.8]}
          />
          <StatTile
            label="Conceded per match"
            value="1.3"
            delta={{ text: "+0.2 vs last season", tone: "negative" }}
          />
          <StatTile
            label="Matches"
            value="47"
            delta={{ text: "Same as last season", tone: "neutral" }}
          />
        </StatGrid>
      </Section>

      <Section id="record-strip" title="RecordStrip">
        <RecordStrip
          record={{
            wins: 4,
            draws: 1,
            losses: 2,
            goalsFor: 17,
            goalsAgainst: 11,
            winPercentage: 57,
          }}
        />
      </Section>

      <Section id="tale-of-the-tape" title="TaleOfTheTape">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <TaleOfTheTape
            caption="Two squad members"
            names={["Kopite Kev", "Wingback Wes"]}
            rows={TAPE_ROWS}
          />
          <TaleOfTheTape
            caption="Two clubs"
            names={["A Bloo Bloo", "Northside Athletic"]}
            rows={TAPE_ROWS}
            right="opponent"
          />
        </div>
      </Section>

      <Section id="ai-writeup" title="AiWriteup">
        <div className="grid gap-4 lg:grid-cols-2">
          <AiWriteup
            label="Session recap"
            writtenAt={minutesAgo(20)}
            text={
              "Three wins from five and a night Kopite Kev will want framed.\n\nHe scored four, set up two more and took man of the match twice. The one blot was a 1-3 loss in the fourth match, where we had 5 shots to their 14."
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

      <Section id="milestone-list" title="MilestoneList">
        <MilestoneList milestones={SAMPLE_MILESTONES} />
      </Section>

      <Section id="club-leaders" title="ClubLeaders">
        <ClubLeaders boards={SAMPLE_LEADERS} subtitle="EA's career totals." />
      </Section>

      <Section id="player-name" title="PlayerName">
        <div className="flex flex-wrap gap-6">
          <PlayerName name="Kopite Kev" positionGroup="Forward" />
          <PlayerName name="TrentBoi_99" />
          <PlayerName name="Old Timer" positionGroup="Defender" former />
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

      <Section id="tab-nav" title="TabNav, Disclosure and MoreLink">
        <TabNav
          label="Example tabs"
          current="overview"
          tabs={[
            { id: "overview", label: "Overview", to: "?" },
            { id: "passing", label: "Passing", to: "?tab=passing" },
            { id: "matches", label: "Matches", to: "?tab=matches" },
          ]}
        />
        <Disclosure label="More of what they add" className="mt-6">
          <p>What was folded away.</p>
        </Disclosure>
        <MoreLink to="/matches" className="mt-4">
          Read about this session
        </MoreLink>
      </Section>

      <Section id="tag" title="Tag">
        <div className="flex flex-wrap gap-3">
          <Tag>Performance</Tag>
          <Tag>Pass %</Tag>
          <SmallSampleTag />
        </div>
      </Section>

      <Section id="versus-bars" title="VersusBars, StandingWord and MixBar">
        <div className="grid gap-6 bg-shale-900 p-4 lg:grid-cols-2">
          <VersusBars
            label="Example figures"
            rows={[
              {
                id: "dribbles",
                title: "Defenders beaten",
                aside: <StandingWord standing="muchBetter" />,
                bars: [
                  {
                    label: "Kabeeble",
                    value: 3.87,
                    text: "3.87",
                    tone: "good",
                  },
                  {
                    label: "Typical forward",
                    value: 2.35,
                    text: "2.35",
                    tone: "other",
                  },
                ],
              },
              {
                id: "passesFailed",
                title: "Passes gone astray",
                aside: <StandingWord standing="worse" />,
                bars: [
                  { label: "Kabeeble", value: 7.13, text: "7.13", tone: "bad" },
                  {
                    label: "Typical forward",
                    value: 5.01,
                    text: "5.01",
                    tone: "other",
                  },
                ],
              },
              {
                id: "tackles",
                title: "3 or more tackles won",
                aside: <SmallSampleTag />,
                bars: [
                  {
                    label: "When they do",
                    value: 67,
                    text: "67%",
                    note: "of 12",
                    tone: "good",
                  },
                  {
                    label: "When they don't",
                    value: 31,
                    text: "31%",
                    note: "of 42",
                    tone: "other",
                  },
                ],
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
            title="Goals by match"
            subtitle="Last 10 competitive matches"
            legend={<ChartLegend entries={GOAL_SERIES} />}
          >
            <LineChart
              label="Goals for and against by match"
              labels={MATCH_LABELS}
              series={GOAL_SERIES}
            />
          </ChartFrame>
          <ChartFrame title="Top scorers" subtitle="This season">
            <BarChart
              label="Goals by squad member"
              data={SQUAD.map((r) => ({
                id: r.name,
                label: r.name,
                value: r.goals,
              })).sort((a, b) => b.value - a.value)}
            />
          </ChartFrame>
          <ChartFrame
            title="Goal contributions"
            subtitle="Goals and assists by match played"
            legend={<ChartLegend entries={CONTRIBUTION_SERIES} mark="box" />}
          >
            <StackedColumnChart
              label="Goals and assists by match played"
              labels={APPEARANCE_DATES}
              series={CONTRIBUTION_SERIES}
            />
          </ChartFrame>
          <ChartFrame title="Our division" subtitle="Each move up and down">
            <StepChart
              label="Division over time"
              levels={DIVISION_LEVELS}
              points={DIVISION_STEPS}
              endLabel="Now"
              markerLabels={{
                up: "Promotion",
                down: "Relegation",
                reset: "Season reset",
              }}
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
          title="No matches yet"
          description="Matches appear here a few minutes after full time, once the next check picks them up."
        />
      </Section>

      <Section id="date-range-picker" title="DateRangePicker">
        <DateRangePickerExample />
      </Section>

      <Section id="loading" title="Loading">
        <LoadingState label="Loading matches" />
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
