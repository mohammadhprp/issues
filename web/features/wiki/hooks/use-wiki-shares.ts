"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { ID } from "@/types";

import {
  createWikiShare,
  deleteWikiShare,
  listWikiShares,
  wikiKeys,
  type CreateWikiShareInput,
} from "../api";

/** Explicit user/team shares for a page. Enabled lazily while the dialog is open. */
export function useWikiShares(pageId: ID | null, enabled = true) {
  return useQuery({
    queryKey: wikiKeys.shares(pageId ?? "none"),
    queryFn: ({ signal }) => listWikiShares(pageId as ID, signal),
    enabled: Boolean(pageId) && enabled,
    staleTime: 15_000,
  });
}

export function useCreateWikiShare(pageId: ID | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWikiShareInput) => createWikiShare(pageId as ID, input),
    onSuccess: () => {
      if (pageId) {
        void queryClient.invalidateQueries({ queryKey: wikiKeys.shares(pageId) });
      }
    },
  });
}

export function useDeleteWikiShare(pageId: ID | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shareId: ID) => deleteWikiShare(pageId as ID, shareId),
    onSuccess: () => {
      if (pageId) {
        void queryClient.invalidateQueries({ queryKey: wikiKeys.shares(pageId) });
      }
    },
  });
}
