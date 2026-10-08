"use client";

import { Suspense } from "react";

import { IssuesFallback, IssuesView } from "@/features/issues";

export default function IssuesListPage() {
  return (
    <Suspense fallback={<IssuesFallback />}>
      <IssuesView />
    </Suspense>
  );
}
