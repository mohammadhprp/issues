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
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ID } from "@/types";

import { FormError } from "./form-error";
import { useCreateSprint } from "../hooks";

export interface CreateSprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: ID;
}

/** Create a planned sprint. Dates are optional at creation but must pair up. */
function CreateSprintDialog({
  open,
  onOpenChange,
  projectId,
}: CreateSprintDialogProps) {
  const createSprint = useCreateSprint(projectId);
  const [name, setName] = React.useState("");
  const [goal, setGoal] = React.useState("");
  const [startDate, setStartDate] = React.useState<string | null>(null);
  const [endDate, setEndDate] = React.useState<string | null>(null);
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
    createSprint.mutate(
      {
        name: name.trim(),
        goal: goal.trim() || undefined,
        start_date: startDate,
        end_date: endDate,
      },
      {
        onSuccess: (sprint) => {
          toast.success(`Sprint “${sprint.name}” created`);
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error("Could not create sprint", {
            description:
              error instanceof Error ? error.message : undefined,
          });
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) =>
        !createSprint.isPending ? onOpenChange(next) : undefined
      }
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New sprint</DialogTitle>
          <DialogDescription>
            Create a planned sprint. You can add issues and start it once the
            dates are set.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="create-sprint-name"
              className="text-sm font-medium text-foreground"
            >
              Name
            </label>
            <Input
              id="create-sprint-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Sprint 6"
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="create-sprint-goal"
              className="text-sm font-medium text-foreground"
            >
              Goal <span className="text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="create-sprint-goal"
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
          <FormError error={createSprint.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createSprint.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createSprint.isPending}>
              {createSprint.isPending ? "Creating…" : "Create sprint"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CreateSprintDialog };
