/**
 * Shared prose styling for the TipTap surface. Applied to both the editable
 * editor and the read-only renderer so stored documents look identical in both
 * modes. Everything references semantic tokens (spec §6/§23).
 */
export const wikiProseClass = [
  "min-h-[60vh] outline-none",
  "text-[15px] leading-7 text-foreground",
  "[&_p]:my-3",
  "[&_h1]:mb-3 [&_h1]:mt-8 [&_h1]:scroll-mt-24 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:tracking-tight",
  "[&_h2]:mb-2.5 [&_h2]:mt-7 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight",
  "[&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:scroll-mt-24 [&_h3]:text-base [&_h3]:font-semibold",
  "[&_h4]:mb-2 [&_h4]:mt-5 [&_h4]:scroll-mt-24 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-wide [&_h4]:text-muted-foreground",
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_li]:my-1 [&_li>p]:my-0",
  "[&_ul[data-type=taskList]]:my-2 [&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:space-y-1 [&_ul[data-type=taskList]]:pl-0",
  "[&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-muted-foreground",
  "[&_hr]:my-6 [&_hr]:border-border",
  "[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-border [&_pre]:bg-muted/60 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-[13px] [&_pre]:leading-6",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[inherit]",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-primary/80",
  "[&_.wiki-image]:my-3 [&_.wiki-image]:max-w-full [&_.wiki-image]:rounded-md [&_.wiki-image]:border [&_.wiki-image]:border-border",
  "[&_.wiki-mention]:rounded [&_.wiki-mention]:bg-primary/10 [&_.wiki-mention]:px-1 [&_.wiki-mention]:py-0.5 [&_.wiki-mention]:font-medium [&_.wiki-mention]:text-primary",
  "[&_.wiki-table]:my-4 [&_.wiki-table]:w-full [&_.wiki-table]:border-collapse [&_.wiki-table]:text-sm",
  "[&_.wiki-table_td]:border [&_.wiki-table_td]:border-border [&_.wiki-table_td]:px-2.5 [&_.wiki-table_td]:py-1.5 [&_.wiki-table_td]:align-top",
  "[&_.wiki-table_th]:border [&_.wiki-table_th]:border-border [&_.wiki-table_th]:bg-muted/50 [&_.wiki-table_th]:px-2.5 [&_.wiki-table_th]:py-1.5 [&_.wiki-table_th]:text-left [&_.wiki-table_th]:font-semibold",
  "[&_.ProseMirror-selectednode]:rounded [&_.ProseMirror-selectednode]:ring-2 [&_.ProseMirror-selectednode]:ring-primary/40",
].join(" ");
