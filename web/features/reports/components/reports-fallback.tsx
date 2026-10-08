import { Skeleton } from "@/components/ui/skeleton";

/** Route-level fallback while the reports view hydrates its URL state. */
function ReportsFallback() {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 p-4 md:p-6" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-8 w-96" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export { ReportsFallback };
