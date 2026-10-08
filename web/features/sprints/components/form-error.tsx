import { AlertTriangle } from "lucide-react";

import { cn } from "@/lib/utils";

import { errorMessage } from "../lib";

export interface FormErrorProps {
  error: unknown;
  className?: string;
}

/** Inline, accessible error banner used by sprint dialogs. */
function FormError({ error, className }: FormErrorProps) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive",
        className,
      )}
    >
      <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
      <span>{errorMessage(error)}</span>
    </p>
  );
}

export { FormError };
