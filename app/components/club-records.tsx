import { Link } from "react-router";

import { londonDateKey } from "~/lib/london-time";
import { fadeAttributes, useScrollFade } from "~/lib/use-scroll-fade";
import type { ClubRecord, RecordWhen } from "~/stats/club-records";

import { SectionHeading } from "./headings";
import { LondonTime } from "./london-time";
import { Tag } from "./tag";

/**
 * Our Club's records since records began (CLUBS-77): what each is, its figure,
 * where it came from and when. A run still going is tagged "Still going", and
 * the low points (heaviest defeat, longest winless run) sit under a `loss`
 * rule. On phones one row of compact boards (no dates) that scrolls sideways
 * (its clipped edge fades); a grid from `sm`. The whole board links to the
 * Match or Session when there is one. Hidden with none.
 */
export function ClubRecords({
  records,
  subtitle,
}: {
  records: readonly ClubRecord[];
  subtitle?: string;
}) {
  const [ref, edges] = useScrollFade<HTMLUListElement>();
  if (records.length === 0) return null;
  return (
    <section aria-label="Club records">
      <SectionHeading title="Club records" subtitle={subtitle} />
      <ul
        ref={ref}
        {...fadeAttributes(edges)}
        className="scroll-fade flex snap-x gap-4 overflow-x-auto [scrollbar-width:none] sm:grid sm:grid-cols-3 sm:gap-x-6 sm:gap-y-5 sm:overflow-visible lg:grid-cols-4 xl:grid-cols-6"
      >
        {records.map((record) => (
          <RecordTile key={record.id} record={record} />
        ))}
      </ul>
    </section>
  );
}

function RecordTile({ record }: { record: ClubRecord }) {
  const body = (
    <>
      <h3 className="text-ink-soft text-sm leading-snug">{record.label}</h3>
      <span className="mt-1 block font-display font-extrabold text-4xl leading-none group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4 sm:text-5xl">
        {record.figure}
      </span>
      <span className="mt-1.5 truncate text-ink-soft text-sm leading-snug sm:line-clamp-2 sm:whitespace-normal">
        {record.note}
      </span>
      {record.when && (
        <span className="mt-0.5 hidden text-ink-muted text-sm sm:block">
          <When when={record.when} />
        </span>
      )}
      {record.ongoing && (
        <span className="mt-1.5">
          <Tag>Still going</Tag>
        </span>
      )}
    </>
  );
  const className = `flex min-w-0 flex-1 flex-col border-t-2 pt-2.5 ${record.low ? "border-loss" : "border-shale-600"}`;
  return (
    <li className="flex w-36 shrink-0 snap-start sm:w-auto">
      {record.href ? (
        <Link to={record.href} className={`group ${className}`}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}

/** A moment, a day, or a run's days ("Wed 14 Oct – Sat 17 Oct", one day when it fits in one). */
function When({ when }: { when: RecordWhen }) {
  if (when.kind !== "span") {
    return <LondonTime date={when.at} format={when.kind} />;
  }
  if (londonDateKey(when.from) === londonDateKey(when.to)) {
    return <LondonTime date={when.from} format="day" />;
  }
  return (
    <span>
      <LondonTime date={when.from} format="day" /> –{" "}
      <LondonTime date={when.to} format="day" />
    </span>
  );
}
