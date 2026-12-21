import { useId, useState, useSyncExternalStore } from "react";

import {
  type CalendarDate,
  type CalendarMonth,
  calendarMonthOf,
  formatCalendarRange,
  londonDateKey,
} from "~/lib/london-time";
import {
  ALL_DATES_LABEL,
  type CalendarRange,
  DATE_PRESET_LABEL,
  DATE_PRESETS,
  type DatePreset,
  type DateRange,
  dateRangeLabel,
  presetRange,
} from "~/stats/filter";

import { buttonClassName } from "./button";
import { chipClassName } from "./chip";
import {
  Popover,
  PopoverCaret,
  PopoverTitle,
  popoverTriggerProps,
  usePopover,
} from "./popover";
import {
  type CalendarSelection,
  orderedRange,
  RangeCalendar,
} from "./range-calendar";

type DateRangePickerProps = {
  /** The applied range, which the trigger names. */
  value: DateRange;
  /** Days before it are muted in the calendar: no Match was recorded then. */
  firstMatchDate?: CalendarDate | null;
  onApply: (range: DateRange) => void;
};

/**
 * The date filter: a button naming the applied range ("Last 30 days",
 * "5 Oct – 12 Oct") that opens a modal popover with the presets and a
 * calendar. Nothing changes until Apply; Cancel, Esc or a click outside
 * discards the draft, and focus returns to the button.
 *
 * From `sm` up the popover drops below the button, presets down the left and
 * (from `md`) two months side by side. On phones it is a bottom sheet:
 * presets as a chip row, one month, and a sticky Apply.
 */
export function DateRangePicker({
  value,
  firstMatchDate,
  onApply,
}: DateRangePickerProps) {
  const popover = usePopover("input:checked");

  return (
    <>
      <button
        {...popoverTriggerProps(popover)}
        className={
          value.kind === "all"
            ? // The FilterBar's rail clips on phones, so the outline goes inside.
              `${buttonClassName()} focus-visible:-outline-offset-4`
            : chipClassName(true)
        }
      >
        {dateRangeLabel(value)}
        <PopoverCaret className="mb-0.5 ml-1.5 inline-block h-1.5 w-2.5" />
      </button>
      <Popover popover={popover} label="Choose dates">
        <PickerPanel
          key={popover.opens}
          value={value}
          firstMatchDate={firstMatchDate}
          onApply={(range) => {
            popover.close();
            onApply(range);
          }}
          onCancel={popover.close}
        />
      </Popover>
    </>
  );
}

/** What is picked but not yet applied: like `DateRange`, but a custom range can be half-picked. */
type Draft =
  | { kind: "all" }
  | { kind: "preset"; preset: DatePreset }
  | { kind: "custom"; from?: CalendarDate; to?: CalendarDate };

type PresetOption = "all" | DatePreset | "custom";

const PRESET_OPTIONS: readonly PresetOption[] = [
  "all",
  ...DATE_PRESETS,
  "custom",
];

const OPTION_LABEL: Record<PresetOption, string> = {
  all: ALL_DATES_LABEL,
  ...DATE_PRESET_LABEL,
  custom: "Custom range",
};

type PickerPanelProps = {
  value: DateRange;
  firstMatchDate?: CalendarDate | null;
  onApply: (range: DateRange) => void;
  onCancel: () => void;
};

