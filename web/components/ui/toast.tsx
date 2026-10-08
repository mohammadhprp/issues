"use client";

import { Toaster as SonnerToaster, toast } from "sonner";

/** Global toast host. Mounted once in the root layout. */
function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "group flex items-center gap-3 rounded-md border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg",
          title: "font-medium",
          description: "text-xs text-muted-foreground",
          actionButton:
            "rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground",
          cancelButton:
            "rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground",
          error: "border-destructive/30 text-destructive",
          success: "border-success/30",
        },
      }}
    />
  );
}

export { Toaster, toast };
