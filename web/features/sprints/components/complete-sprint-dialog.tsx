"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { ID, Sprint } from "@/types";

import { FormError } from "./form-error";
import {
  useCompleteSprint,
  type CompleteSprintDestination,
} from "../hooks";
import { formatSprintRange, pluralize, sprintSelectOptions } from "../lib";

type Choice = "backlog" | "next_sprint" | "another";

export interface CompleteSprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: ID;
  sprint: Sprint;
  /** Every sprint in the project, used to offer a destination sprint. */
  sprints: Sprint[];
  unfinishedCount: number;
  onCompleted?: (destination: CompleteSprintDestination) => void;
}

interface RadioCardProps {
  checked: boolean;
  disabled?: boolean;
  title: string;
  description: string;
  onSelect: () => void;
}

function RadioCard({
  checked,
  disabled = false,
  title,
  description,
  onSelect,
}: RadioCardProps) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
        checked ? "border-primary bg-primary/5" : "border-border hover:bg-accent/40",
        disabled && "cursor-not-allowed opacity-60 hover:bg-transparent",
      )}
    >
      <input
        type="radio"
        name="complete-sprint-destination"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
      />
      <span
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
          checked ? "border-primary" : "border-input",
        )}
        aria-hidden
      >
        {checked ? <span className="size-2 rounded-full bg-primary" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

/**
 * Complete an active sprint and choose where unfinished issues go:
 * Backlog, Next sprint, or Another sprint (spec §11).
 */
function CompleteSprintDialog({
  open,
  onOpenChange,
  projectId,
  sprint,
  sprints,
  unfinishedCount,
  onCompleted,
}: CompleteSprintDialogProps) {
  const completeSprint = useCompleteSprint(projectId);

  const plannedSprints = React.useMemo(
    () =>
      sprints.filter(
        (item) => item.id !== sprint.id && item.status === "planned",
      ),
    [sprints, sprint.id],
  );
  const otherSprints = React.useMemo(
    () =>
      sprints.filter(
        (item) => item.id !== sprint.id && item.status !== "completed",
      ),
    [sprints, sprint.id],
  );
  const hasNextPlanned = plannedSprints.length > 0;

  const [choice, setChoice] = React.useState<Choice>("backlog");
  const [anotherId, setAnotherId] = React.useState<string>(
    () => otherSprints[0]?.id ?? "",
  );
  const [validation, setValidation] = React.useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation(null);
    let destination: CompleteSprintDestination;
    if (choice === "backlog") {
      destination = "backlog";
    } else if (choice === "next_sprint") {
      if (!hasNextPlanned) {
        setValidation("There is no planned sprint to move unfinished issues to.");
        return;
      }
      destination = "next_sprint";
    } else {
      if (!anotherId) {
        setValidation("Choose a destination sprint.");
        return;
      }
      destination = `sprint:${anotherId}`;
    }

    completeSprint.mutate(
      { sprintId: sprint.id, moveUnfinishedTo: destination },
      {
        onSuccess: (result) => {
          toast.success(`Sprint “${sprint.name}” completed`, {
            description: `${result.moved_issues} ${pluralize(
              result.moved_issues,
              "issue",
            )} moved.`,
          });
          onCompleted?.(destination);
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error("Could not complete sprint", {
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
        !completeSprint.isPending ? onOpenChange(next) : undefined
      }
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Complete “{sprint.name}”</DialogTitle>
          <DialogDescription>
            {formatSprintRange(sprint.start_date, sprint.end_date)} ·{" "}
            {unfinishedCount} unfinished{" "}
            {pluralize(unfinishedCount, "issue")}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-sm text-foreground">
            Where should unfinished issues go?
          </p>
          <div className="space-y-2" role="radiogroup" aria-label="Unfinished issue destination">
            <RadioCard
              checked={choice === "backlog"}
              title="Backlog"
              description="Return unfinished issues to the project backlog."
              onSelect={() => setChoice("backlog")}
            />
            <RadioCard
              checked={choice === "next_sprint"}
              disabled={!hasNextPlanned}
              title="Next sprint"
              description={
                hasNextPlanned
                  ? `Move to “${plannedSprints[0]?.name}”.`
                  : "No planned sprint is available."
              }
              onSelect={() => setChoice("next_sprint")}
            />
            <RadioCard
              checked={choice === "another"}
              disabled={otherSprints.length === 0}
              title="Another sprint"
              description="Choose a specific planned or active sprint."
              onSelect={() => setChoice("another")}
            />
          </div>

          {choice === "another" && otherSprints.length > 0 ? (
            <SearchableSelect
              value={anotherId || null}
              onValueChange={(value) => setAnotherId(value ?? "")}
              options={sprintSelectOptions(otherSprints)}
              placeholder="Select a sprint"
              searchPlaceholder="Search sprints…"
              aria-label="Destination sprint"
            />
          ) : null}

          {validation ? (
            <p role="alert" className="text-xs text-destructive">
              {validation}
            </p>
          ) : null}
          <FormError error={completeSprint.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={completeSprint.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={completeSprint.isPending}>
              {completeSprint.isPending ? "Completing…" : "Complete sprint"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CompleteSprintDialog };
