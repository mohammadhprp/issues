"use client";

import type { Editor } from "@tiptap/react";
import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Table as TableIcon,
  Type,
  type LucideIcon,
} from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { toggleTaskList } from "./extensions";
import { insertTable } from "./table-commands";

interface SlashItem {
  id: string;
  title: string;
  hint: string;
  keywords: string;
  icon: LucideIcon;
  run: (editor: Editor) => void;
}

interface SuggestionState {
  open: boolean;
  query: string;
  from: number;
  to: number;
  left: number;
  top: number;
}

const CLOSED: SuggestionState = { open: false, query: "", from: 0, to: 0, left: 0, top: 0 };

function buildItems(onAttach?: () => void): SlashItem[] {
  const items: SlashItem[] = [
    {
      id: "paragraph",
      title: "Text",
      hint: "Plain paragraph",
      keywords: "paragraph text body",
      icon: Type,
      run: (editor) => editor.chain().focus().setParagraph().run(),
    },
    {
      id: "h1",
      title: "Heading 1",
      hint: "Large section heading",
      keywords: "h1 title heading",
      icon: Heading1,
      run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      id: "h2",
      title: "Heading 2",
      hint: "Medium section heading",
      keywords: "h2 subtitle heading",
      icon: Heading2,
      run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      id: "h3",
      title: "Heading 3",
      hint: "Small section heading",
      keywords: "h3 heading",
      icon: Heading3,
      run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      id: "bullet",
      title: "Bulleted list",
      hint: "Unordered list",
      keywords: "ul bullet list",
      icon: List,
      run: (editor) => editor.chain().focus().toggleBulletList().run(),
    },
    {
      id: "ordered",
      title: "Numbered list",
      hint: "Ordered list",
      keywords: "ol number ordered list",
      icon: ListOrdered,
      run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      id: "task",
      title: "Checklist",
      hint: "Track tasks with checkboxes",
      keywords: "todo task checkbox checklist",
      icon: ListChecks,
      run: (editor) => toggleTaskList(editor),
    },
    {
      id: "quote",
      title: "Quote",
      hint: "Blockquote",
      keywords: "quote blockquote",
      icon: Quote,
      run: (editor) => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      id: "code",
      title: "Code block",
      hint: "Preformatted code",
      keywords: "code pre block",
      icon: Code2,
      run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      id: "divider",
      title: "Divider",
      hint: "Horizontal rule",
      keywords: "hr divider separator rule",
      icon: Minus,
      run: (editor) => editor.chain().focus().setHorizontalRule().run(),
    },
    {
      id: "table",
      title: "Table",
      hint: "Insert a 3×3 table",
      keywords: "table grid rows columns",
      icon: TableIcon,
      run: (editor) => insertTable(editor, 3, 3),
    },
  ];
  if (onAttach) {
    items.push({
      id: "attachment",
      title: "Image or file",
      hint: "Upload an attachment",
      keywords: "image file upload attachment picture",
      icon: ImagePlus,
      run: () => onAttach(),
    });
  }
  return items;
}

/**
 * Editor-scoped `/` command menu. It only triggers at the start of a text
 * block, so it never interferes with literal slashes in prose.
 */
function SlashCommandMenu({
  editor,
  onAttach,
}: {
  editor: Editor | null;
  onAttach?: () => void;
}) {
  const [state, setState] = React.useState<SuggestionState>(CLOSED);
  const [active, setActive] = React.useState(0);
  const stateRef = React.useRef(state);
  const activeRef = React.useRef(active);
  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);
  React.useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const items = React.useMemo(() => buildItems(onAttach), [onAttach]);
  const filtered = React.useMemo(() => {
    const q = state.query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.keywords.includes(q),
    );
  }, [items, state.query]);
  const filteredRef = React.useRef(filtered);
  React.useEffect(() => {
    filteredRef.current = filtered;
  }, [filtered]);

  const close = React.useCallback(() => {
    setState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const detect = React.useCallback(() => {
    if (!editor || !editor.isEditable) return;
    const { selection } = editor.state;
    if (!selection.empty) {
      close();
      return;
    }
    const { $from } = selection;
    if ($from.parent.type.name !== "paragraph") {
      close();
      return;
    }
    const text = $from.parent.textContent.slice(0, $from.parentOffset);
    const match = /^\/([^\s]*)$/.exec(text);
    if (!match) {
      close();
      return;
    }
    const query = match[1] ?? "";
    const to = $from.pos;
    const from = to - query.length - 1;
    const coords = editor.view.coordsAtPos(to);
    setState({ open: true, query, from, to, left: coords.left, top: coords.bottom + 6 });
    setActive(0);
  }, [editor, close]);

  React.useEffect(() => {
    if (!editor) return;
    const handler = () => detect();
    editor.on("update", handler);
    editor.on("selectionUpdate", handler);
    editor.on("focus", handler);
    return () => {
      editor.off("update", handler);
      editor.off("selectionUpdate", handler);
      editor.off("focus", handler);
    };
  }, [editor, detect]);

  const select = React.useCallback(
    (index: number) => {
      const item = filteredRef.current[index];
      const current = stateRef.current;
      if (!item || !current.open || !editor) return;
      editor.chain().focus().deleteRange({ from: current.from, to: current.to }).run();
      item.run(editor);
      close();
    },
    [editor, close],
  );

  React.useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      const list = filteredRef.current;
      if (!stateRef.current.open || list.length === 0) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((index) => (index + 1) % list.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((index) => (index - 1 + list.length) % list.length);
      } else if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        select(activeRef.current);
      } else if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    dom.addEventListener("keydown", onKeyDown, true);
    return () => dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor, select, close]);

  if (!state.open || filtered.length === 0 || typeof window === "undefined") {
    return null;
  }

  const left = Math.max(8, Math.min(state.left, window.innerWidth - 300));
  const top = Math.min(state.top, window.innerHeight - 320);

  return (
    <div
      role="listbox"
      aria-label="Insert block"
      className="fixed z-50 max-h-72 w-72 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-lg"
      style={{ left, top }}
    >
      <p className="px-2 py-1 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
        Blocks
      </p>
      {filtered.map((item, index) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={index === active}
            onMouseEnter={() => setActive(index)}
            onMouseDown={(event) => {
              event.preventDefault();
              select(index);
            }}
            className={cn(
              "flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left transition-colors",
              index === active ? "bg-accent text-accent-foreground" : "text-foreground",
            )}
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded border border-border bg-background text-muted-foreground">
              <Icon className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{item.title}</span>
              <span className="block truncate text-2xs text-muted-foreground">
                {item.hint}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export { SlashCommandMenu };
