import { describe, expect, it } from "vitest";

import type { WikiTreeNode } from "@/features/wiki/api";
import { findAncestors, findPage, firstPageId, flattenTree, subtreeIds } from "@/features/wiki/lib/tree-utils";

function node(id: string, title: string, children: WikiTreeNode[] = []): WikiTreeNode {
  return {
    id,
    workspace_id: "ws",
    project_id: "p",
    title,
    icon: null,
    parent_id: null,
    position: 0,
    is_published: true,
    author: null,
    updated_at: "2026-01-01T00:00:00Z",
    children,
  };
}

const tree = [
  node("a", "A", [node("a1", "A1", [node("a1x", "A1X")]), node("a2", "A2")]),
  node("b", "B"),
];

describe("wiki tree utilities", () => {
  it("flattens depth-first with depth", () => {
    expect(flattenTree(tree).map((entry) => [entry.page.id, entry.depth])).toEqual([
      ["a", 0],
      ["a1", 1],
      ["a1x", 2],
      ["a2", 1],
      ["b", 0],
    ]);
  });

  it("finds nested pages", () => {
    expect(findPage(tree, "a1x")?.title).toBe("A1X");
    expect(findPage(tree, "missing")).toBeNull();
  });

  it("returns ancestor trails", () => {
    expect(findAncestors(tree, "a1x")?.map((page) => page.id)).toEqual(["a", "a1"]);
    expect(findAncestors(tree, "a")).toEqual([]);
  });

  it("collects subtree ids and the first page", () => {
    expect(subtreeIds(tree, "a")).toEqual(["a", "a1", "a1x", "a2"]);
    expect(firstPageId(tree)).toBe("a");
    expect(firstPageId([])).toBeNull();
  });
});
