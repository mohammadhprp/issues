"use client";

import { CalendarRange } from "lucide-react";

import { DatePicker } from "@/components/ui/date-picker";
import type { ReportRange } from "@/features/reports/api";
import { RANGE_OPTIONS, defaultCustomRange } from "@/features/reports/lib";
import { cn } from "@/lib/utils";

export interface RangePickerProps {
  range: ReportRange;
  onChange: (range: ReportRange) => void;
  className?: string;
}

/**
 * URL-driven date filter: 7d / 30d / 90d / current quarter / custom range.
 * The preset group behaves like a segmented control with `aria-pressed` state;
 * custom exposes from/to pickers (spec §12 Date filters, §57).
 */
function RangePicker({ range, onChange, className }: RangePickerProps) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div
        role="group"
        aria-label="Report date range"
        className="inline-flex h-8 items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5"
      >
        {RANGE_OPTIONS.map((option) => {
          const active = range.key === option.key;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (option.key === "custom") {
                  onChange(
                    range.key === "custom" ? range : defaultCustomRange(),
                  );
                } else {
                  onChange({ key: option.key });
                }
              }}
              className={cn(
                "rounded-[5px] px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors",
                "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
                active && "bg-background text-foreground shadow-sm",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {range.key === "custom" ? (
        <div className="flex items-center gap-1.5">
          <CalendarRange className="size-3.5 text-muted-foreground" aria-hidden />
          <DatePicker
            value={range.from ?? null}
            onChange={(from) =>
              onChange({ key: "custom", from: from ?? undefined, to: range.to })
            }
            ariaLabel="Range start date"
            placeholder="Start"
            clearable={false}
            className="w-[9.5rem]"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <DatePicker
            value={range.to ?? null}
            onChange={(to) =>
              onChange({ key: "custom", from: range.from, to: to ?? undefined })
            }
            ariaLabel="Range end date"
            placeholder="End"
            clearable={false}
            className="w-[9.5rem]"
          />
        </div>
      ) : null}
    </div>
  );
}

export { RangePicker };
