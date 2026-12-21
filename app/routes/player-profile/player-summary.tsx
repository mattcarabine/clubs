import type { Writeup } from "~/ai/writeups";
import { AiWriteup, SectionHeading } from "~/components";
import { JOB_WORDS, type Job } from "~/lib/domain";

/**
 * "Player summary" (CLUBS-94): how a Squad Member does the Job the page
 * counts, in words, from every recorded Match in it. Rewritten after a week
 * they played in; the page leaves it out until there is one.
 */
export function PlayerSummary({
  name,
  job,
  summary,
}: {
  name: string;
  job: Job;
  summary: Writeup;
}) {
  const { where } = JOB_WORDS[job];
  return (
    <section aria-label="Player summary" className="mb-8">
      <SectionHeading
        title="Player summary"
        subtitle={`How ${name} plays ${where}, from every match on record. The filters don't change this.`}
      />
      <AiWriteup
        label={`Player summary ${where}`}
        text={summary.text}
        writtenAt={summary.writtenAt}
      />
    </section>
  );
}
