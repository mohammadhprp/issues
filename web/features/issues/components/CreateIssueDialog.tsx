"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { AssigneePicker } from "@/components/domain/assignee-picker";
import { LabelPicker } from "@/components/domain/label-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { toast } from "@/components/ui/toast";
import { sprintSelectOptions } from "@/features/sprints/lib";
import { getIssueTypeMeta, getPriorityMeta } from "@/lib/issue-meta";
import { listLabels, listStatuses } from "@/lib/api/projects";
import { queryKeys } from "@/lib/query/keys";
import { ApiError } from "@/lib/api/client";
import type { CreateIssueInput } from "@/lib/api/issues";
import type { IssueType, Member, Project } from "@/types";

import { listSprints, listIssues } from "../api";
import { useCreateIssue } from "../hooks";

const formSchema = z.object({
  project_id: z.string().min(1, "Select a project"),
  title: z.string().trim().min(1, "Title is required").max(300, "Title is too long"),
  description: z.string().optional(),
  type: z.enum(["epic", "story", "task", "bug", "subtask"]),
  status_id: z.string().optional(),
  priority: z.enum(["urgent", "high", "medium", "low"]),
  assignee_id: z.string().nullable(),
  sprint_id: z.string().nullable(),
  epic_id: z.string().nullable(),
  parent_id: z.string().nullable(),
  story_points: z.string().optional(),
  due_date: z.string().nullable(),
  labels: z.array(z.string()),
});

type FormValues = z.infer<typeof formSchema>;

export interface CreateIssueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Project[];
  members: Member[];
  lockedProjectId: string | null;
  defaults?: Partial<CreateIssueInput>;
  openAfter: boolean;
  onOpenAfterChange: (value: boolean) => void;
  onCreated: (issueKey: string, projectId: string) => void;
}

