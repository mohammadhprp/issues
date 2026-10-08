"use client";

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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ID, Sprint } from "@/types";

import { FormError } from "./form-error";
import { useUpdateSprint } from "../hooks";
import { toDateInput } from "../lib";

export interface EditSprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: ID;
  sprint: Sprint;
}

/** Edit a sprint's name, goal and dates (not allowed once completed). */
function EditSprintDialog({
  open,
  onOpenChange,
  projectId,
  sprint,
}: EditSprintDialogProps) {
  const updateSprint = useUpdateSprint(projectId, sprint.id);
  const [name, setName] = React.useState(sprint.name);
  const [goal, setGoal] = React.useState(sprint.goal ?? "");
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
    if (!name.trim()) {
      setValidation("A sprint name is required.");
      return;
    }
    if ((startDate && !endDate) || (!startDate && endDate)) {
      setValidation("Provide both a start and end date, or leave both empty.");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setValidation("The end date must be on or after the start date.");
      return;
    }
    updateSprint.mutate(
      {
        name: name.trim(),
        goal: goal.trim(),
        start_date: startDate ?? "",
        end_date: endDate ?? "",
      },
      {
        onSuccess: (updated) => {
          toast.success(`Sprint “${updated.name}” updated`);
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error("Could not update sprint", {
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
        !updateSprint.isPending ? onOpenChange(next) : undefined
      }
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sprint details</DialogTitle>
          <DialogDescription>
            Update the sprint name, goal and date range.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="edit-sprint-name"
              className="text-sm font-medium text-foreground"
            >
              Name
            </label>
            <Input
              id="edit-sprint-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="edit-sprint-goal"
              className="text-sm font-medium text-foreground"
            >
              Goal
            </label>
            <Textarea
              id="edit-sprint-goal"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="What should this sprint achieve?"
            />
          </div>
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
          {validation ? (
            <p role="alert" className="text-xs text-destructive">
              {validation}
            </p>
          ) : null}
          <FormError error={updateSprint.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={updateSprint.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={updateSprint.isPending}>
              {updateSprint.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { EditSprintDialog };
