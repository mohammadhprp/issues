export interface OutlineHeading {
  id: string;
  level: number;
  /** Zero-based position among all headings in the document. */
  index: number;
  text: string;
}

/**
 * Extract headings from stored HTML. Used to build the right-side page outline
 * for both the editor and the read-only view (positions map to the rendered
 * heading order).
 */
export function headingsFromHtml(html: string | null | undefined): OutlineHeading[] {
  if (!html || typeof window === "undefined" || typeof DOMParser === "undefined") {
    return [];
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const nodes = Array.from(doc.querySelectorAll("h1, h2, h3, h4"));
  const headings: OutlineHeading[] = [];
  for (const node of nodes) {
    const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    headings.push({
      id: `outline-${headings.length}`,
      level: Number(node.tagName.slice(1)) || 1,
      index: headings.length,
      text,
    });
  }
  return headings;
}
