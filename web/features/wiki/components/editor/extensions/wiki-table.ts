"use client";

import { mergeAttributes, Node } from "@tiptap/react";

/**
 * A small table family (table / row / header / cell) implemented directly on
 * top of ProseMirror's schema. We intentionally do not depend on
 * `prosemirror-tables`: MVP tables support insertion, typing and structural
 * row/column commands (see `table-commands.ts`) without cell-range selection.
 */

function cellAttributes() {
  return {
    colspan: {
      default: 1,
      parseHTML: (element: HTMLElement) =>
        Number(element.getAttribute("colspan") ?? "1") || 1,
      renderHTML: (attributes: Record<string, unknown>) =>
        Number(attributes.colspan) > 1 ? { colspan: String(attributes.colspan) } : {},
    },
    rowspan: {
      default: 1,
      parseHTML: (element: HTMLElement) =>
        Number(element.getAttribute("rowspan") ?? "1") || 1,
      renderHTML: (attributes: Record<string, unknown>) =>
        Number(attributes.rowspan) > 1 ? { rowspan: String(attributes.rowspan) } : {},
    },
    colwidth: { default: null, renderHTML: () => ({}) },
  };
}

export const Table = Node.create({
  name: "table",
  group: "block",
  content: "tableRow+",
  isolating: true,

  parseHTML() {
    return [{ tag: "table" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["table", mergeAttributes(HTMLAttributes, { class: "wiki-table" }), ["tbody", 0]];
  },
});

export const TableRow = Node.create({
  name: "tableRow",
  content: "(tableCell | tableHeader)*",
  isolating: true,

  parseHTML() {
    return [{ tag: "tr" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["tr", mergeAttributes(HTMLAttributes), 0];
  },
});

export const TableHeader = Node.create({
  name: "tableHeader",
  content: "block+",
  isolating: true,

  addAttributes: cellAttributes,

  parseHTML() {
    return [{ tag: "th" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["th", mergeAttributes(HTMLAttributes), 0];
  },
});

export const TableCell = Node.create({
  name: "tableCell",
  content: "block+",
  isolating: true,

  addAttributes: cellAttributes,

  parseHTML() {
    return [{ tag: "td" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["td", mergeAttributes(HTMLAttributes), 0];
  },
});
