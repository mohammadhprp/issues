"use client";

import type { Editor, JSONContent } from "@tiptap/react";

/**
 * Structural table commands implemented with the built-in `insertContentAt`
 * command. We rebuild the table JSON and replace the node atomically, which
 * avoids needing `prosemirror-tables` while keeping selection mapping correct.
 */

interface TableContext {
  node: { toJSON: () => JSONContent; nodeSize: number };
  pos: number;
  rowIndex: number;
  colIndex: number;
}

function getTableContext(editor: Editor): TableContext | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "table") {
      return {
        node: {
          toJSON: () => node.toJSON() as JSONContent,
          nodeSize: node.nodeSize,
        },
        pos: $from.before(depth),
        rowIndex: $from.index(depth),
        colIndex: $from.index(depth + 1),
      };
    }
  }
  return null;
}

function blankCell(type: string, attrs?: Record<string, unknown>): JSONContent {
  return { type, attrs, content: [{ type: "paragraph" }] };
}

function applyTable(editor: Editor, ctx: TableContext, json: JSONContent): boolean {
  return editor
    .chain()
    .focus()
    .insertContentAt({ from: ctx.pos, to: ctx.pos + ctx.node.nodeSize }, json)
    .run();
}

export function isInTable(editor: Editor): boolean {
  return getTableContext(editor) !== null;
}

export function insertTable(editor: Editor, rows = 3, cols = 3): boolean {
  const body: JSONContent[] = Array.from({ length: rows }, (_, rowIndex) => ({
    type: "tableRow",
    content: Array.from({ length: cols }, () =>
      blankCell(rowIndex === 0 ? "tableHeader" : "tableCell"),
    ),
  }));
  return editor.chain().focus().insertContent({ type: "table", content: body }).run();
}

export function addRowAfter(editor: Editor): boolean {
  const ctx = getTableContext(editor);
  if (!ctx) return false;
  const json = ctx.node.toJSON();
  const rows = json.content ?? [];
  const source = rows[ctx.rowIndex];
  if (!source) return false;
  const newRow: JSONContent = {
    type: "tableRow",
    content: (source.content ?? []).map((cell) => blankCell(cell.type ?? "tableCell")),
  };
  rows.splice(ctx.rowIndex + 1, 0, newRow);
  return applyTable(editor, ctx, json);
}

export function addColumnAfter(editor: Editor): boolean {
  const ctx = getTableContext(editor);
  if (!ctx) return false;
  const json = ctx.node.toJSON();
  for (const row of json.content ?? []) {
    const cells = row.content ?? [];
    const template = cells[ctx.colIndex];
    const at = Math.min(ctx.colIndex + 1, cells.length);
    cells.splice(at, 0, blankCell(template?.type ?? "tableCell"));
  }
  return applyTable(editor, ctx, json);
}

export function deleteRow(editor: Editor): boolean {
  const ctx = getTableContext(editor);
  if (!ctx) return false;
  const json = ctx.node.toJSON();
  const rows = json.content ?? [];
  if (rows.length <= 1) return deleteTable(editor);
  rows.splice(ctx.rowIndex, 1);
  return applyTable(editor, ctx, json);
}

export function deleteColumn(editor: Editor): boolean {
  const ctx = getTableContext(editor);
  if (!ctx) return false;
  const json = ctx.node.toJSON();
  const rows = json.content ?? [];
  if ((rows[0]?.content?.length ?? 0) <= 1) return deleteTable(editor);
  for (const row of rows) {
    const cells = row.content ?? [];
    if (cells.length > ctx.colIndex) cells.splice(ctx.colIndex, 1);
  }
  return applyTable(editor, ctx, json);
}

export function deleteTable(editor: Editor): boolean {
  const ctx = getTableContext(editor);
  if (!ctx) return false;
  return editor
    .chain()
    .focus()
    .insertContentAt(
      { from: ctx.pos, to: ctx.pos + ctx.node.nodeSize },
      { type: "paragraph" },
    )
    .run();
}
