"use client";

import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ProjectSettings } from "@/features/projects";

function ProjectSettingsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-9 w-full max-w-xl" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export default function ProjectSettingsPage() {
  return (
    <Suspense fallback={<ProjectSettingsFallback />}>
      <ProjectSettings />
    </Suspense>
  );
}
