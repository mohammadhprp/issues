"use client";

import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { WorkspaceSettings } from "@/features/settings";

function SettingsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    </div>
  );
}

export default function WorkspaceSettingsPage() {
  return (
    <Suspense fallback={<SettingsFallback />}>
      <WorkspaceSettings />
    </Suspense>
  );
}
