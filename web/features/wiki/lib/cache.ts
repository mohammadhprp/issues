import type { QueryClient } from "@tanstack/react-query";

import type { WikiPage } from "@/types";

import {
  wikiKeys,
  type WikiNodeMeta,
  type WikiScope,
  type WikiTreeNode,
} from "../api";

type TreePatch = WikiPage & Partial<WikiNodeMeta>;

/** Recursively merge fresh summary fields for a page into a cached tree. */
function mapTree(nodes: WikiTreeNode[], page: TreePatch): WikiTreeNode[] {
  return nodes.map((node) => {
    if (node.id === page.id) {
      return {
        ...node,
        title: page.title,
        icon: page.icon,
        is_published: page.is_published,
        parent_id: page.parent_id,
        position: page.position,
        updated_at: page.updated_at,
        kind: page.kind ?? node.kind,
        tags: page.tags ?? node.tags,
        visibility: page.visibility ?? node.visibility,
      };
    }
    if (node.children.length > 0) {
      return { ...node, children: mapTree(node.children, page) };
    }
    return node;
  });
}

/** Keep the tree query in sync with a page mutation without a full refetch. */
export function updateTreePage(
  queryClient: QueryClient,
  scope: WikiScope,
  page: TreePatch,
): void {
  queryClient.setQueryData<WikiTreeNode[]>(wikiKeys.tree(scope), (nodes) =>
    nodes ? mapTree(nodes, page) : nodes,
  );
}
