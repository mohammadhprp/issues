"use client";

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

export interface CalendarProps {
  value?: Date | null;
  onSelect?: (date: Date | null) => void;
  className?: string;
}

/** Compact month calendar built on date-fns (no external day-picker needed). */
function Calendar({ value, onSelect, className }: CalendarProps) {
  const [month, setMonth] = React.useState<Date>(value ?? new Date());

  const days = React.useMemo(() => {
    const start = startOfWeek(startOfMonth(month));
    const end = endOfWeek(endOfMonth(month));
    return eachDayOfInterval({ start, end });
  }, [month]);

  return (
    <div className={cn("w-[17rem] select-none", className)}>
      <div className="mb-2 flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Previous month"
          onClick={() => setMonth((m) => subMonths(m, 1))}
        >
          <ChevronLeft />
        </Button>
        <span className="text-sm font-medium">{format(month, "MMMM yyyy")}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Next month"
          onClick={() => setMonth((m) => addMonths(m, 1))}
        >
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5" role="grid">
        {WEEKDAYS.map((day, index) => (
          <div
            key={`${day}-${index}`}
            role="columnheader"
            aria-label={day}
            className="flex h-7 items-center justify-center text-2xs font-medium text-muted-foreground"
          >
            {day}
          </div>
        ))}
        {days.map((day) => {
          const selected = value ? isSameDay(day, value) : false;
          const outside = !isSameMonth(day, month);
          return (
            <button
              key={day.toISOString()}
              type="button"
              role="gridcell"
              aria-selected={selected}
              aria-label={format(day, "d MMMM yyyy")}
              onClick={() => onSelect?.(day)}
              className={cn(
                "flex h-8 items-center justify-center rounded-md text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
                outside && "text-muted-foreground/50",
                isToday(day) && !selected && "font-semibold text-primary",
                selected && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DatePickerProps {
  value?: string | null;
  onChange?: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Allow clearing the selected date. */
  clearable?: boolean;
  ariaLabel?: string;
}

/**
 * Date picker storing a `YYYY-MM-DD` string (matching the API contract).
 * Renders a popover calendar with a clear action.
 */
function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled,
  className,
  clearable = true,
  ariaLabel = "Select date",
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const parsed = value ? parseISO(value) : null;

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn(
              "flex-1 justify-start gap-2 font-normal",
              !value && "text-muted-foreground",
            )}
          >
            <CalendarIcon className="size-3.5 text-muted-foreground" />
            {parsed ? format(parsed, "d MMM yyyy") : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3">
          <Calendar
            value={parsed}
            onSelect={(date) => {
              onChange?.(date ? format(date, "yyyy-MM-dd") : null);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {clearable && value ? (
        <IconButton
          variant="ghost"
          size="icon-sm"
          label="Clear date"
          icon={<X />}
          onClick={() => onChange?.(null)}
          disabled={disabled}
        />
      ) : null}
    </div>
  );
}

export { Calendar, DatePicker };
