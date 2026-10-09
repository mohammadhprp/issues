"use client";

import { Users } from "lucide-react";
import { Suspense } from "react";

import { AdminUsers } from "@/features/admin/components/admin-users";

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<AdminUsersFallback />}>
      <AdminUsers />
    </Suspense>
  );
}

/** Rendered while the URL search params (and the first page) resolve. */
function AdminUsersFallback() {
  return (
    <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Users className="size-4" />
        Loading users…
      </div>
    </div>
  );
}
