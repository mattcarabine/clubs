import { useSearchParams } from "react-router";

import { JOB_WORDS, type Job } from "~/lib/domain";
import { ALL_JOBS, parseStatsFilter, writeStatsFilter } from "~/stats/filter";

import { Chip, ChipGroup } from "./chip";
import { ScrollRail } from "./scroll-rail";

type JobPickerProps = {
  /** The Jobs on offer, the page's default first. */
  jobs: readonly Job[];
  /** The one the page counts; null for every Job together. */
  value: Job | null;
  onChange: (next: Job | null) => void;
  /** Adds an "All jobs" chip last. */
  allowAll?: boolean;
};

/**
 * One chip per Job (CLUBS-107), one always pressed: what a page about one or
 * two Squad Members counts. Presentational: `JobFilter` wires it to `?job=`.
 */
export function JobPicker({
  jobs,
  value,
  onChange,
  allowAll = false,
}: JobPickerProps) {
  return (
    <ChipGroup label="Job">
      {jobs.map((job) => (
        <Chip
          key={job}
          pressed={value === job}
          title={`Only their matches ${JOB_WORDS[job].where}`}
          onClick={() => onChange(job)}
        >
          {JOB_WORDS[job].label}
        </Chip>
      ))}
      {allowAll && (
        <Chip
          pressed={value === null}
          title="Every match, whatever job they did"
          onClick={() => onChange(null)}
        >
          All jobs
        </Chip>
      )}
    </ChipGroup>
  );
}

/**
 * `JobPicker` in its own strip, kept in the address as `?job=` (the page's
 * default leaves it clean). Nothing with only one thing to pick.
 */
export function JobFilter({
  jobs,
  value,
  allowAll = false,
}: Omit<JobPickerProps, "onChange">) {
  const [, setSearchParams] = useSearchParams();
  if (jobs.length + Number(allowAll) < 2) return null;
  const pick = (job: Job | null) =>
    setSearchParams(
      (params) =>
        writeStatsFilter(params, {
          ...parseStatsFilter(params),
          job: job === jobs[0] ? undefined : (job ?? ALL_JOBS),
        }),
      { preventScrollReset: true },
    );
  return (
    <div className="mb-6 border-shale-700 border-t-2 bg-shale-900">
      <ScrollRail className="px-3 py-3 sm:px-4">
        <JobPicker
          jobs={jobs}
          value={value}
          onChange={pick}
          allowAll={allowAll}
        />
      </ScrollRail>
    </div>
  );
}