/** The popover's contents, mounted on each open so the draft starts from the applied range. */
function PickerPanel({
  value,
  firstMatchDate,
  onApply,
  onCancel,
}: PickerPanelProps) {
  const [today] = useState(() => londonDateKey(new Date()));
  const months = useMediaQuery("(min-width: 768px)") ? 2 : 1;
  const [draft, setDraft] = useState<Draft>(value);
  const [lastMonth, setLastMonth] = useState<CalendarMonth>(() =>
    calendarMonthOf(draftRange(value, today)?.to ?? today),
  );
  const presetsId = useId();
  const hintId = useId();

  const selected: PresetOption =
    draft.kind === "preset" ? draft.preset : draft.kind;
  const range = draftRange(draft, today);
  const applied = toDateRange(draft);

  const choose = (option: PresetOption) => {
    switch (option) {
      case "all":
        setDraft({ kind: "all" });
        return;
      case "custom":
        // Keep the days already shown, so they can be adjusted.
        setDraft({ kind: "custom", ...range });
        return;
      default:
        setDraft({ kind: "preset", preset: option });
        // Show where the preset ends: today.
        setLastMonth(calendarMonthOf(today));
    }
  };

  const pick = (day: CalendarDate) =>
    setDraft(
      draft.kind === "custom" && draft.from && !draft.to
        ? { kind: "custom", ...orderedRange(draft.from, day) }
        : { kind: "custom", from: day },
    );

  return (
    <div className="sm:flex">
      <fieldset className="border-shale-700 sm:w-44 sm:shrink-0 sm:border-r">
        <legend className="sr-only">Range</legend>
        <PopoverTitle>Dates</PopoverTitle>
        <div className="flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] sm:flex-col sm:overflow-visible sm:px-4 sm:pb-4">
          {PRESET_OPTIONS.map((option) => (
            <label key={option} className="shrink-0">
              <input
                type="radio"
                name={presetsId}
                value={option}
                checked={selected === option}
                onChange={() => choose(option)}
                className="peer sr-only"
              />
              <span
                className={[
                  chipClassName(selected === option),
                  "flex cursor-pointer items-center sm:w-full",
                  "peer-focus-visible:-outline-offset-4 peer-focus-visible:outline-2 peer-focus-visible:outline-ink",
                ].join(" ")}
              >
                {OPTION_LABEL[option]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex min-w-0 flex-col">
        <div className="px-3 pt-1 pb-3 sm:px-5 sm:pt-4">
          <RangeCalendar
            months={months}
            lastMonth={lastMonth}
            onLastMonthChange={setLastMonth}
            selection={calendarSelection(draft, range)}
            today={today}
            firstMatchDate={firstMatchDate}
            onPick={pick}
          />
        </div>
        <div className="sticky bottom-0 mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-shale-700 border-t bg-shale-900 px-3 py-3 sm:px-5">
          <div className="mr-auto min-w-0">
            <p
              aria-live="polite"
              className="font-bold text-ink text-lg leading-tight"
            >
              {describeDraft(draft, range)}
            </p>
            <p id={hintId} className="text-ink-muted text-sm">
              UK days, both ends included.
            </p>
          </div>
          <div className="ml-auto flex gap-1">
            <button
              type="button"
              onClick={onCancel}
              className={buttonClassName()}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!applied}
              aria-describedby={hintId}
              onClick={() => applied && onApply(applied)}
              className={buttonClassName("primary")}
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The days a draft covers, or null for all dates or a half-picked range. */
function draftRange(draft: Draft, today: CalendarDate): CalendarRange | null {
  if (draft.kind === "preset") return presetRange(draft.preset, today);
  if (draft.kind === "custom" && draft.from && draft.to) {
    return { from: draft.from, to: draft.to };
  }
  return null;
}

function calendarSelection(
  draft: Draft,
  range: CalendarRange | null,
): CalendarSelection {
  if (range) return range;
  return draft.kind === "custom" && draft.from ? { from: draft.from } : null;
}

/** The draft as a filter value, or null while a custom range is half-picked. */
function toDateRange(draft: Draft): DateRange | null {
  if (draft.kind !== "custom") return draft;
  const { from, to } = draft;
  return from && to ? { kind: "custom", from, to } : null;
}

/** The footer's summary, read out as it changes. */
function describeDraft(draft: Draft, range: CalendarRange | null): string {
  switch (draft.kind) {
    case "all":
      return ALL_DATES_LABEL;
    case "preset":
      return range
        ? `${DATE_PRESET_LABEL[draft.preset]}: ${formatCalendarRange(range.from, range.to)}`
        : DATE_PRESET_LABEL[draft.preset];
    case "custom":
      if (range) return formatCalendarRange(range.from, range.to);
      return draft.from
        ? `From ${formatCalendarRange(draft.from, draft.from)}: pick the last day`
        : "Pick the first day";
  }
}

/** Whether a media query matches; false on the server. */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
