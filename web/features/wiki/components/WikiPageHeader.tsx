"use client";

import {
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  Globe,
  Lock,
  MoreHorizontal,
  PencilLine,
  Share2,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  WikiBreadcrumbs,
  type WikiBreadcrumbItem,
} from "@/components/wiki/wiki-breadcrumbs";
import { WikiLocationControl } from "@/components/wiki/wiki-location-control";
import { WikiSaveStatus } from "@/components/wiki/wiki-save-status";
import { WikiTagsEditor } from "@/components/wiki/wiki-tags-editor";
import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";

import type { WikiPageDetail, WikiVisibility } from "../api";
import { EmojiPicker } from "./EmojiPicker";
import type { WikiAutosave, WikiDraft } from "../hooks/use-wiki-autosave";

export type WikiViewMode = "edit" | "read";

const VISIBILITY_META: Record<
  WikiVisibility,
  { label: string; icon: typeof Globe }
> = {
  workspace: { label: "Workspace", icon: Globe },
  private: { label: "Private", icon: Lock },
  team: { label: "Team", icon: Users },
  users: { label: "Specific people", icon: UserRound },
};

export interface WikiPageHeaderProps {
  page: WikiPageDetail;
  breadcrumbs: WikiBreadcrumbItem[];
  rootLabel: string;
  rootHref: string;
  draft: WikiDraft;
  autosave: WikiAutosave;
  canEdit: boolean;
  mode: WikiViewMode;
  onModeChange: (mode: WikiViewMode) => void;
  onSelectBreadcrumb: (pageId: string) => void;
  onAddSubpage: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Folders have no document body, so editor/publish controls are hidden. */
  isFolder: boolean;
  projects: Project[];
  /** Effective tags (server value merged with optimistic edits). */
  tags: string[];
  /** Effective visibility (server value merged with optimistic edits). */
  visibility: WikiVisibility;
  tagSuggestions: string[];
  onTagsChange: (tags: string[]) => void;
  onMove: (projectId: string | null) => void;
  locationPending?: boolean;
  canManageSharing: boolean;
  onShare: () => void;
}

/** Dense page header: breadcrumbs, icon, editable title, location, tags, sharing. */
function WikiPageHeader({
  page,
  breadcrumbs,
  rootLabel,
  rootHref,
  draft,
  autosave,
  canEdit,
  mode,
  onModeChange,
  onSelectBreadcrumb,
  onAddSubpage,
  onDuplicate,
  onDelete,
  isFolder,
  projects,
  tags,
  visibility,
  tagSuggestions,
  onTagsChange,
  onMove,
  locationPending = false,
  canManageSharing,
  onShare,
}: WikiPageHeaderProps) {
  const visibilityMeta = VISIBILITY_META[visibility];
  const VisibilityIcon = visibilityMeta.icon;

  return (
    <header className="border-b border-border bg-background px-4 py-3 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WikiBreadcrumbs
          rootLabel={rootLabel}
          rootHref={rootHref}
          items={breadcrumbs}
          currentId={page.id}
          onSelect={onSelectBreadcrumb}
          className="flex-1"
        />
        <div className="flex items-center gap-2">
          <WikiSaveStatus
            status={autosave.status}
            savedAt={autosave.savedAt}
            onRetry={autosave.retry}
            className="hidden sm:inline-flex"
          />
          {canEdit && !isFolder ? (
            <div
              role="group"
              aria-label="View mode"
              className="flex h-7 items-center rounded-md border border-border p-0.5"
            >
              <button
                type="button"
                aria-pressed={mode === "edit"}
                onClick={() => onModeChange("edit")}
                className={cn(
                  "flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors",
                  mode === "edit"
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <PencilLine className="size-3" /> Edit
              </button>
              <button
                type="button"
                aria-pressed={mode === "read"}
                onClick={() => onModeChange("read")}
                className={cn(
                  "flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors",
                  mode === "read"
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Eye className="size-3" /> Read
              </button>
            </div>
          ) : null}
          {canEdit ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onShare}
                    disabled={!canManageSharing}
                    aria-label="Share page"
                  >
                    <Share2 />
                    <span className="hidden sm:inline">Share</span>
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {canManageSharing
                  ? "Manage who can access this page"
                  : "Only the page author or workspace admins can change sharing"}
              </TooltipContent>
            </Tooltip>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={isFolder ? "Folder actions" : "Page actions"}
                className="text-muted-foreground"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onAddSubpage}>
                <FilePlus2 /> {isFolder ? "New page" : "New subpage"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onClick={onDelete}>
                <Trash2 /> {isFolder ? "Delete folder" : "Delete page"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-2 flex items-start gap-1">
        <EmojiPicker
          value={draft.icon}
          disabled={!canEdit}
          onChange={(icon) => autosave.setIcon(icon)}
        />
        <input
          value={draft.title}
          readOnly={!canEdit}
          onChange={(event) => autosave.setTitle(event.target.value)}
          aria-label="Page title"
          placeholder="Untitled"
          className={cn(
            "min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-2xl font-semibold tracking-tight text-foreground",
            "placeholder:text-muted-foreground/50 focus-visible:border-border focus-visible:bg-background",
            !canEdit && "cursor-default",
          )}
        />
        {!isFolder ? (
          canEdit ? (
            <button
              type="button"
              aria-pressed={draft.is_published}
              aria-label={draft.is_published ? "Unpublish page" : "Publish page"}
              onClick={() => autosave.setPublished(!draft.is_published)}
              className={cn(
                "mt-1 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors",
                draft.is_published
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {draft.is_published ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              {draft.is_published ? "Published" : "Draft"}
            </button>
          ) : (
            <span className="mt-1 inline-flex h-7 items-center rounded-md border border-border px-2 text-xs text-muted-foreground">
              {draft.is_published ? "Published" : "Draft"}
            </span>
          )
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <WikiLocationControl
          projectId={page.project_id}
          projects={projects}
          disabled={!canEdit}
          pending={locationPending}
          onMove={onMove}
        />
        <WikiTagsEditor
          tags={tags}
          suggestions={tagSuggestions}
          disabled={!canEdit}
          onChange={onTagsChange}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span
          className="inline-flex items-center gap-1"
          title={`Visible to: ${visibilityMeta.label}`}
        >
          <VisibilityIcon className="size-3" />
          {visibilityMeta.label}
        </span>
        {page.author ? (
          <span className="inline-flex items-center gap-1.5">
            <UserAvatar user={page.author} size="xs" />
            Created by {page.author.name}
          </span>
        ) : null}
        {page.last_editor ? (
          <span className="inline-flex items-center gap-1.5">
            <UserAvatar user={page.last_editor} size="xs" />
            Last edited by {page.last_editor.name}
          </span>
        ) : null}
        <span>Updated {relativeTime(page.updated_at)}</span>
        <span className="sm:hidden">
          <WikiSaveStatus
            status={autosave.status}
            savedAt={autosave.savedAt}
            onRetry={autosave.retry}
          />
        </span>
      </div>
    </header>
  );
}

export { WikiPageHeader };
