"use client";

import * as React from "react";

import { ErrorState } from "@/components/common/error-state";

/** Route-level error boundary. Keeps the app shell usable on failure. */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    // Surface the error for observability tooling.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md">
        <ErrorState error={error} onRetry={reset} title="Something went wrong" />
      </div>
    </div>
  );
}
