/** Turns a profile's figures into `VersusBars` rows, one way for every tab. */
import {
  StandingWord,
  type VersusBar,
  type VersusRow,
  type VersusTone,
} from "~/components";
import { JOB_WORDS, type Job } from "~/lib/domain";
import { formatPercentage } from "~/lib/number-format";
import { capitalise } from "~/lib/text";
import {
  EVENT_STATS,
  type EventStatId,
  formatEventStat,
  type PlayerEventProfile,
  type Standing,
  type TeamShare,
} from "~/stats/event-stats";

/** Whose figures they are, and who they are set beside. */
export type Versus = {
  /** The squad member. */
  name: string;
  /** "typical forward", or "typical opponent" when no job is known. */
  against: string;
};

/** Who the yardstick is, for the job counted. */
export function typicalOpponent(job: Job | null): string {
  return job ? `typical ${JOB_WORDS[job].player}` : "typical opponent";
}

/** Under a heading whose figures sit beside a typical opponent's. */
export function yardstickNote({ against }: Versus): string {
  return `Per 90 minutes unless it is a %, beside a ${against} we've played.`;
}

const STANDING_TONE: Record<Standing, VersusTone> = {
  muchBetter: "good",
  better: "good",
  level: "plain",
  worse: "bad",
  muchWorse: "bad",
};

/** A figure over the same one for a typical opponent, where there is one. */
export function yardstickRow(
  { name, against }: Versus,
  line: {
    id: string;
    title: string;
    description?: string;
    value: number | null;
    yardstick: number | null;
    standing: Standing | null;
    format: (value: number | null) => string;
  },
): VersusRow {
  const { id, title, description, value, yardstick, standing, format } = line;
  const bars: VersusBar[] = [
    {
      label: name,
      value,
      text: format(value),
      tone: standing ? STANDING_TONE[standing] : "plain",
    },
  ];
  if (yardstick !== null) {
    bars.push({
      label: capitalise(against),
      value: yardstick,
      text: format(yardstick),
      tone: "other",
    });
  }
  return {
    id,
    title,
    description,
    aside: standing ? (
      <StandingWord standing={standing} />
    ) : (
      yardstick === null && (
        <span className="font-normal text-ink-muted text-sm">
          No {against} to compare with
        </span>
      )
    ),
    bars,
  };
}

/** The rows for some of their Event Stats, in the order given. */
export function statRows(
  versus: Versus,
  events: PlayerEventProfile,
  ids: readonly EventStatId[],
): VersusRow[] {
  return ids.map((id) =>
    yardstickRow(versus, {
      ...events.lines[id],
      title: EVENT_STATS[id].label,
      description: EVENT_STATS[id].description,
      format: (value) => formatEventStat(id, value),
    }),
  );
}

const SHARE_TITLE: Record<TeamShare["id"], string> = {
  goals: "Of our goals, scored or set up",
  shotsOnTarget: "Of our shots on target",
  ballWon: "Of the ball we won back",
  ballLost: "Of the ball we lost",
};

/** Their part of what the team did, beside an equal split of our players' minutes. */
export function shareRows(
  name: string,
  { teamShares: { shares, evenShare } }: PlayerEventProfile,
  ids: readonly TeamShare["id"][],
): VersusRow[] {
  return shares
    .filter(({ id }) => ids.includes(id))
    .map(({ id, share, own, team }) => {
      const bars: VersusBar[] = [
        {
          label: name,
          value: share,
          text: formatPercentage(share),
          note: `(${own} of ${team})`,
          tone: "plain",
        },
      ];
      // One goal can count for its scorer and both passers, so an even share
      // of the minutes is no yardstick for goals.
      if (id !== "goals" && evenShare !== null) {
        bars.push({
          label: "An even share",
          value: evenShare,
          text: formatPercentage(evenShare),
          tone: "other",
        });
      }
      return { id, title: SHARE_TITLE[id], bars };
    });
}
