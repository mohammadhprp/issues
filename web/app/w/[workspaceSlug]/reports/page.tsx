"use client";

import { Suspense } from "react";

import { ReportsFallback, WorkspaceReportsView } from "@/features/reports";

/** Workspace reports: cross-project roll-up (spec §12). */
export default function WorkspaceReportsPage() {
  return (
    <Suspense fallback={<ReportsFallback />}>
      <WorkspaceReportsView />
    </Suspense>
  );
}