/** Compact, keyboard-first create-issue dialog (spec §56 Workflow A). */
export function CreateIssueDialog({
  open,
  onOpenChange,
  projects,
  members,
  lockedProjectId,
  defaults,
  openAfter,
  onOpenAfterChange,
  onCreated,
}: CreateIssueDialogProps) {
  const firstProjectId = lockedProjectId ?? projects[0]?.id ?? "";

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      project_id: firstProjectId,
      title: "",
      description: "",
      type: defaults?.type ?? "task",
      status_id: defaults?.status_id ?? "",
      priority: defaults?.priority ?? "medium",
      assignee_id: defaults?.assignee_id ?? null,
      sprint_id: defaults?.sprint_id ?? null,
      epic_id: defaults?.epic_id ?? null,
      parent_id: defaults?.parent_id ?? null,
      story_points: defaults?.story_points != null ? String(defaults.story_points) : "",
      due_date: defaults?.due_date ?? null,
      labels: defaults?.labels ?? [],
    },
  });

  const projectId = watch("project_id");

  const statusesQuery = useQuery({
    queryKey: queryKeys.projects.statuses(projectId || "none"),
    queryFn: () => listStatuses(projectId),
    enabled: Boolean(projectId),
    staleTime: 5 * 60_000,
  });
  const labelsQuery = useQuery({
    queryKey: queryKeys.projects.labels(projectId || "none"),
    queryFn: () => listLabels(projectId),
    enabled: Boolean(projectId),
    staleTime: 5 * 60_000,
  });
  const sprintsQuery = useQuery({
    queryKey: queryKeys.projects.sprints(projectId || "none"),
    queryFn: () => listSprints(projectId),
    enabled: Boolean(projectId),
    staleTime: 5 * 60_000,
  });
  const epicsQuery = useQuery({
    queryKey: queryKeys.projects.issues(projectId || "none", { type: "epic" }),
    queryFn: () => listIssues(projectId, { type: ["epic"], limit: 100 }),
    enabled: Boolean(projectId),
    staleTime: 5 * 60_000,
  });

  const statuses = React.useMemo(() => statusesQuery.data ?? [], [statusesQuery.data]);
  const labels = React.useMemo(() => labelsQuery.data ?? [], [labelsQuery.data]);
  const sprints = React.useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const epics = React.useMemo(() => epicsQuery.data?.data ?? [], [epicsQuery.data]);

  const projectOptions = React.useMemo(
    () =>
      projects.map((project) => ({
        value: project.id,
        label: `${project.name} (${project.key})`,
        keywords: [project.key, project.name],
      })),
    [projects],
  );

  const typeOptions = React.useMemo(() => {
    const types: IssueType[] = defaults?.parent_id
      ? ["task", "story", "bug", "epic", "subtask"]
      : ["task", "story", "bug", "epic"];
    return types.map((type) => ({
      value: type,
      label: getIssueTypeMeta(type).label,
    }));
  }, [defaults?.parent_id]);

  const statusOptions = React.useMemo(
    () => statuses.map((status) => ({ value: status.id, label: status.name })),
    [statuses],
  );

  const priorityOptions = React.useMemo(
    () =>
      (["urgent", "high", "medium", "low"] as const).map((priority) => ({
        value: priority,
        label: getPriorityMeta(priority).label,
      })),
    [],
  );

  const sprintOptions = React.useMemo(() => sprintSelectOptions(sprints), [sprints]);

  const epicOptions = React.useMemo(
    () =>
      epics.map((epic) => ({
        value: epic.id,
        label: `${epic.key} · ${epic.title}`,
        keywords: [epic.key, epic.title],
      })),
    [epics],
  );

  const create = useCreateIssue(projectId);

  const submit = handleSubmit(async (values) => {
    const points = values.story_points?.trim();
    const input: CreateIssueInput = {
      title: values.title.trim(),
      type: values.type,
      priority: values.priority,
      status_id: values.status_id || "",
      description: values.description?.trim() ? values.description : undefined,
      assignee_id: values.assignee_id ?? null,
      sprint_id: values.sprint_id ?? null,
      epic_id: values.epic_id ?? null,
      parent_id: values.parent_id ?? null,
      story_points: points ? Number(points) : null,
      due_date: values.due_date ?? null,
      labels: values.labels,
    };
    try {
      const issue = await create.mutateAsync(input);
      onOpenChange(false);
      onCreated(issue.key, issue.project_id);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Could not create the issue.",
      );
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-2xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Create issue</DialogTitle>
          <DialogDescription>
            Press ⌘/Ctrl + Enter to create. Only the title is required.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
            <Label htmlFor="issue-title">Title</Label>
            <Input
              id="issue-title"
              autoFocus
              placeholder="What needs to be done?"
              aria-invalid={Boolean(errors.title)}
              {...register("title")}
            />
            {errors.title ? (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {!lockedProjectId ? (
              <div className="space-y-1.5">
                <Label htmlFor="issue-project">Project</Label>
                <Controller
                  control={control}
                  name="project_id"
                  render={({ field }) => (
                    <SearchableSelect
                      id="issue-project"
                      value={field.value || null}
                      onValueChange={(value) => value && field.onChange(value)}
                      options={projectOptions}
                      placeholder="Select a project"
                      searchPlaceholder="Search projects…"
                      aria-label="Project"
                    />
                  )}
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="issue-type">Type</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <SearchableSelect
                    id="issue-type"
                    value={field.value}
                    onValueChange={(value) => value && field.onChange(value)}
                    options={typeOptions}
                    placeholder="Type"
                    searchPlaceholder="Search types…"
                    aria-label="Type"
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-status">Status</Label>
              <Controller
                control={control}
                name="status_id"
                render={({ field }) => (
                  <SearchableSelect
                    id="issue-status"
                    value={field.value ? field.value : null}
                    onValueChange={(value) => field.onChange(value ?? "")}
                    options={statusOptions}
                    placeholder="Default"
                    searchPlaceholder="Search statuses…"
                    clearable
                    clearLabel="Default"
                    aria-label="Status"
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-priority">Priority</Label>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <SearchableSelect
                    id="issue-priority"
                    value={field.value}
                    onValueChange={(value) => value && field.onChange(value)}
                    options={priorityOptions}
                    placeholder="Priority"
                    searchPlaceholder="Search priorities…"
                    aria-label="Priority"
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Assignee</Label>
              <Controller
                control={control}
                name="assignee_id"
                render={({ field }) => (
                  <AssigneePicker
                    value={field.value}
                    members={members}
                    onChange={field.onChange}
                    className="h-9"
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-sprint">Sprint</Label>
              <Controller
                control={control}
                name="sprint_id"
                render={({ field }) => (
                  <SearchableSelect
                    id="issue-sprint"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={sprintOptions}
                    placeholder="No sprint"
                    searchPlaceholder="Search sprints…"
                    clearable
                    clearLabel="No sprint"
                    aria-label="Sprint"
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-epic">Epic</Label>
              <Controller
                control={control}
                name="epic_id"
                render={({ field }) => (
                  <SearchableSelect
                    id="issue-epic"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={epicOptions}
                    placeholder="No epic"
                    searchPlaceholder="Search epics…"
                    clearable
                    clearLabel="No epic"
                    aria-label="Epic"
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-points">Story points</Label>
              <Input
                id="issue-points"
                type="number"
                min={0}
                placeholder="—"
                {...register("story_points")}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Due date</Label>
              <Controller
                control={control}
                name="due_date"
                render={({ field }) => (
                  <DatePicker
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="No due date"
                    ariaLabel="Set due date"
                    className="[&_button]:h-9"
                  />
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Labels</Label>
            <Controller
              control={control}
              name="labels"
              render={({ field }) => (
                <LabelPicker
                  labels={labels}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="issue-description">Description</Label>
            <textarea
              id="issue-description"
              rows={4}
              placeholder="Add details… Markdown supported."
              className="flex w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring"
              {...register("description")}
            />
          </div>
          </div>

          <DialogFooter className="items-center sm:justify-between">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={openAfter}
                onCheckedChange={(value) => onOpenAfterChange(Boolean(value))}
                aria-label="Open issue after creating"
              />
              Open after creating
            </label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting || create.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting || create.isPending}>
                {create.isPending ? <Loader2 className="animate-spin" /> : null}
                Create issue
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
