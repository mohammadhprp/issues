"use client";

import {
  Bold,
  Code,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
} from "lucide-react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { cn } from "@/lib/utils";

/**
 * Lightweight, safe "markdown-ish" renderer + editor used for issue
 * descriptions and comments. We render to React nodes (never
 * `dangerouslySetInnerHTML`), so user content can never inject markup.
 */

/** Minimal shape a mention target must expose (structurally satisfied by `Member`). */
export interface MentionCandidate {
  user_id: string;
  name: string;
  avatar_url?: string | null;
  email?: string;
}

type MentionMap = Map<string, MentionCandidate>;

/** Canonical mention syntax: `@[Display Name](user:<uuid>)`. */
const MENTION_PATTERN = /@\[[^\]\n]*\]\(user:([A-Za-z0-9_-]+)\)/;

type InlineMention = { kind: "mention"; id: string; name: string };

/** Parse a single token produced by the inline pattern into a mention, if it is one. */
function parseMention(token: string): InlineMention | null {
  if (!token.startsWith("@[")) return null;
  const match = MENTION_PATTERN.exec(token);
  if (!match) return null;
  const nameMatch = /^@\[([^\]\n]*)\]/.exec(token);
  return { kind: "mention", id: match[1], name: nameMatch?.[1] ?? match[1] };
}

function buildMentionMap(members?: MentionCandidate[]): MentionMap {
  const map: MentionMap = new Map();
  for (const member of members ?? []) map.set(member.user_id, member);
  return map;
}

export function looksLikeHtml(value: string): boolean {
  return /^\s*<[a-z][\s\S]*>/i.test(value);
}

/** Convert stored HTML (seed data) to plain text for display/editing. */
export function htmlToPlainText(html: string): string {
  if (!html) return "";
  const normalized = html
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*\/\s*p\s*>/gi, "\n\n")
    .replace(/<\s*\/\s*(li)\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(normalized).replace(/\n{3,}/g, "\n\n").trim();
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

/** Wrap plain text into simple HTML paragraphs for storage. */
export function plainTextToHtml(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const INLINE_PATTERN =
  /(@\[[^\]\n]*\]\(user:[A-Za-z0-9_-]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\))/g;

function MentionChip({ name }: { name: string }) {
  return (
    <span className="rounded bg-primary/10 px-1 font-medium text-primary">
      @{name}
    </span>
  );
}

function renderInline(
  text: string,
  keyPrefix: string,
  mentions?: MentionMap,
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const pattern = new RegExp(INLINE_PATTERN);
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;
    const mention = parseMention(token);
    if (mention) {
      const resolved = mentions?.get(mention.id)?.name ?? mention.name;
      nodes.push(<MentionChip key={key} name={resolved} />);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /\[([^\]]+)\]\(([^)]+)\)/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer noopener"
            className="text-primary underline underline-offset-2 hover:no-underline"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function renderLines(source: string, mentions?: MentionMap): React.ReactNode[] {
  const lines = source.split("\n");
  const blocks: React.ReactNode[] = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      index += 1;
      continue;
    }

    if (line.trimStart().startsWith("```")) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").trimStart().startsWith("```")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      index += 1;
      blocks.push(
        <pre
          key={`block-${key++}`}
          className="overflow-x-auto rounded-md border border-border bg-muted/60 p-2 font-mono text-xs text-foreground"
        >
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const sizes = ["text-base", "text-sm", "text-sm"];
      blocks.push(
        <p
          key={`block-${key++}`}
          className={cn("font-semibold text-foreground", sizes[level - 1])}
        >
          {renderInline(heading[2], `h-${key}`, mentions)}
        </p>,
      );
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index] ?? "")) {
        quote.push((lines[index] ?? "").replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push(
        <blockquote
          key={`block-${key++}`}
          className="border-l-2 border-border pl-3 text-muted-foreground"
        >
          {renderInline(quote.join(" "), `q-${key}`, mentions)}
        </blockquote>,
      );
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index] ?? "")) {
        items.push((lines[index] ?? "").replace(/^\s*[-*]\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ul key={`block-${key++}`} className="list-disc space-y-0.5 pl-5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, `ul-${key}-${itemIndex}`, mentions)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index] ?? "")) {
        items.push((lines[index] ?? "").replace(/^\s*\d+\.\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ol key={`block-${key++}`} className="list-decimal space-y-0.5 pl-5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, `ol-${key}-${itemIndex}`, mentions)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      (lines[index] ?? "").trim() !== "" &&
      !/^(#{1,3})\s+/.test(lines[index] ?? "") &&
      !/^>\s?/.test(lines[index] ?? "") &&
      !/^\s*[-*]\s+/.test(lines[index] ?? "") &&
      !/^\s*\d+\.\s+/.test(lines[index] ?? "") &&
      !(lines[index] ?? "").trimStart().startsWith("```")
    ) {
      paragraph.push(lines[index] ?? "");
      index += 1;
    }
    blocks.push(
      <p key={`block-${key++}`}>{renderInline(paragraph.join("\n"), `p-${key}`, mentions)}</p>,
    );
  }
  return blocks;
}

