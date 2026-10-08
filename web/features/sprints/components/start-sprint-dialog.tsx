"use client";

import { AlertTriangle } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ID, Sprint } from "@/types";

import { FormError } from "./form-error";
import { useStartSprint } from "../hooks";
import { toDateInput } from "../lib";

export interface StartSprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: ID;
  sprint: Sprint;
  /** The project's other active sprint, if any (one active sprint per project). */
  anotherActiveSprint?: Sprint | null;
}

/**
 * Start a planned sprint. Starting requires dates and fails if another sprint
 * is already active — the backend conflict is surfaced inline.
 */
function StartSprintDialog({
  open,
  onOpenChange,
  projectId,
  sprint,
  anotherActiveSprint = null,
}: StartSprintDialogProps) {
  const startSprint = useStartSprint(projectId);
  const [startDate, setStartDate] = React.useState<string | null>(() =>
    toDateInput(sprint.start_date),
  );
  const [endDate, setEndDate] = React.useState<string | null>(() =>
    toDateInput(sprint.end_date),
  );
  const [validation, setValidation] = React.useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation(null);
    if (!startDate || !endDate) {
      setValidation("Sprint start and end dates are required to start.");
      return;
    }
    if (endDate < startDate) {
      setValidation("The end date must be on or after the start date.");
      return;
    }
    startSprint.mutate(
      { sprintId: sprint.id, input: { start_date: startDate, end_date: endDate } },
      {
        onSuccess: (updated) => {
          toast.success(`Sprint “${updated.name}” started`);
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error("Could not start sprint", {
            description: error instanceof Error ? error.message : undefined,
          });
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) =>
        !startSprint.isPending ? onOpenChange(next) : undefined
      }
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start “{sprint.name}”</DialogTitle>
          <DialogDescription>
            Starting a sprint snapshots the committed story points and moves it to
            the active state.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">
                Start date
              </span>
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="Start date"
                ariaLabel="Sprint start date"
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">
                End date
              </span>
              <DatePicker
                value={endDate}
                onChange={setEndDate}
                placeholder="End date"
                ariaLabel="Sprint end date"
              />
            </div>
          </div>

          {anotherActiveSprint ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning"
            >
              <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
              <span>
                “{anotherActiveSprint.name}” is already active. Only one sprint
                can be active at a time — complete it before starting another.
              </span>
            </p>
          ) : null}

          {validation ? (
            <p role="alert" className="text-xs text-destructive">
              {validation}
            </p>
          ) : null}
          <FormError error={startSprint.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={startSprint.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={startSprint.isPending || Boolean(anotherActiveSprint)}
            >
              {startSprint.isPending ? "Starting…" : "Start sprint"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { StartSprintDialog };
