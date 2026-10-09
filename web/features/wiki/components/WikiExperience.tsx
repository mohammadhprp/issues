"use client";

import { FileText, FolderPlus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { WikiFolderPanel } from "@/components/wiki/wiki-folder-panel";
import { WikiShareDialog } from "@/components/wiki/wiki-share-dialog";
import type { Member, WikiPage } from "@/types";

import type { WikiScope, WikiSearchResult, WikiTreeNode, WikiVisibility } from "../api";
import { getWikiPage, nodeTags, wikiKeys } from "../api";
import { WikiContentRenderer } from "./editor/WikiContentRenderer";
import { WikiEditor } from "./editor/WikiEditor";
import {
  useCreateWikiPage,
  useDeleteWikiPage,
  useMoveWikiPage,
  usePageParam,
  useUpdateWikiPage,
  useWikiAutosave,
  useWikiPage,
  useWikiTree,
} from "../hooks";
import { MovePageDialog } from "./MovePageDialog";
import { headingsFromHtml } from "../lib/outline";
import { PageOutline } from "./PageOutline";
import { PageTree, type WikiCreateKind } from "./PageTree";
import { WikiPageHeader, type WikiViewMode } from "./WikiPageHeader";
import { WikiSearch } from "./WikiSearch";
import {
  collectTags,
  findAncestors,
  findPage,
  firstPageId,
  moveTargets,
} from "../lib/tree-utils";

export interface WikiExperienceProps {
  scope: WikiScope;
  workspaceSlug: string;
  /** Sidebar heading, e.g. "Wiki" or the project name. */
  title: string;
  /** Breadcrumb root label and destination. */
  rootLabel: string;
  rootHref: string;
  canEdit: boolean;
  members: Member[];
}

function TreeSkeleton() {
  return (
    <div className="space-y-1.5 p-2" aria-busy="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-2">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="space-y-3 p-6" aria-busy="true">
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-10/12" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

interface CreateDialogState {
  open: boolean;
  parentId: string | null;
  kind: WikiCreateKind;
}

function CreateNodeDialog({
  state,
  parentTitle,
  title,
  onTitleChange,
  pending,
  onOpenChange,
  onSubmit,
}: {
  state: CreateDialogState;
  parentTitle: string | null;
  title: string;
  onTitleChange: (title: string) => void;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (title: string) => void;
}) {
  const isFolder = state.kind === "folder";
  const noun = isFolder ? "folder" : "page";
  const heading = state.parentId
    ? `New sub${noun}`
    : isFolder
      ? "New folder"
      : "New page";

  return (
    <Dialog open={state.open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>
            {parentTitle
              ? `This ${noun} will be nested under “${parentTitle}”.`
              : `Create a ${noun} in this wiki.`}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const next = title.trim();
            if (next) onSubmit(next);
          }}
        >
          <Input
            autoFocus
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            placeholder={isFolder ? "Folder name" : "Page title"}
            aria-label={isFolder ? "Folder name" : "Page title"}
          />
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || title.trim().length === 0}>
              {pending ? "Creating…" : `Create ${noun}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Full wiki experience: page/folder tree, editor, outline and search. Used by
 * both the workspace-root wiki and the project wiki routes.
 */
function WikiExperience({
  scope,
  workspaceSlug,
  title,
  rootLabel,
  rootHref,
  canEdit,
  members,
}: WikiExperienceProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { workspace, projects } = useWorkspace();
  const { user } = useSession();
  const [selectedId, setPageParam] = usePageParam();
  const treeQuery = useWikiTree(scope);
  const pageQuery = useWikiPage(selectedId);
  const page = pageQuery.data;

  const autosave = useWikiAutosave(page, scope);
  const createMutation = useCreateWikiPage(scope);
  const deleteMutation = useDeleteWikiPage(scope);
  const updateMutation = useUpdateWikiPage(scope);
  const moveMutation = useMoveWikiPage(scope);

  const [mode, setMode] = React.useState<WikiViewMode>("edit");
  const [createState, setCreateState] = React.useState<CreateDialogState>({
    open: false,
    parentId: null,
    kind: "page",
  });
  const [pendingDelete, setPendingDelete] = React.useState<WikiTreeNode | null>(null);
  const [pendingMove, setPendingMove] = React.useState<WikiTreeNode | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [createTitle, setCreateTitle] = React.useState("");
  const [tagOverrides, setTagOverrides] = React.useState<Record<string, string[]>>({});
  const [visibilityOverrides, setVisibilityOverrides] = React.useState<
    Record<string, WikiVisibility>
  >({});
  const createdRef = React.useRef<string | null>(null);

  const tree = treeQuery.data;
  const isFolder = page?.kind === "folder";
  const effectiveTags = page ? (tagOverrides[page.id] ?? page.tags ?? []) : [];
  const effectiveVisibility: WikiVisibility = page
    ? (visibilityOverrides[page.id] ?? page.visibility ?? "workspace")
    : "workspace";

  // Default to the first page once the tree is available, unless the URL names
  // a page that exists (or one we just created and are waiting to see).
  React.useEffect(() => {
    if (!tree) return;
    if (selectedId && findPage(tree, selectedId)) {
      createdRef.current = null;
      return;
    }
    if (selectedId && selectedId === createdRef.current) return;
    setPageParam(firstPageId(tree));
  }, [tree, selectedId, setPageParam]);

  const headings = React.useMemo(
    () => headingsFromHtml(autosave.draft.body),
    [autosave.draft.body],
  );

  const breadcrumbItems = React.useMemo(() => {
    if (!tree || !selectedId) return [];
    const ancestors = findAncestors(tree, selectedId) ?? [];
    const self = findPage(tree, selectedId);
    const items = ancestors.map((item) => ({
      id: item.id,
      title: item.title,
      icon: item.icon,
    }));
    if (self) items.push({ id: self.id, title: self.title, icon: self.icon });
    return items;
  }, [tree, selectedId]);

  const parentTitle = React.useMemo(() => {
    if (!createState.parentId || !tree) return null;
    return findPage(tree, createState.parentId)?.title ?? null;
  }, [createState.parentId, tree]);

  const tagSuggestions = React.useMemo(() => collectTags(tree ?? []), [tree]);

  const folderChildren = React.useMemo(() => {
    if (!tree || !page || page.kind !== "folder") return [];
    return findPage(tree, page.id)?.children ?? [];
  }, [tree, page]);

  const moveFolderTargets = React.useMemo(
    () => (pendingMove && tree ? moveTargets(tree, pendingMove.id) : []),
    [pendingMove, tree],
  );

  const canManageSharing = Boolean(
    canEdit &&
      page &&
      (page.author?.id === user?.id ||
        workspace.role === "owner" ||
        workspace.role === "admin"),
  );

  const selectPage = React.useCallback(
    (pageId: string) => {
      if (pageId !== selectedId) void autosave.flush();
      setPageParam(pageId);
      setMode("edit");
    },
    [autosave, selectedId, setPageParam],
  );

  const openCreate = React.useCallback((parentId: string | null, kind: WikiCreateKind = "page") => {
    setCreateTitle("");
    setCreateState({ open: true, parentId, kind });
  }, []);

  const handleCreate = React.useCallback(
    async (inputTitle: string, parentId: string | null, kind: WikiCreateKind) => {
      const created: WikiPage = await createMutation.mutateAsync({
        title: inputTitle,
        parent_id: parentId,
        kind,
      });
      createdRef.current = created.id;
      setPageParam(created.id);
      setMode("edit");
      setCreateState({ open: false, parentId: null, kind: "page" });
    },
    [createMutation, setPageParam],
  );

  const handleRename = React.useCallback(
    (target: WikiTreeNode, nextTitle: string) => {
      void updateMutation.mutateAsync({ pageId: target.id, input: { title: nextTitle } });
    },
    [updateMutation],
  );

  const handleDuplicate = React.useCallback(
    async (target: WikiTreeNode) => {
      const kind: WikiCreateKind = target.kind === "folder" ? "folder" : "page";
      const detail = await getWikiPage(target.id);
      const created = await createMutation.mutateAsync({
        title: `Copy of ${target.title}`,
        parent_id: target.parent_id,
        icon: target.icon ?? undefined,
        body: kind === "folder" ? "" : detail.body ?? "",
        kind,
        tags: nodeTags(target),
        visibility: target.visibility,
      });
      createdRef.current = created.id;
      setPageParam(created.id);
      setMode("edit");
    },
    [createMutation, setPageParam],
  );

  const handleDelete = React.useCallback(async () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    await deleteMutation.mutateAsync(removed.id);
    setPendingDelete(null);
    if (removed.id === selectedId) {
      setPageParam(removed.parent_id ?? null);
    }
  }, [deleteMutation, pendingDelete, selectedId, setPageParam]);

  const handleMoveToFolder = React.useCallback(
    async (parentId: string | null) => {
      if (!pendingMove) return;
      await updateMutation.mutateAsync({
        pageId: pendingMove.id,
        input: { parent_id: parentId ?? "" },
      });
      setPendingMove(null);
      // Reparenting changes the tree shape, so refetch rather than patch.
      void queryClient.invalidateQueries({ queryKey: wikiKeys.tree(scope) });
    },
    [pendingMove, queryClient, scope, updateMutation],
  );

  const handleMoveLocation = React.useCallback(
    async (projectId: string | null) => {
      if (!page) return;
      await autosave.flush();
      await moveMutation.mutateAsync({ pageId: page.id, projectId });
      if (projectId) {
        const project = projects.find((item) => item.id === projectId);
        if (project) {
          router.push(`/w/${workspaceSlug}/projects/${project.key}/wiki?page=${page.id}`);
          return;
        }
      }
      router.push(`/w/${workspaceSlug}/wiki?page=${page.id}`);
    },
    [autosave, moveMutation, page, projects, router, workspaceSlug],
  );

  const handleTagsChange = React.useCallback(
    async (tags: string[]) => {
      if (!page) return;
      const target = page.id;
      setTagOverrides((prev) => ({ ...prev, [target]: tags }));
      try {
        await updateMutation.mutateAsync({ pageId: target, input: { tags } });
      } catch {
        // Revert the optimistic edit; the server value remains authoritative.
        setTagOverrides((prev) => {
          const next = { ...prev };
          delete next[target];
          return next;
        });
      }
    },
    [page, updateMutation],
  );

  const handleVisibilityChange = React.useCallback(
    async (visibility: WikiVisibility) => {
      if (!page) return;
      const target = page.id;
      setVisibilityOverrides((prev) => ({ ...prev, [target]: visibility }));
      try {
        await updateMutation.mutateAsync({ pageId: target, input: { visibility } });
      } catch {
        setVisibilityOverrides((prev) => {
          const next = { ...prev };
          delete next[target];
          return next;
        });
      }
    },
    [page, updateMutation],
  );

  const handleSearchSelect = React.useCallback(
    (result: WikiSearchResult) => {
      if (result.project_id && result.project_id !== (scope.projectId ?? null)) {
        const project = projects.find((item) => item.id === result.project_id);
        if (project) {
          router.push(`/w/${workspaceSlug}/projects/${project.key}/wiki?page=${result.id}`);
          return;
        }
      }
      selectPage(result.id);
    },
    [projects, router, scope.projectId, selectPage, workspaceSlug],
  );

  return (
    <div className="flex h-full min-h-0">
      <h1 className="sr-only">{title}</h1>
      <aside
        aria-label="Wiki pages"
        className="hidden w-64 shrink-0 flex-col border-r border-border md:flex md:w-72"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>
          {canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Create in wiki"
                  className="text-muted-foreground"
                >
                  <Plus />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openCreate(null, "page")}>
                  <FileText /> New page
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openCreate(null, "folder")}>
                  <FolderPlus /> New folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
        <div className="border-b border-border p-2">
          <WikiSearch scope={scope} onSelect={handleSearchSelect} />
        </div>
        {treeQuery.isPending ? (
          <TreeSkeleton />
        ) : treeQuery.isError ? (
          <ErrorState
            error={treeQuery.error}
            onRetry={() => void treeQuery.refetch()}
            compact
            className="flex-1"
          />
        ) : (
          <PageTree
            pages={tree ?? []}
            selectedId={selectedId}
            emptyTitle="No pages yet"
            emptyDescription="Create your project home page to start documenting."
            onSelect={selectPage}
            onCreate={openCreate}
            onRename={handleRename}
            onDelete={(target) => setPendingDelete(target)}
            onDuplicate={(target) => void handleDuplicate(target)}
            onRequestMove={(target) => setPendingMove(target)}
          />
        )}
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        {!selectedId ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              icon={FileText}
              title="No page selected"
              description="Choose a page from the tree, or create a new one to begin."
              action={
                canEdit ? (
                  <Button onClick={() => openCreate(null, "page")}>
                    <Plus />
                    New page
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : pageQuery.isPending ? (
          <EditorSkeleton />
        ) : pageQuery.isError ? (
          <ErrorState
            error={pageQuery.error}
            onRetry={() => void pageQuery.refetch()}
            className="flex-1"
          />
        ) : page ? (
          <>
            <WikiPageHeader
              page={page}
              breadcrumbs={breadcrumbItems}
              rootLabel={rootLabel}
              rootHref={rootHref}
              draft={autosave.draft}
              autosave={autosave}
              canEdit={canEdit}
              mode={mode}
              onModeChange={setMode}
              onSelectBreadcrumb={selectPage}
              onAddSubpage={() => openCreate(page.id, "page")}
              onDuplicate={() => {
                const summary = tree ? findPage(tree, page.id) : null;
                if (summary) void handleDuplicate(summary);
              }}
              onDelete={() => {
                const summary = tree ? findPage(tree, page.id) : null;
                if (summary) setPendingDelete(summary);
              }}
              isFolder={isFolder}
              projects={projects}
              tags={effectiveTags}
              visibility={effectiveVisibility}
              tagSuggestions={tagSuggestions}
              onTagsChange={(tags) => void handleTagsChange(tags)}
              onMove={(projectId) => void handleMoveLocation(projectId)}
              locationPending={moveMutation.isPending}
              canManageSharing={canManageSharing}
              onShare={() => setShareOpen(true)}
            />
            {isFolder ? (
              <WikiFolderPanel
                folderTitle={page.title}
                items={folderChildren.map((child) => ({
                  id: child.id,
                  title: child.title,
                  icon: child.icon,
                  kind: child.kind,
                }))}
                canEdit={canEdit}
                onSelect={selectPage}
                onAddPage={() => openCreate(page.id, "page")}
                onAddFolder={() => openCreate(page.id, "folder")}
              />
            ) : canEdit && mode === "edit" ? (
              <WikiEditor
                key={page.id}
                page={page}
                scope={scope}
                members={members}
                onBodyChange={autosave.setBody}
              />
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-3xl px-6 py-6">
                  <WikiContentRenderer html={autosave.draft.body} />
                </div>
              </div>
            )}
          </>
        ) : null}
      </section>

      <PageOutline headings={headings} className="hidden xl:block" />

      <CreateNodeDialog
        state={createState}
        parentTitle={parentTitle}
        title={createTitle}
        onTitleChange={setCreateTitle}
        pending={createMutation.isPending}
        onOpenChange={(open) =>
          setCreateState((prev) => ({
            open,
            parentId: open ? prev.parentId : null,
            kind: open ? prev.kind : "page",
          }))
        }
        onSubmit={(inputTitle) =>
          void handleCreate(inputTitle, createState.parentId, createState.kind)
        }
      />

      <MovePageDialog
        open={pendingMove !== null}
        onOpenChange={(open) => {
          if (!open) setPendingMove(null);
        }}
        page={pendingMove}
        folders={moveFolderTargets}
        pending={updateMutation.isPending}
        onMove={(parentId) => void handleMoveToFolder(parentId)}
      />

      <WikiShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        pageId={page?.id ?? null}
        pageTitle={page?.title ?? ""}
        visibility={effectiveVisibility}
        canManage={canManageSharing}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
        currentUserId={user?.id ?? null}
        members={members}
        onVisibilityChange={(visibility) => void handleVisibilityChange(visibility)}
        visibilityPending={updateMutation.isPending}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={pendingDelete?.kind === "folder" ? "Delete folder" : "Delete page"}
        description={
          pendingDelete
            ? `Delete “${pendingDelete.title}”? Nested items will be moved to the root. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}

export { WikiExperience };
