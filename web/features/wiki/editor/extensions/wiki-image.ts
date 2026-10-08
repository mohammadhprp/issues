"use client";

import { mergeAttributes, Node } from "@tiptap/react";

/**
 * Block image node. Uploaded attachments are inserted as `wikiImage` nodes
 * whose `src` points at the API download URL.
 */
export const WikiImage = Node.create({
  name: "wikiImage",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      width: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: "img[src]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes, { class: "wiki-image" })];
  },
});
