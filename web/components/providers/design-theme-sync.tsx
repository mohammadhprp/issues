"use client";

import * as React from "react";

import { useDesign } from "@/lib/stores/design-store";

/**
 * Applies the persisted design as `data-theme` on `<html>`. Mode (light/dark)
 * is owned by next-themes; this only writes the orthogonal design preference.
 */
export function DesignThemeSync() {
  const { design, mounted } = useDesign();

  React.useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    if (root.dataset.theme === design) return;
    root.dataset.theme = design;
  }, [design, mounted]);

  return null;
}
