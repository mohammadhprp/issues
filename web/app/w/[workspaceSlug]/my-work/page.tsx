"use client";

import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { MyWorkView } from "@/features/work";

function MyWorkFallback() {
  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:p-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-9 w-96 max-w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function MyWorkPage() {
  return (
    <Suspense fallback={<MyWorkFallback />}>
      <MyWorkView />
    </Suspense>
  );
}
