import { Suspense } from "react";

import { BacklogView } from "@/features/backlog/components/backlog-view";

/**
 * Project Backlog (spec §9): the canonical work queue with grouping, filters,
 * bulk actions, inline quick-create and Sprint Planning.
 */
export default function BacklogPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4" aria-busy="true">
          <div className="h-8 w-64 animate-skeleton rounded-md bg-muted" />
        </div>
      }
    >
      <BacklogView />
    </Suspense>
  );
}
