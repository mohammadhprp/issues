"use client";

import { mergeAttributes, Node, type Editor } from "@tiptap/react";

export interface MentionAttrs {
  id: string;
  label: string;
}

/**
 * Inline `@`-mention of a workspace member. Rendered as a non-editable atom so
 * a mention behaves like a single token.
 */
export const Mention = Node.create({
  name: "mention",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addAttributes() {
    return {
      id: { default: null },
      label: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="mention"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-type": "mention",
        "data-id": node.attrs.id,
        "data-label": node.attrs.label,
        class: "wiki-mention",
      }),
      `@${node.attrs.label ?? ""}`,
    ];
  },
});

/** Replace the `@query` range with a mention atom followed by a space. */
export function insertMention(
  editor: Editor,
  user: { user_id: string; name: string },
  range: { from: number; to: number },
): void {
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      { type: "mention", attrs: { id: user.user_id, label: user.name } },
      { type: "text", text: " " },
    ])
    .run();
}
