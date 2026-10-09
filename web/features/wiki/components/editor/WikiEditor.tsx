"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import * as React from "react";

import type { Member, WikiPage } from "@/types";

import { absoluteFileUrl, type UploadedFile, type WikiScope } from "../../api";
import { sanitizeHtml } from "../../lib/sanitize";
import { EditorToolbar } from "./EditorToolbar";
import { wikiProseClass } from "./editor-styles";
import { wikiExtensions } from "./extensions/kit";
import { MentionSuggestion } from "./MentionSuggestion";
import { SlashCommandMenu } from "./SlashCommandMenu";
import { AttachmentUpload, type AttachmentUploadHandle } from "../AttachmentUpload";

interface WikiEditorProps {
  page: WikiPage;
  scope: WikiScope;
  members: Member[];
  onBodyChange: (html: string) => void;
}

/**
 * Editable TipTap surface for a wiki page. Content is sanitized before it is
 * loaded, and every document change is forwarded to the autosave hook.
 */
function WikiEditor({ page, scope, members, onBodyChange }: WikiEditorProps) {
  const attachRef = React.useRef<AttachmentUploadHandle>(null);
  const bodyChangeRef = React.useRef(onBodyChange);
  React.useEffect(() => {
    bodyChangeRef.current = onBodyChange;
  }, [onBodyChange]);

  const editor = useEditor({
    extensions: wikiExtensions,
    content: "",
    editable: true,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        id: "wiki-editor",
        class: wikiProseClass,
        "data-wiki-content": "",
        "aria-label": "Page content",
        spellcheck: "true",
      },
    },
    onUpdate: ({ editor: instance }) => {
      bodyChangeRef.current(instance.getHTML());
    },
  });

  // Load the (sanitized) document whenever the selected page changes. We read
  // the body through a ref so cache updates from autosave never clobber typing.
  const pageRef = React.useRef(page);
  React.useEffect(() => {
    pageRef.current = page;
  }, [page]);
  React.useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(sanitizeHtml(pageRef.current.body), { emitUpdate: false });
  }, [editor, page.id]);

  const [isEmpty, setIsEmpty] = React.useState(true);
  React.useEffect(() => {
    if (!editor) return;
    const update = () => setIsEmpty(editor.isEmpty);
    update();
    editor.on("update", update);
    return () => {
      editor.off("update", update);
    };
  }, [editor]);

  const insertUploaded = React.useCallback(
    (file: UploadedFile) => {
      if (!editor) return;
      const url = absoluteFileUrl(file.url);
      if (file.mime_type.startsWith("image/")) {
        editor
          .chain()
          .focus()
          .insertContent({ type: "wikiImage", attrs: { src: url, alt: file.filename } })
          .run();
      } else {
        editor
          .chain()
          .focus()
          .insertContent({
            type: "paragraph",
            content: [
              {
                type: "text",
                text: `📎 ${file.filename}`,
                marks: [{ type: "link", attrs: { href: url } }],
              },
            ],
          })
          .run();
      }
    },
    [editor],
  );

  const openAttach = React.useCallback(() => attachRef.current?.open(), []);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <EditorToolbar editor={editor} onAttach={openAttach} />
      <AttachmentUpload
        ref={attachRef}
        scope={scope}
        pageId={page.id}
        renderTrigger={false}
        onUploaded={insertUploaded}
        className="px-3 pt-2"
      />
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="relative mx-auto w-full max-w-3xl px-6 py-6">
          <EditorContent editor={editor} />
          {isEmpty ? (
            <p className="pointer-events-none absolute left-6 top-6 text-[15px] text-muted-foreground/70">
              Start writing, or type “/” for commands and “@” to mention someone.
            </p>
          ) : null}
        </div>
      </div>
      <SlashCommandMenu editor={editor} onAttach={openAttach} />
      <MentionSuggestion editor={editor} members={members} />
    </div>
  );
}

export { WikiEditor };
