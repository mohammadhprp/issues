"use client";

import { Building2 } from "lucide-react";
import { Suspense } from "react";

import { AdminWorkspaces } from "@/features/admin/components/admin-workspaces";

export default function AdminWorkspacesPage() {
  return (
    <Suspense fallback={<AdminWorkspacesFallback />}>
      <AdminWorkspaces />
    </Suspense>
  );
}

/** Rendered while the URL search params (and the first page) resolve. */
function AdminWorkspacesFallback() {
  return (
    <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Building2 className="size-4" />
        Loading workspaces…
      </div>
    </div>
  );
}
