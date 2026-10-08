"use client";

import {
  mergeAttributes,
  Node,
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type Editor,
  type NodeViewProps,
} from "@tiptap/react";

import { cn } from "@/lib/utils";

/**
 * Interactive checklist item. The checkbox is rendered by a React node view and
 * writes back to the `checked` attribute; the serialized HTML keeps a
 * `data-checked` marker so the state survives a round-trip to the API.
 */
function TaskItemView({ node, updateAttributes, editor }: NodeViewProps) {
  const checked = Boolean(node.attrs.checked);
  const disabled = !editor.isEditable;
  return (
    <NodeViewWrapper
      as="li"
      data-type="taskItem"
      data-checked={checked ? "true" : "false"}
      className="flex list-none items-start gap-2"
    >
      <label
        contentEditable={false}
        className="mt-[3px] flex size-4 shrink-0 items-center justify-center"
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-label={checked ? "Mark task incomplete" : "Mark task complete"}
          onChange={() => updateAttributes({ checked: !checked })}
          className="size-3.5 cursor-pointer rounded-sm accent-primary disabled:cursor-default"
        />
      </label>
      <NodeViewContent
        as="div"
        className={cn(
          "min-w-0 flex-1 [&>p]:my-0",
          checked && "text-muted-foreground line-through",
        )}
      />
    </NodeViewWrapper>
  );
}

export const TaskItem = Node.create({
  name: "taskItem",
  content: "paragraph block*",
  defining: true,
  group: "listItem",

  addOptions() {
    return { nested: false };
  },

  addAttributes() {
    return {
      checked: {
        default: false,
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-checked") === "true",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-checked": attributes.checked ? "true" : "false",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'li[data-type="taskItem"]', priority: 51 }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "li",
      mergeAttributes(HTMLAttributes, {
        "data-type": "taskItem",
        "data-checked": node.attrs.checked ? "true" : "false",
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TaskItemView);
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
      "Shift-Tab": () => this.editor.commands.liftListItem(this.name),
      Tab: () => this.editor.commands.sinkListItem(this.name),
    };
  },
});

export const TaskList = Node.create({
  name: "taskList",
  group: "block list",
  content: "taskItem+",
  defining: true,

  addOptions() {
    return { itemTypeName: "taskItem" };
  },

  parseHTML() {
    return [{ tag: 'ul[data-type="taskList"]', priority: 51 }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["ul", mergeAttributes(HTMLAttributes, { "data-type": "taskList" }), 0];
  },
});

/** Toolbar helper: wrap the current block in a checklist or unwrap an existing one. */
export function toggleTaskList(editor: Editor): boolean {
  if (editor.isActive("taskList")) {
    return editor.chain().focus().liftListItem("taskItem").run();
  }
  return editor
    .chain()
    .focus()
    .insertContent({
      type: "taskList",
      content: [
        {
          type: "taskItem",
          attrs: { checked: false },
          content: [{ type: "paragraph" }],
        },
      ],
    })
    .run();
}
