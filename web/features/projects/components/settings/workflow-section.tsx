"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronUp, GripVertical, Plus } from "lucide-react";
import * as React from "react";

import { Section } from "@/components/common/section";
import { useProject } from "@/components/providers/project-provider";
import { StatusBadge } from "@/components/domain/status-badge";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  STATUS_CATEGORIES,
  STATUS_COLOR_TOKENS,
  colorTokenValue,
  sortStatuses,
  statusCategoryLabel,
} from "../../lib/project-utils";
import { useProjectPermissions } from "../../lib/roles";
import { useCreateStatus, useReorderStatuses, useUpdateStatus } from "../../hooks";
import type { ProjectStatus, StatusCategory } from "@/types";

function StatusEditorDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: ProjectStatus;
  onSubmit: (input: { name: string; category: StatusCategory; color: string }) => void;
  pending: boolean;
}) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [category, setCategory] = React.useState<StatusCategory>(
    initial?.category ?? "todo",
  );
  const [color, setColor] = React.useState(initial?.color ?? "gray");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit status" : "New status"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="status-name">Name</Label>
            <Input
              id="status-name"
              value={name}
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="status-category">Category</Label>
            <Select
              value={category}
              onValueChange={(value) => setCategory(value as StatusCategory)}
            >
              <SelectTrigger id="status-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_CATEGORIES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {statusCategoryLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-2xs text-muted-foreground">
              The category drives reporting, not the name.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-1.5">
              {STATUS_COLOR_TOKENS.map((token) => (
                <button
                  key={token}
                  type="button"
                  aria-label={token}
                  aria-pressed={color === token}
                  onClick={() => setColor(token)}
                  className="size-7 rounded-md border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring data-[selected=true]:ring-2 data-[selected=true]:ring-primary"
                  data-selected={color === token}
                  style={{ backgroundColor: colorTokenValue(token) }}
                />
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || pending}
            onClick={() => onSubmit({ name: name.trim(), category, color })}
          >
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface StatusRowProps {
  status: ProjectStatus;
  index: number;
  total: number;
  canManage: boolean;
  rowPending: boolean;
  onEdit: (status: ProjectStatus) => void;
  onMove: (status: ProjectStatus, direction: -1 | 1) => void;
  onToggleTerminal: (status: ProjectStatus, value: boolean) => void;
}

/** One workflow row: a drag handle plus edit, terminal and keyboard reorder controls. */
function SortableStatusRow({
  status,
  index,
  total,
  canManage,
  rowPending,
  onEdit,
  onMove,
  onToggleTerminal,
}: StatusRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: status.id, disabled: !canManage || rowPending });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-3 bg-background px-4 py-2.5",
        isDragging && "relative z-10 opacity-70",
      )}
    >
      <button
        type="button"
        aria-label={`Reorder ${status.name}`}
        disabled={!canManage || rowPending}
        {...attributes}
        {...listeners}
        className="flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/50 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-default disabled:opacity-50"
      >
        <GripVertical className="size-4" />
      </button>
      <button
        type="button"
        disabled={!canManage}
        onClick={() => onEdit(status)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
      >
        <StatusBadge status={status} />
        {status.is_default ? <Badge variant="muted">Default</Badge> : null}
      </button>
      <span className="hidden w-28 shrink-0 sm:block">
        <Badge variant="outline">{statusCategoryLabel(status.category)}</Badge>
      </span>
      <span className="flex w-20 shrink-0 justify-center">
        <Checkbox
          checked={status.is_terminal}
          disabled={!canManage || rowPending}
          aria-label={`${status.name} is terminal`}
          onCheckedChange={(value) => onToggleTerminal(status, Boolean(value))}
        />
      </span>
      <span className="flex w-20 shrink-0 items-center justify-end gap-0.5">
        <IconButton
          label="Move up"
          icon={<ChevronUp />}
          variant="ghost"
          size="icon-sm"
          disabled={!canManage || rowPending || index === 0}
          onClick={() => onMove(status, -1)}
        />
        <IconButton
          label="Move down"
          icon={<ChevronDown />}
          variant="ghost"
          size="icon-sm"
          disabled={!canManage || rowPending || index === total - 1}
          onClick={() => onMove(status, 1)}
        />
      </span>
    </li>
  );
}

/** Workflow statuses: create, edit, drag/keyboard reorder and mark terminal (spec §47). */
export function WorkflowSection() {
  const { project, statuses } = useProject();
  const permissions = useProjectPermissions(project);
  const canManage = permissions.canManageProject;

  const create = useCreateStatus(project.id);
  const update = useUpdateStatus(project.id);
  const reorder = useReorderStatuses(project.id);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<ProjectStatus | null>(null);

  const ordered = React.useMemo(() => sortStatuses(statuses), [statuses]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const commitOrder = React.useCallback(
    (next: ProjectStatus[]) => {
      reorder.mutate(next.map((status) => status.id));
    },
    [reorder],
  );

  function move(status: ProjectStatus, direction: -1 | 1) {
    const index = ordered.findIndex((item) => item.id === status.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    commitOrder(arrayMove(ordered, index, target));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ordered.findIndex((item) => item.id === active.id);
    const newIndex = ordered.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    commitOrder(arrayMove(ordered, oldIndex, newIndex));
  }

  return (
    <>
      <Section
        title="Workflow"
        description="Columns on the board and the states issues move through."
        action={
          <RoleGate
            allowed={canManage}
            reason="Only project admins can change the workflow."
          >
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus />
              New status
            </Button>
          </RoleGate>
        }
        flush
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-2 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
          <span className="w-5" />
          <span className="flex-1">Status</span>
          <span className="hidden w-28 sm:block">Category</span>
          <span className="w-20 text-center">Terminal</span>
          <span className="w-20 text-right">Order</span>
        </div>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={ordered.map((status) => status.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="divide-y divide-border">
              {ordered.map((status, index) => (
                <SortableStatusRow
                  key={status.id}
                  status={status}
                  index={index}
                  total={ordered.length}
                  canManage={canManage}
                  rowPending={reorder.isPending || update.isPending}
                  onEdit={setEditTarget}
                  onMove={move}
                  onToggleTerminal={(target, value) =>
                    update.mutate({
                      statusId: target.id,
                      input: { is_terminal: value },
                    })
                  }
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      </Section>

      {createOpen ? (
        <StatusEditorDialog
          open
          onOpenChange={setCreateOpen}
          pending={create.isPending}
          onSubmit={(input) =>
            create.mutate(
              { ...input, position: ordered.length },
              { onSuccess: () => setCreateOpen(false) },
            )
          }
        />
      ) : null}
      {editTarget ? (
        <StatusEditorDialog
          open
          onOpenChange={(open) => !open && setEditTarget(null)}
          initial={editTarget}
          pending={update.isPending}
          onSubmit={(input) => {
            update.mutate(
              { statusId: editTarget.id, input },
              { onSuccess: () => setEditTarget(null) },
            );
          }}
        />
      ) : null}
    </>
  );
}
