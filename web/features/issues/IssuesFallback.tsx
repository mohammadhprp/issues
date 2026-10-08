import { Skeleton } from "@/components/ui/skeleton";

/** Loading fallback for the Suspense boundary around `IssuesView`. */
export function IssuesFallback() {
  return (
    <div className="space-y-3 p-4 md:p-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-8 w-40" />
      </div>
      <Skeleton className="h-8 w-full" />
      <div className="space-y-1.5 rounded-lg border border-border p-2">
        {Array.from({ length: 12 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}
