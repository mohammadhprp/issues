import StarterKit from "@tiptap/starter-kit";

import {
  Mention,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList,
  WikiImage,
} from "./index";

/**
 * The shared wiki extension kit. Kept in one place so the editable editor and
 * the read-only renderer always parse documents identically.
 */
export const wikiExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4] },
    link: {
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
    },
  }),
  TaskList,
  TaskItem,
  WikiImage,
  Mention,
  Table,
  TableRow,
  TableHeader,
  TableCell,
];
