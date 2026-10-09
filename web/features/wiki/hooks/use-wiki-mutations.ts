"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  createWikiPage,
  deleteWikiPage,
  updateWikiPage,
  wikiKeys,
  type CreateWikiPageInput,
  type UpdateWikiPageInput,
  type WikiPageDetail,
  type WikiScope,
} from "../api";
import { updateTreePage } from "../lib/cache";

/** Create a page (root or nested) and refresh the tree. */
export function useCreateWikiPage(scope: WikiScope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWikiPageInput) => createWikiPage(scope, input),
    onSuccess: (page) => {
      queryClient.setQueryData(wikiKeys.page(page.id), page);
      void queryClient.invalidateQueries({ queryKey: wikiKeys.tree(scope) });
    },
  });
}

/** Delete a page; children are detached by the backend. */
export function useDeleteWikiPage(scope: WikiScope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pageId: string) => deleteWikiPage(pageId),
    onSuccess: (_result, pageId) => {
      queryClient.removeQueries({ queryKey: wikiKeys.page(pageId) });
      void queryClient.invalidateQueries({ queryKey: wikiKeys.tree(scope) });
    },
  });
}

/**
 * One-off page update (rename, duplicate target, etc.). Autosave has its own
 * path in {@link useWikiAutosave}; both share the tree cache helper.
 */
export function useUpdateWikiPage(scope: WikiScope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pageId, input }: { pageId: string; input: UpdateWikiPageInput }) =>
      updateWikiPage(pageId, input),
    onSuccess: (page: WikiPageDetail) => {
      queryClient.setQueryData(wikiKeys.page(page.id), page);
      updateTreePage(queryClient, scope, page);
    },
  });
}

/**
 * Move a page between the workspace wiki and a project wiki. The page keeps its
 * id, so callers can navigate to it in the destination scope after this settles.
 * The source tree is invalidated; the destination tree is refetched on arrival.
 */
export function useMoveWikiPage(scope: WikiScope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pageId, projectId }: { pageId: string; projectId: string | null }) =>
      updateWikiPage(pageId, { project_id: projectId ?? "", parent_id: "" }),
    onSuccess: (page: WikiPageDetail) => {
      queryClient.setQueryData(wikiKeys.page(page.id), page);
      void queryClient.invalidateQueries({ queryKey: wikiKeys.tree(scope) });
      queryClient.removeQueries({ queryKey: wikiKeys.shares(page.id) });
    },
  });
}
