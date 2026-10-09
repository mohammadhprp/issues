"use client";

import { MessageSquare, MoreHorizontal, Pencil, Send, Trash2 } from "lucide-react";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/utils/format";
import type { IssueComment } from "@/types";

import { RichTextEditor, RichTextView, type MentionCandidate } from "@/components/issues/rich-text";
import { SectionEmpty } from "@/components/issues/section-empty";

import { useCommentMutations, useIssueComments } from "../hooks";

export interface CommentThreadProps {
  issueId: string;
  disabled?: boolean;
  /** Workspace members offered by the `@` mention picker. */
  members?: MentionCandidate[];
}

/** Comments: create/edit/delete own, markdown-ish body. */
export function CommentThread({ issueId, disabled, members }: CommentThreadProps) {
  const { user } = useSession();
  const query = useIssueComments(issueId);
  const { create, update, remove } = useCommentMutations(issueId);
  const [draft, setDraft] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<IssueComment | null>(null);

  const comments = React.useMemo(() => {
    const list = query.data ?? [];
    return [...list].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }, [query.data]);

  function submit() {
    const body = draft.trim();
    if (!body) return;
    create.mutate(body, { onSuccess: () => setDraft("") });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <MessageSquare className="size-4 text-muted-foreground" aria-hidden />
        <h3 className="text-sm font-semibold text-foreground">Comments</h3>
        {comments.length > 0 ? (
          <span className="text-2xs text-muted-foreground">{comments.length}</span>
        ) : null}
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="flex gap-2">
              <Skeleton className="size-7 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-3.5 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
          <span>Couldn&apos;t load comments.</span>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="font-medium text-primary hover:underline"
          >
            Retry
          </button>
        </div>
      ) : comments.length === 0 ? (
        <SectionEmpty
          icon={MessageSquare}
          message="Start the discussion — markdown is supported."
        />
      ) : (
        <ul className="space-y-3">
          {comments.map((comment) => {
            const isOwn = Boolean(user && comment.author?.id === user.id);
            const isEditing = editingId === comment.id;
            return (
              <li key={comment.id} className="flex gap-2">
                <UserAvatar user={comment.author} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {comment.author?.name ?? "Unknown"}
                    </span>
                    <span className="text-2xs text-muted-foreground">
                      {relativeTime(comment.created_at)}
                    </span>
                    {comment.edited ? (
                      <span className="text-2xs text-muted-foreground">(edited)</span>
                    ) : null}
                    {isOwn && !isEditing ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Comment actions"
                            className="ml-auto size-6"
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setEditingId(comment.id);
                              setEditDraft(comment.body);
                            }}
                          >
                            <Pencil />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            destructive
                            onSelect={() => setDeleteTarget(comment)}
                          >
                            <Trash2 />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>

                  {isEditing ? (
                    <div className="mt-1 space-y-2">
                      <RichTextEditor
                        value={editDraft}
                        onChange={setEditDraft}
                        ariaLabel="Edit comment"
                        minRows={3}
                        autoFocus
                        members={members}
                        onSubmit={() => {
                          const body = editDraft.trim();
                          if (!body) return;
                          update.mutate(
                            { commentId: comment.id, body },
                            { onSuccess: () => setEditingId(null) },
                          );
                        }}
                        onCancel={() => setEditingId(null)}
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={update.isPending}
                          onClick={() => {
                            const body = editDraft.trim();
                            if (!body) return;
                            update.mutate(
                              { commentId: comment.id, body },
                              { onSuccess: () => setEditingId(null) },
                            );
                          }}
                        >
                          Save
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-0.5">
                      <RichTextView value={comment.body} members={members} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="space-y-2 pt-1">
        <RichTextEditor
          value={draft}
          onChange={setDraft}
          placeholder="Leave a comment… Markdown supported."
          ariaLabel="New comment"
          minRows={3}
          disabled={disabled}
          members={members}
          onSubmit={submit}
        />
        <div className="flex items-center justify-between">
          <span className="text-2xs text-muted-foreground">
            ⌘/Ctrl + Enter to post
          </span>
          <Button
            size="sm"
            onClick={submit}
            disabled={disabled || !draft.trim() || create.isPending}
          >
            <Send />
            Comment
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete comment?"
        description="This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          await remove.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
