"use client";

import {
  ChevronRight,
  Copy,
  FilePlus2,
  FolderInput,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { WikiNodeIcon } from "@/components/wiki/wiki-node-icon";
import { cn } from "@/lib/utils";

import { nodeTags, type WikiTreeNode } from "../api";

export type WikiCreateKind = "page" | "folder";

export interface PageTreeProps {
  pages: WikiTreeNode[];
  selectedId: string | null;
  emptyTitle: string;
  emptyDescription: string;
  onSelect: (pageId: string) => void;
  onCreate: (parentId: string | null, kind: WikiCreateKind) => void;
  onRename: (page: WikiTreeNode, title: string) => void;
  onDelete: (page: WikiTreeNode) => void;
  onDuplicate: (page: WikiTreeNode) => void;
  onRequestMove: (page: WikiTreeNode) => void;
  className?: string;
}

interface TreeItemProps
  extends Omit<PageTreeProps, "pages" | "className" | "emptyTitle" | "emptyDescription"> {
  page: WikiTreeNode;
  depth: number;
  collapsed: Set<string>;
  onToggle: (pageId: string) => void;
  renamingId: string | null;
  onStartRename: (pageId: string) => void;
  onCancelRename: () => void;
}

function TagChips({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  const visible = tags.slice(0, 2);
  const overflow = tags.length - visible.length;
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {visible.map((tag) => (
        <span
          key={tag}
          className="max-w-16 truncate rounded bg-muted px-1 text-2xs text-muted-foreground"
        >
          {tag}
        </span>
      ))}
      {overflow > 0 ? (
        <span className="rounded bg-muted px-1 text-2xs text-muted-foreground">
          +{overflow}
        </span>
      ) : null}
    </span>
  );
}

function TreeItem({
  page,
  depth,
  selectedId,
  collapsed,
  onToggle,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onDuplicate,
  onRequestMove,
  renamingId,
  onStartRename,
  onCancelRename,
}: TreeItemProps) {
  const children = page.children ?? [];
  const hasChildren = children.length > 0;
  const isCollapsed = collapsed.has(page.id);
  const isSelected = selectedId === page.id;
  const isRenaming = renamingId === page.id;
  const isFolder = page.kind === "folder";
  const tags = nodeTags(page);

  return (
    <li>
      <div
        className={cn(
          "group/row flex items-center gap-0.5 rounded-md pr-1",
          isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
        )}
        style={{ paddingLeft: `${depth * 12}px` }}
      >
        <button
          type="button"
          onClick={() => hasChildren && onToggle(page.id)}
          aria-label={hasChildren ? (isCollapsed ? "Expand" : "Collapse") : undefined}
          aria-hidden={!hasChildren}
          tabIndex={hasChildren ? 0 : -1}
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground",
            !hasChildren && "pointer-events-none opacity-0",
          )}
        >
          <ChevronRight className={cn("size-3.5 transition-transform", !isCollapsed && "rotate-90")} />
        </button>

        {isRenaming ? (
          <RenameInput
            initial={page.title}
            onCommit={(title) => onRename(page, title)}
            onCancel={onCancelRename}
          />
        ) : (
          <button
            type="button"
            onClick={() => onSelect(page.id)}
            onDoubleClick={() => onStartRename(page.id)}
            aria-current={isSelected ? "page" : undefined}
            className="flex min-w-0 flex-1 items-center gap-2 rounded py-1 text-left text-sm"
          >
            <WikiNodeIcon
              kind={page.kind}
              icon={page.icon}
              expanded={hasChildren && !isCollapsed}
            />
            <span className="min-w-0 flex-1 truncate">{page.title}</span>
            <TagChips tags={tags} />
            {!isFolder && !page.is_published ? (
              <span className="shrink-0 rounded bg-muted px-1 text-2xs text-muted-foreground">
                Draft
              </span>
            ) : null}
          </button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`${isFolder ? "Folder" : "Page"} actions for ${page.title}`}
              className={cn(
                "shrink-0 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover/row:opacity-100",
                isSelected && "opacity-100",
              )}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onClick={() => onCreate(page.id, "page")}>
              <FilePlus2 /> New page
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onCreate(page.id, "folder")}>
              <FolderPlus /> New folder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onStartRename(page.id)}>
              <Pencil /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDuplicate(page)}>
              <Copy /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onRequestMove(page)}>
              <FolderInput /> Move to…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => onDelete(page)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {hasChildren && !isCollapsed ? (
        <ul className="mt-0.5 space-y-0.5">
          {children.map((child) => (
            <TreeItem
              key={child.id}
              page={child}
              depth={depth + 1}
              selectedId={selectedId}
              collapsed={collapsed}
              onToggle={onToggle}
              onSelect={onSelect}
              onCreate={onCreate}
              onRename={onRename}
              onDelete={onDelete}
              onDuplicate={onDuplicate}
              onRequestMove={onRequestMove}
              renamingId={renamingId}
              onStartRename={onStartRename}
              onCancelRename={onCancelRename}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function RenameInput({
  initial,
  onCommit,
  onCancel,
}: {
  initial: string;
  onCommit: (title: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = React.useState(initial);
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const commit = () => {
    const next = value.trim();
    if (next && next !== initial) onCommit(next);
    else onCancel();
  };
  return (
    <input
      ref={ref}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        }
      }}
      aria-label="Page title"
      className="my-0.5 min-w-0 flex-1 rounded border border-input bg-background px-1.5 py-0.5 text-sm"
    />
  );
}

/** Nested, collapsible page/folder tree with create/rename/duplicate/delete actions. */
function PageTree({
  pages,
  selectedId,
  emptyTitle,
  emptyDescription,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onDuplicate,
  onRequestMove,
  className,
}: PageTreeProps) {
  const [collapsed, setCollapsed] = React.useState<Set<string>>(() => new Set());
  const [renamingId, setRenamingId] = React.useState<string | null>(null);

  const onToggle = React.useCallback((pageId: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(pageId)) next.delete(pageId);
      else next.add(pageId);
      return next;
    });
  }, []);

  if (pages.length === 0) {
    return (
      <div className={cn("flex flex-1 flex-col", className)}>
        <EmptyState
          icon={FilePlus2}
          title={emptyTitle}
          description={emptyDescription}
          size="sm"
          action={
            <Button size="sm" onClick={() => onCreate(null, "page")}>
              <Plus />
              New page
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={cn("flex flex-1 flex-col gap-1 overflow-y-auto p-2", className)}>
      <ul className="space-y-0.5">
        {pages.map((page) => (
          <TreeItem
            key={page.id}
            page={page}
            depth={0}
            selectedId={selectedId}
            collapsed={collapsed}
            onToggle={onToggle}
            onSelect={onSelect}
            onCreate={onCreate}
            onRename={(target, title) => {
              onRename(target, title);
              setRenamingId(null);
            }}
            onDelete={onDelete}
            onDuplicate={onDuplicate}
            onRequestMove={onRequestMove}
            renamingId={renamingId}
            onStartRename={(id) => setRenamingId(id)}
            onCancelRename={() => setRenamingId(null)}
          />
        ))}
      </ul>
    </div>
  );
}

export { PageTree };
