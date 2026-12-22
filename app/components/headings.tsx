import type { ReactNode } from "react";

type HeadingProps = {
  title: string;
  /** Beside the h1, e.g. a FormBadge on a profile. */
  badge?: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned on desktop, below on phones, e.g. a control for the section. */
  aside?: ReactNode;
};

/** The page's h1, in the display face at its biggest. One per page. */
export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="wrap-anywhere font-display font-extrabold text-5xl text-ink leading-none sm:text-score-lg">
      {children}
    </h1>
  );
}

/** The page's h1 with a line on what it covers. */
export function PageHeader({ title, badge, subtitle, aside }: HeadingProps) {
  const heading = <PageTitle>{title}</PageTitle>;
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {badge ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {heading}
            {badge}
          </div>
        ) : (
          heading
        )}
        {subtitle && <p className="mt-3 text-ink-soft text-lg">{subtitle}</p>}
      </div>
      {aside}
    </header>
  );
}

/** The first sentence of a Session's recap, set large under its record. */
export function PageLede({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 max-w-[60ch] text-ink-soft text-xl leading-snug lg:text-2xl">
      {children}
    </p>
  );
}

/** An h2 for a section within a page. */
export function SectionHeading({ title, subtitle, aside }: HeadingProps) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="font-bold text-2xl text-ink leading-tight">{title}</h2>
        {subtitle && (
          <p className="mt-1 text-base text-ink-muted">{subtitle}</p>
        )}
      </div>
      {aside}
    </div>
  );
}
