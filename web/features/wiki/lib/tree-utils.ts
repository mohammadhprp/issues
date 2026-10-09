import type { WikiTreeNode } from "../api";

export interface FlatWikiPage {
  page: WikiTreeNode;
  depth: number;
}

/** Depth-first flatten of the ordered page tree. */
export function flattenTree(
  nodes: WikiTreeNode[],
  depth = 0,
  out: FlatWikiPage[] = [],
): FlatWikiPage[] {
  for (const page of nodes) {
    out.push({ page, depth });
    if (page.children.length > 0) flattenTree(page.children, depth + 1, out);
  }
  return out;
}

export function findPage(
  nodes: WikiTreeNode[],
  pageId: string | null | undefined,
): WikiTreeNode | null {
  if (!pageId) return null;
  for (const page of nodes) {
    if (page.id === pageId) return page;
    const match = findPage(page.children, pageId);
    if (match) return match;
  }
  return null;
}

/** Ancestors from the root down to (but excluding) the page itself. */
export function findAncestors(
  nodes: WikiTreeNode[],
  pageId: string,
  trail: WikiTreeNode[] = [],
): WikiTreeNode[] | null {
  for (const page of nodes) {
    if (page.id === pageId) return trail;
    const found = findAncestors(page.children, pageId, [...trail, page]);
    if (found) return found;
  }
  return null;
}

/** First root page — used as the default selection for an empty URL. */
export function firstPageId(nodes: WikiTreeNode[]): string | null {
  return nodes[0]?.id ?? null;
}

/** Every id in the subtree rooted at `pageId` (inclusive). */
export function subtreeIds(nodes: WikiTreeNode[], pageId: string): string[] {
  const root = findPage(nodes, pageId);
  if (!root) return [];
  const ids: string[] = [];
  const visit = (page: WikiTreeNode) => {
    ids.push(page.id);
    for (const child of page.children) visit(child);
  };
  visit(root);
  return ids;
}

/** Unique tags used anywhere in the tree, sorted for stable suggestions. */
export function collectTags(nodes: WikiTreeNode[]): string[] {
  const tags = new Set<string>();
  for (const { page } of flattenTree(nodes)) {
    for (const tag of page.tags ?? []) {
      const value = tag.trim();
      if (value) tags.add(value);
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

/**
 * Folder nodes that a page may be moved into, excluding the page's own subtree
 * (a node cannot become its own descendant) and folders outside the scope.
 */
export function moveTargets(nodes: WikiTreeNode[], pageId: string): WikiTreeNode[] {
  const excluded = new Set(subtreeIds(nodes, pageId));
  return flattenTree(nodes)
    .map((entry) => entry.page)
    .filter((page) => page.kind === "folder" && !excluded.has(page.id));
}
