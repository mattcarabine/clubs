import { SmallSampleTag, usePickJob } from "~/components";
import { JOB_WORDS, type Job } from "~/lib/domain";
import { formatCount, formatPercentage } from "~/lib/number-format";
import type { JobProfile } from "~/stats";
import { isSmallJobSample } from "~/stats/jobs";

/**
 * The jobs a squad member has done, most first, each with how many matches
 * and how often we won: the one switch for what the whole profile counts,
 * kept in the address as `?job=`. Nothing with only one job to pick.
 */
export function JobTiles({
  jobs,
  value,
}: {
  jobs: readonly JobProfile[];
  value: Job | null;
}) {
  const pick = usePickJob(jobs.map(({ job }) => job));
  if (jobs.length < 2) return null;
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Job</legend>
      <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap">
        {jobs.map(({ job, totals, winPercentage }) => {
          const chosen = job === value;
          return (
            <button
              key={job}
              type="button"
              aria-pressed={chosen}
              onClick={() => pick(job)}
              className={`flex flex-col items-start border-b-4 px-3 py-2.5 text-left transition-colors sm:min-w-52 sm:px-5 ${
                chosen
                  ? "border-ink bg-shale-800"
                  : "border-transparent bg-shale-900 hover:bg-shale-800"
              }`}
            >
              <span
                className={`block font-bold sm:text-lg ${chosen ? "text-ink" : "text-ink-soft"}`}
              >
                {JOB_WORDS[job].label}
              </span>
              <span className="block text-ink-soft text-sm">
                {formatCount(totals.appearances, "match", "matches")}
                {winPercentage !== null &&
                  `, won ${formatPercentage(winPercentage)}`}
              </span>
              {isSmallJobSample(totals.appearances) && (
                <span className="mt-1">
                  <SmallSampleTag />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
