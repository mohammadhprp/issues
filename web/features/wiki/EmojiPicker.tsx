"use client";

import { SmilePlus } from "lucide-react";
import * as React from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WikiPageIcon } from "@/components/wiki/wiki-page-icon";
import { cn } from "@/lib/utils";

const EMOJI = [
  "📄", "📝", "📚", "📘", "📗", "🗂️", "🗒️", "📌",
  "🚀", "🎯", "🧭", "🗺️", "🧱", "🛠️", "⚙️", "🔧",
  "💡", "🧠", "🔍", "📊", "📈", "🧪", "🐛", "✅",
  "🔒", "🔑", "🌐", "☁️", "🗄️", "🧩", "🏗️", "🧵",
  "👥", "🤝", "📣", "🏁", "⭐", "🔥", "❓", "⚠️",
];

export interface EmojiPickerProps {
  value: string;
  onChange: (emoji: string) => void;
  disabled?: boolean;
}

/** Emoji picker used for the page icon. */
function EmojiPicker({ value, onChange, disabled }: EmojiPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [custom, setCustom] = React.useState("");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={value ? `Page icon: ${value}. Change icon` : "Add page icon"}
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md border border-transparent text-lg transition-colors",
            "hover:border-border hover:bg-accent focus-visible:border-border",
            "disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent",
          )}
        >
          {value ? (
            <WikiPageIcon icon={value} className="text-lg" />
          ) : (
            <SmilePlus className="size-4 text-muted-foreground" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64">
        <div className="grid grid-cols-8 gap-0.5">
          {EMOJI.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Use ${emoji}`}
              onClick={() => {
                onChange(emoji);
                setOpen(false);
              }}
              className="flex size-7 items-center justify-center rounded text-base hover:bg-accent"
            >
              {emoji}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
          <input
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            placeholder="Custom emoji"
            aria-label="Custom emoji"
            maxLength={8}
            className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"
          />
          <button
            type="button"
            className="h-8 rounded-md border border-border px-2 text-xs font-medium hover:bg-accent"
            onClick={() => {
              const next = custom.trim();
              onChange(next);
              setCustom("");
              setOpen(false);
            }}
          >
            Set
          </button>
        </div>
        {value ? (
          <button
            type="button"
            className="mt-2 w-full rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            Remove icon
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

export { EmojiPicker };
