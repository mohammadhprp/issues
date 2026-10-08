"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
  compact?: boolean;
}

function describe(error: unknown): { title: string; message: string } {
  if (error instanceof ApiError) {
    if (error.isNetworkError) {
      return {
        title: "Can't reach the server",
        message:
          "The Issues API is not responding. Make sure the backend is running, then try again.",
      };
    }
    if (error.status === 403) {
      return { title: "You don't have access", message: error.message };
    }
    if (error.status === 404) {
      return { title: "Not found", message: error.message };
    }
    if (error.status >= 500) {
      return {
        title: "Something went wrong",
        message: "The server ran into a problem. Try again in a moment.",
      };
    }
    return { title: "Request failed", message: error.message };
  }
  return {
    title: "Something went wrong",
    message:
      error instanceof Error && error.message
        ? error.message
        : "An unexpected error occurred.",
  };
}

/** Error state with a retry action, used by every async panel (spec §36). */
function ErrorState({ error, onRetry, title, className, compact }: ErrorStateProps) {
  const { title: defaultTitle, message } = describe(error);
  const requestId = error instanceof ApiError ? error.requestId : undefined;

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        compact ? "gap-1.5 p-6" : "gap-2 p-10",
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title ?? defaultTitle}</p>
        <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
          {message}
        </p>
        {requestId ? (
          <p className="font-mono text-2xs text-muted-foreground/70">
            Request {requestId}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-1" onClick={onRetry}>
          <RefreshCw />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export { ErrorState };
