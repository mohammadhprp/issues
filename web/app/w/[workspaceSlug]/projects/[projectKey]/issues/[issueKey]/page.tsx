"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";

import { IssuesFallback, IssuesView } from "@/features/issues";

/**
 * Deep-linkable issue route. Renders the list underneath and opens the issue in
 * a right-side drawer so reloading `/…/issues/ENG-123` keeps full context
 * (spec §8, §55).
 */
export default function IssueDetailPage() {
  const params = useParams<{ issueKey: string }>();
  return (
    <Suspense fallback={<IssuesFallback />}>
      <IssuesView issueKey={params.issueKey} />
    </Suspense>
  );
}
