"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { WikiPageIcon } from "@/components/wiki/wiki-page-icon";
import { cn } from "@/lib/utils";

export interface WikiBreadcrumbItem {
  id: string;
  title: string;
  icon: string | null;
}

export interface WikiBreadcrumbsProps {
  rootLabel: string;
  rootHref: string;
  items: WikiBreadcrumbItem[];
  currentId: string | null;
  onSelect: (pageId: string) => void;
  className?: string;
}

/** Ancestor trail for the selected page. */
function WikiBreadcrumbs({
  rootLabel,
  rootHref,
  items,
  currentId,
  onSelect,
  className,
}: WikiBreadcrumbsProps) {
  return (
    <nav aria-label="Page breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex items-center gap-1 overflow-hidden text-xs text-muted-foreground">
        <li className="shrink-0">
          <Link href={rootHref} className="rounded px-1 py-0.5 hover:text-foreground">
            {rootLabel}
          </Link>
        </li>
        {items.map((item) => {
          const current = item.id === currentId;
          return (
            <li key={item.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="size-3 shrink-0 text-muted-foreground/60" />
              {current ? (
                <span
                  aria-current="page"
                  className="flex min-w-0 items-center gap-1 truncate px-1 py-0.5 font-medium text-foreground"
                >
                  <WikiPageIcon icon={item.icon} className="text-sm" />
                  <span className="truncate">{item.title}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="flex min-w-0 items-center gap-1 truncate rounded px-1 py-0.5 hover:bg-accent hover:text-foreground"
                >
                  <WikiPageIcon icon={item.icon} className="text-sm" />
                  <span className="truncate">{item.title}</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { WikiBreadcrumbs };
