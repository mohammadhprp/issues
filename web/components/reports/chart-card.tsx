import * as React from "react";

import { Section } from "@/components/common/section";
import { Skeleton } from "@/components/ui/skeleton";

export interface ChartCardProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  /** Reserved content height (px) used for the loading skeleton. */
  height?: number;
  isLoading?: boolean;
  className?: string;
  contentClassName?: string;
  children?: React.ReactNode;
}

/**
 * Panel wrapper for a chart or list widget: a {@link Section} with a reserved
 * height so loading never causes layout shift and charts stay aligned in a grid.
 */
function ChartCard({
  title,
  description,
  action,
  height = 260,
  isLoading = false,
  className,
  contentClassName,
  children,
}: ChartCardProps) {
  return (
    <Section
      title={title}
      description={description}
      action={action}
      className={className}
      contentClassName={contentClassName}
    >
      {isLoading ? (
        <Skeleton className="w-full" style={{ height }} aria-busy="true" />
      ) : (
        children
      )}
    </Section>
  );
}

/** Standalone skeleton for a chart card used before data resolves. */
function ChartCardSkeleton({
  title,
  height = 260,
  className,
}: {
  title?: React.ReactNode;
  height?: number;
  className?: string;
}) {
  return (
    <Section title={title} className={className}>
      <Skeleton className="w-full" style={{ height }} aria-busy="true" />
    </Section>
  );
}

export { ChartCard, ChartCardSkeleton };