export interface RichTextViewProps {
  value: string | null | undefined;
  className?: string;
  empty?: React.ReactNode;
  /** Known workspace members used to resolve mention display names. */
  members?: MentionCandidate[];
}

/** Renders markdown-ish or stored-HTML content safely. */
export function RichTextView({ value, className, empty, members }: RichTextViewProps) {
  const source = React.useMemo(() => {
    if (!value) return "";
    return looksLikeHtml(value) ? htmlToPlainText(value) : value;
  }, [value]);
  const mentions = React.useMemo(() => buildMentionMap(members), [members]);

  if (!source.trim()) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        {empty ?? "No description yet."}
      </p>
    );
  }

  return (
    <div className={cn("space-y-2 text-sm leading-relaxed text-foreground", className)}>
      {renderLines(source, mentions)}
    </div>
  );
}

// ----------------------------------------------------------------- editor ---

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  onCancel?: () => void;
  placeholder?: string;
  ariaLabel: string;
  autoFocus?: boolean;
  minRows?: number;
  className?: string;
  disabled?: boolean;
  /** When provided, typing `@` opens a searchable mention picker. */
  members?: MentionCandidate[];
}

interface ToolbarAction {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  wrap: [string, string];
  block?: boolean;
}

const TOOLBAR: ToolbarAction[] = [
  { label: "Bold", icon: Bold, wrap: ["**", "**"] },
  { label: "Italic", icon: Italic, wrap: ["*", "*"] },
  { label: "Inline code", icon: Code, wrap: ["`", "`"] },
  { label: "Link", icon: Link2, wrap: ["[", "](url)"] },
  { label: "Bulleted list", icon: List, wrap: ["- ", ""], block: true },
  { label: "Numbered list", icon: ListOrdered, wrap: ["1. ", ""], block: true },
  { label: "Quote", icon: Quote, wrap: ["> ", ""], block: true },
];

interface MentionState {
  /** Index of the triggering `@` in the textarea value. */
  start: number;
  /** Text typed between `@` and the caret. */
  query: string;
}

/**
 * Detect an in-progress mention before the caret. A trigger is an `@` at the
 * start of the value or after whitespace/bracket, followed by up to 40
 * non-newline characters. Queries beginning with `[` are rejected so a
 * complete `@[Name](user:id)` token never reopens the picker.
 */
