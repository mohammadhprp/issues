"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import * as React from "react";

import { sanitizeHtml } from "../../lib/sanitize";
import { wikiProseClass } from "./editor-styles";
import { wikiExtensions } from "./extensions/kit";

/**
 * Read-only renderer for stored wiki HTML. The content is sanitized with an
 * allow-list, then parsed through the TipTap schema (which drops anything the
 * schema does not know). No raw `dangerouslySetInnerHTML` is used.
 */
function WikiContentRenderer({ html }: { html: string | null }) {
  const editor = useEditor({
    extensions: wikiExtensions,
    content: "",
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: wikiProseClass,
        "data-wiki-content": "",
        "aria-readonly": "true",
      },
    },
  });

  React.useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(sanitizeHtml(html), { emitUpdate: false });
  }, [editor, html]);

  return <EditorContent editor={editor} />;
}

export { WikiContentRenderer };
