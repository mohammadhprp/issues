import { Suspense } from "react";

import { BoardView } from "@/features/board/components/board-view";

/**
 * Project Board (spec §10): configurable status columns with drag & drop,
 * optimistic updates, filters and a URL deep-linked issue preview.
 */
export default function BoardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4" aria-busy="true">
          <div className="h-8 w-64 animate-skeleton rounded-md bg-muted" />
        </div>
      }
    >
      <BoardView />
    </Suspense>
  );
}
