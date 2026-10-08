"use client";

import { Suspense } from "react";

import { ProjectReportsView, ReportsFallback } from "@/features/reports";

/** Project reports (spec §12, Workflow D). */
export default function ProjectReportsPage() {
  return (
    <Suspense fallback={<ReportsFallback />}>
      <ProjectReportsView />
    </Suspense>
  );
}