function detectMention(text: string, caret: number): MentionState | null {
  if (caret < 1) return null;
  const upto = text.slice(0, caret);
  const at = upto.lastIndexOf("@");
  if (at === -1) return null;
  const previous = at === 0 ? "" : upto.charAt(at - 1);
  if (previous && !/\s|[({\[]/.test(previous)) return null;
  const query = upto.slice(at + 1);
  if (query.includes("\n") || query.length > 40 || query.startsWith("[")) return null;
  return { start: at, query };
}

function filterMentionMembers(
  members: MentionCandidate[] | undefined,
  query: string,
): MentionCandidate[] {
  const list = members ?? [];
  const needle = query.trim().toLowerCase();
  if (!needle) return list.slice(0, 8);
  return list
    .filter(
      (member) =>
        member.name.toLowerCase().includes(needle) ||
        (member.email?.toLowerCase().includes(needle) ?? false),
    )
    .slice(0, 8);
}

/** Markdown-ish textarea with a compact formatting toolbar and @mentions. */
export function RichTextEditor({
  value,
  onChange,
  onSubmit,
  onCancel,
  placeholder,
  ariaLabel,
  autoFocus,
  minRows = 4,
  className,
  disabled,
  members,
}: RichTextEditorProps) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = React.useId();
  const [mention, setMention] = React.useState<MentionState | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);

  const candidates = React.useMemo(
    () => (mention ? filterMentionMembers(members, mention.query) : []),
    [members, mention],
  );
  const mentionOpen = mention !== null && (members?.length ?? 0) > 0;

  React.useEffect(() => {
    if (!mentionOpen) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [mentionOpen, activeIndex]);

  const apply = (action: ToolbarAction) => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    if (action.block) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const next = `${value.slice(0, lineStart)}${action.wrap[0]}${value.slice(lineStart)}`;
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = end + action.wrap[0].length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }
    const next = `${value.slice(0, start)}${action.wrap[0]}${selected}${action.wrap[1]}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      if (selected) {
        el.setSelectionRange(start + action.wrap[0].length, end + action.wrap[0].length);
      } else {
        const pos = start + action.wrap[0].length;
        el.setSelectionRange(pos, pos);
      }
    });
  };

  const insertMention = (member: MentionCandidate) => {
    const el = ref.current;
    if (!el || !mention) return;
    const caret = mention.start + 1 + mention.query.length;
    const following = value.slice(caret);
    const suffix = following.length === 0 || /^\s/.test(following) ? "" : " ";
    const token = `@[${member.name}](user:${member.user_id})${suffix}`;
    const next = value.slice(0, mention.start) + token + following;
    onChange(next);
    setMention(null);
    setActiveIndex(0);
    requestAnimationFrame(() => {
      el.focus();
      const pos = mention.start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div
      className={cn(
        "relative rounded-md border border-input bg-background shadow-sm transition-colors focus-within:border-ring",
        className,
      )}
    >
      <div className="flex items-center gap-0.5 border-b border-border px-1 py-1">
        {TOOLBAR.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              aria-label={action.label}
              title={action.label}
              disabled={disabled}
              onClick={() => apply(action)}
              className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <Icon className="size-3.5" />
            </button>
          );
        })}
      </div>
      <div className="relative">
        <textarea
          ref={ref}
          value={value}
          autoFocus={autoFocus}
          disabled={disabled}
          rows={minRows}
          aria-label={ariaLabel}
          placeholder={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={mentionOpen}
          aria-controls={mentionOpen ? listboxId : undefined}
          aria-activedescendant={
            mentionOpen && candidates[activeIndex]
              ? `${listboxId}-${candidates[activeIndex].user_id}`
              : undefined
          }
          onChange={(event) => {
            const nextValue = event.target.value;
            onChange(nextValue);
            const caret = event.target.selectionStart ?? nextValue.length;
            setMention(
              (members?.length ?? 0) > 0 ? detectMention(nextValue, caret) : null,
            );
            setActiveIndex(0);
          }}
          onBlur={() => setMention(null)}
          onKeyDown={(event) => {
            if (mentionOpen) {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((index) =>
                  candidates.length === 0 ? 0 : (index + 1) % candidates.length,
                );
                return;
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) =>
                  candidates.length === 0
                    ? 0
                    : (index - 1 + candidates.length) % candidates.length,
                );
                return;
              }
              if (
                (event.key === "Enter" && !event.metaKey && !event.ctrlKey) ||
                event.key === "Tab"
              ) {
                if (candidates.length > 0) {
                  event.preventDefault();
                  insertMention(candidates[activeIndex] ?? candidates[0]);
                  return;
                }
              }
              if (event.key === "Escape") {
                event.preventDefault();
                setMention(null);
                return;
              }
            }
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              onSubmit?.();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              onCancel?.();
            }
          }}
          className="block w-full resize-y bg-transparent px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
        />
        {mentionOpen ? (
          <div
            id={listboxId}
            role="listbox"
            aria-label="Mention a teammate"
            className="absolute left-2 right-2 top-1 z-50 max-h-56 overflow-auto rounded-md border border-border bg-popover p-1 text-sm shadow-md"
          >
            {candidates.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                No matching members
              </p>
            ) : (
              candidates.map((member, index) => (
                <button
                  key={member.user_id}
                  id={`${listboxId}-${member.user_id}`}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => insertMention(member)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left transition-colors",
                    index === activeIndex
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-accent/60",
                  )}
                >
                  <UserAvatar
                    user={{ id: member.user_id, name: member.name, avatar_url: member.avatar_url ?? null }}
                    size="xs"
                    showTooltip={false}
                  />
                  <span className="min-w-0 flex-1 truncate">{member.name}</span>
                </button>
              ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

