"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";

import { getSession } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { SessionPayload, User, Workspace } from "@/types";

interface SessionContextValue {
  user: User | null;
  workspaces: Workspace[];
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Non-auth errors only (a 401 simply means "signed out"). */
  error: ApiError | null;
  refetch: () => Promise<unknown>;
  setSession: (payload: SessionPayload) => void;
  clearSession: () => void;
}

const SessionContext = React.createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.session,
    queryFn: ({ signal }) => getSession(signal),
    retry: false,
    staleTime: 60_000,
  });

  const setSession = React.useCallback(
    (payload: SessionPayload) => {
      queryClient.setQueryData(queryKeys.session, payload);
    },
    [queryClient],
  );

  const clearSession = React.useCallback(() => {
    queryClient.setQueryData<SessionPayload | null>(queryKeys.session, null);
    queryClient.removeQueries({ queryKey: queryKeys.session });
  }, [queryClient]);

  const { data, isPending, refetch } = query;
  const error =
    query.error instanceof ApiError && !query.error.isUnauthorized
      ? query.error
      : null;
  const user = data?.user ?? null;

  const value = React.useMemo<SessionContextValue>(
    () => ({
      user,
      workspaces: data?.workspaces ?? [],
      isLoading: isPending && data === undefined,
      isAuthenticated: Boolean(user),
      error,
      refetch,
      setSession,
      clearSession,
    }),
    [user, data, isPending, error, refetch, setSession, clearSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = React.useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within <SessionProvider>");
  }
  return context;
}
