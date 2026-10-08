"use client";

import { useQuery, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type QueryOptions<TData> = Omit<
  UseQueryOptions<TData, Error, TData, QueryKey>,
  "queryKey" | "queryFn"
>;

export interface QueryBoundaryProps<TData> {
  queryKey: QueryKey;
  queryFn: (context: { signal: AbortSignal }) => Promise<TData>;
  options?: QueryOptions<TData>;
  /** Rendered while the query is loading. Defaults to a generic list skeleton. */
  skeleton?: ReactNode;
  /** Renders the resolved data. */
  children: (data: TData) => ReactNode;
  /** Optional: render a custom empty state instead of `children` when empty. */
  isEmpty?: (data: TData) => boolean;
  empty?: ReactNode;
  /** Overrides the default error presentation. */
  errorFallback?: (error: unknown, retry: () => void) => ReactNode;
  className?: string;
}

/**
 * Reusable async-state boundary: skeleton → error (with retry) → empty → data.
 * Guarantees no panel is ever blank while data is in flight (spec §36).
 */
function QueryBoundary<TData>({
  queryKey,
  queryFn,
  options,
  skeleton,
  children,
  isEmpty,
  empty,
  errorFallback,
  className,
}: QueryBoundaryProps<TData>) {
  const query = useQuery<TData, Error, TData, QueryKey>({
    queryKey,
    queryFn: ({ signal }) => queryFn({ signal }),
    ...options,
  });

  if (query.isPending) {
    return (
      <div className={cn(className)} aria-busy="true">
        {skeleton ?? <ListSkeleton />}
      </div>
    );
  }

  if (query.isError) {
    const retry = () => {
      void query.refetch();
    };
    if (errorFallback) {
      return <div className={cn(className)}>{errorFallback(query.error, retry)}</div>;
    }
    return (
      <ErrorState
        error={query.error}
        onRetry={
          query.error instanceof ApiError && query.error.isNotFound ? undefined : retry
        }
        className={className}
      />
    );
  }

  const data = query.data as TData;
  if (isEmpty && isEmpty(data)) {
    return <div className={cn(className)}>{empty ?? null}</div>;
  }

  return <div className={cn(className)}>{children(data)}</div>;
}

/** Generic list skeleton used when a panel does not provide one. */
function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-5 rounded-full" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-16" />
        </div>
      ))}
    </div>
  );
}

export { QueryBoundary, ListSkeleton };
