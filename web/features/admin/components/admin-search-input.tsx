"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { Input } from "@/components/ui/input";

const DEBOUNCE_MS = 300;

/**
 * Search box whose value lives in the `q` URL param, so filtered lists are
 * shareable and survive reloads. Writes are debounced to avoid a history entry
 * per keystroke.
 */
export function AdminSearchInput({ label, placeholder }: { label: string; placeholder: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlValue = searchParams.get("q") ?? "";
  const [value, setValue] = React.useState(urlValue);
  const [syncedUrlValue, setSyncedUrlValue] = React.useState(urlValue);

  // Keep the field in sync when the URL changes from outside this input
  // (back/forward, another control). React's documented "adjust state when a
  // prop changes" pattern — avoids a setState-in-effect cascade.
  if (urlValue !== syncedUrlValue) {
    setSyncedUrlValue(urlValue);
    setValue(urlValue);
  }

  React.useEffect(() => {
    const next = value.trim();
    if (next === urlValue.trim()) return;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (next) params.set("q", next);
      else params.delete("q");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [value, urlValue, pathname, router, searchParams]);

  return (
    <div className="relative w-full max-w-xs">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className="h-8 pl-8 text-sm"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}
