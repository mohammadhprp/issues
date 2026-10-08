"use client";

import type { Editor } from "@tiptap/react";
import {
  AtSign,
  Bold,
  Code,
  Code2,
  Columns3,
  ImagePlus,
  Italic,
  Link2,
  Link2Off,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Undo2,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WikiToolbarButton } from "@/components/wiki/wiki-toolbar-button";
import { cn } from "@/lib/utils";

import { toggleTaskList } from "./extensions";
import {
  addColumnAfter,
  addRowAfter,
  deleteColumn,
  deleteRow,
  deleteTable,
  insertTable,
  isInTable,
} from "./table-commands";

function useEditorTick(editor: Editor | null): void {
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!editor) return;
    const handler = () => setTick((tick) => tick + 1);
    editor.on("transaction", handler);
    editor.on("selectionUpdate", handler);
    return () => {
      editor.off("transaction", handler);
      editor.off("selectionUpdate", handler);
    };
  }, [editor]);
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />;
}

/**
 * Fixed formatting toolbar for the wiki editor. The `Cmd/Ctrl+K` link shortcut
 * is scoped to the editor DOM (capture phase + stopPropagation) so it never
 * collides with the global command menu.
 */
function EditorToolbar({ editor, onAttach }: { editor: Editor | null; onAttach?: () => void }) {
  useEditorTick(editor);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");

  const openLink = React.useCallback(() => {
    if (!editor) return;
    const href = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(href ?? "");
    setLinkOpen(true);
  }, [editor]);

  React.useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        openLink();
      }
    };
    dom.addEventListener("keydown", onKeyDown, true);
    return () => dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor, openLink]);

  if (!editor) {
    return (
      <div className="flex h-9 items-center gap-1 border-b border-border px-2" aria-hidden="true" />
    );
  }

  const applyLink = () => {
    const url = linkUrl.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else if (editor.state.selection.empty) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: url,
          marks: [{ type: "link", attrs: { href: url } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLinkOpen(false);
  };

  const inTable = isInTable(editor);
  const blockLabel = editor.isActive("heading", { level: 1 })
    ? "Heading 1"
    : editor.isActive("heading", { level: 2 })
      ? "Heading 2"
      : editor.isActive("heading", { level: 3 })
        ? "Heading 3"
        : "Text";

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      aria-controls="wiki-editor"
      className="flex flex-wrap items-center gap-0.5 border-b border-border bg-background px-2 py-1"
    >
      <WikiToolbarButton
        label="Undo"
        shortcut="⌘Z"
        icon={<Undo2 />}
        disabled={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      />
      <WikiToolbarButton
        label="Redo"
        shortcut="⇧⌘Z"
        icon={<Redo2 />}
        disabled={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      />
      <Divider />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
            aria-label={`Block type: ${blockLabel}`}
          >
            <Pilcrow className="size-3.5" />
            {blockLabel}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={() => editor.chain().focus().setParagraph().run()}>
            <Pilcrow /> Text
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            Heading 1
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            Heading 2
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            Heading 3
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Divider />

      <WikiToolbarButton
        label="Bold"
        shortcut="⌘B"
        active={editor.isActive("bold")}
        icon={<Bold />}
        onClick={() => editor.chain().focus().toggleBold().run()}
      />
      <WikiToolbarButton
        label="Italic"
        shortcut="⌘I"
        active={editor.isActive("italic")}
        icon={<Italic />}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      />
      <WikiToolbarButton
        label="Strikethrough"
        active={editor.isActive("strike")}
        icon={<Strikethrough />}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      />
      <WikiToolbarButton
        label="Inline code"
        active={editor.isActive("code")}
        icon={<Code />}
        onClick={() => editor.chain().focus().toggleCode().run()}
      />

      <Popover open={linkOpen} onOpenChange={setLinkOpen}>
        <PopoverTrigger asChild>
          <WikiToolbarButton
            label="Link"
            shortcut="⌘K"
            withTooltip={false}
            active={editor.isActive("link")}
            icon={<Link2 />}
            onClick={openLink}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-2">
          <label
            htmlFor="wiki-link-url"
            className="block text-2xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Link URL
          </label>
          <Input
            id="wiki-link-url"
            autoFocus
            value={linkUrl}
            placeholder="https://example.com"
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setLinkOpen(false);
              }}
            >
              <Link2Off />
              Remove
            </Button>
            <Button type="button" size="sm" onClick={applyLink}>
              Apply
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <WikiToolbarButton
        label="Mention a member"
        icon={<AtSign />}
        onClick={() => editor.chain().focus().insertContent("@").run()}
      />

      <Divider />

      <WikiToolbarButton
        label="Bulleted list"
        active={editor.isActive("bulletList")}
        icon={<List />}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      />
      <WikiToolbarButton
        label="Numbered list"
        active={editor.isActive("orderedList")}
        icon={<ListOrdered />}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      />
      <WikiToolbarButton
        label="Checklist"
        active={editor.isActive("taskList")}
        icon={<ListChecks />}
        onClick={() => toggleTaskList(editor)}
      />
      <WikiToolbarButton
        label="Blockquote"
        active={editor.isActive("blockquote")}
        icon={<Quote />}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      />
      <WikiToolbarButton
        label="Code block"
        active={editor.isActive("codeBlock")}
        icon={<Code2 />}
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
      />
      <WikiToolbarButton
        label="Divider"
        icon={<Minus />}
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      />
      <WikiToolbarButton
        label="Insert table"
        icon={<TableIcon />}
        onClick={() => insertTable(editor, 3, 3)}
      />

      {onAttach ? (
        <WikiToolbarButton
          label="Upload image or file"
          icon={<ImagePlus />}
          onClick={onAttach}
        />
      ) : null}

      {inTable ? (
        <>
          <Divider />
          <span className="px-1 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            Table
          </span>
          <WikiToolbarButton
            label="Add row below"
            icon={<Rows3 />}
            onClick={() => addRowAfter(editor)}
          />
          <WikiToolbarButton
            label="Add column right"
            icon={<Columns3 />}
            onClick={() => addColumnAfter(editor)}
          />
          <WikiToolbarButton
            label="Delete row"
            icon={<Trash2 />}
            onClick={() => deleteRow(editor)}
          />
          <WikiToolbarButton
            label="Delete column"
            icon={<Trash2 className="rotate-90" />}
            onClick={() => deleteColumn(editor)}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={cn("h-7 px-2 text-xs text-muted-foreground hover:text-destructive")}
            onClick={() => deleteTable(editor)}
          >
            Delete table
          </Button>
        </>
      ) : null}
    </div>
  );
}

export { EditorToolbar };
