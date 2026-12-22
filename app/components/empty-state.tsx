import type { ReactNode } from "react";

type EmptyStateProps = {
  /** What is missing, plainly: "No Matches yet". */
  title: string;
  /** What will fill it or what to do next. */
  description?: ReactNode;
  /** Optional next step, e.g. a link to another page. */
  action?: ReactNode;
};

/** Placeholder for a section with nothing to show. */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 bg-shale-900 p-5 sm:p-8">
      <p className="font-bold text-ink text-xl leading-tight">{title}</p>
      {description && (
        <p className="max-w-prose text-ink-soft">{description}</p>
      )}
      {action}
    </div>
  );
}
