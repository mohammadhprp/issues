"use client";

import { Check, FolderKanban, Globe } from "lucide-react";
import * as React from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ID, Project } from "@/types";

export interface WikiLocationControlProps {
  /** Current project scope, or `null` when the page is in the workspace wiki. */
  projectId: ID | null;
  projects: Project[];
  disabled?: boolean;
  pending?: boolean;
  onMove: (projectId: string | null) => void;
  className?: string;
}

/**
 * "Location" picker: shows whether a page lives in the workspace wiki or a
 * project, and moves it between scopes. The destination project id is passed to
 * {@link onMove}; `null` means the workspace wiki.
 */
function WikiLocationControl({
  projectId,
  projects,
  disabled = false,
  pending = false,
  onMove,
  className,
}: WikiLocationControlProps) {
  const [open, setOpen] = React.useState(false);
  const current = projectId ? projects.find((item) => item.id === projectId) : null;

  const choose = (next: string | null) => {
    if ((next ?? null) === (projectId ?? null)) {
      setOpen(false);
      return;
    }
    onMove(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled || pending}
          aria-label={`Location: ${current ? current.name : "Workspace wiki"}. Change location`}
          className={cn(
            "inline-flex h-7 max-w-[14rem] items-center gap-1.5 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground transition-colors",
            "hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-muted-foreground",
            className,
          )}
        >
          {current ? (
            <FolderKanban className="size-3.5 shrink-0" />
          ) : (
            <Globe className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{pending ? "Moving…" : current ? current.name : "Workspace"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        <p className="px-2 py-1.5 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
          Location
        </p>
        <button
          type="button"
          onClick={() => choose(null)}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Globe className="size-4 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">Workspace wiki</span>
          {!current ? <Check className="size-4" /> : null}
        </button>
        {projects.length > 0 ? (
          <div className="mt-0.5 max-h-64 overflow-y-auto border-t border-border pt-0.5">
            {projects.map((project) => {
              const isCurrent = project.id === projectId;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => choose(project.id)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FolderKanban className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{project.name}</span>
                  {isCurrent ? <Check className="size-4" /> : null}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="px-2 py-1.5 text-2xs text-muted-foreground">
            No projects in this workspace yet.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

export { WikiLocationControl };
