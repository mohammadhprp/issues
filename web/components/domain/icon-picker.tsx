"use client";

import { ChevronDown, Search, SmilePlus } from "lucide-react";
import * as React from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type EmojiEntry = readonly [char: string, name: string];

interface EmojiCategory {
  id: string;
  label: string;
  emoji: EmojiEntry[];
}

/** Curated, name-searchable emoji set grouped for scanning. */
const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "work",
    label: "Work",
    emoji: [
      ["🚀", "rocket launch ship"],
      ["🎯", "target goal"],
      ["🧭", "compass direction"],
      ["🗺️", "map world"],
      ["🧱", "brick wall"],
      ["🛠️", "tools build"],
      ["⚙️", "gear settings"],
      ["🔧", "wrench fix"],
      ["🔨", "hammer build"],
      ["📌", "pin"],
      ["📎", "paperclip attach"],
      ["📐", "triangular ruler"],
      ["📏", "straight ruler"],
      ["✏️", "pencil edit"],
      ["📝", "memo note"],
      ["📄", "document page"],
      ["📊", "bar chart analytics"],
      ["📈", "chart increasing growth"],
      ["🗂️", "card index"],
      ["🗄️", "file cabinet"],
      ["📁", "folder"],
      ["📅", "calendar"],
      ["⏰", "alarm clock"],
      ["⏳", "hourglass waiting"],
      ["💼", "briefcase work"],
      ["🏗️", "construction crane"],
      ["🏢", "office building"],
      ["🏛️", "classical building"],
      ["🧑‍💻", "technologist developer"],
      ["💻", "laptop"],
      ["🖥️", "desktop computer"],
      ["⌨️", "keyboard"],
      ["🖱️", "mouse"],
      ["📱", "mobile phone"],
      ["✉️", "envelope mail"],
      ["📦", "package box"],
      ["🔍", "magnifying glass search"],
      ["🧮", "abacus calculate"],
      ["🧾", "receipt invoice"],
      ["💳", "credit card"],
      ["💰", "money bag"],
      ["🔔", "bell notification"],
      ["🔗", "link chain"],
      ["🔑", "key"],
      ["🔒", "lock private"],
      ["🔓", "unlock open"],
      ["🧪", "test tube experiment"],
      ["🔬", "microscope"],
      ["🔭", "telescope"],
      ["🧹", "broom clean"],
    ],
  },
  {
    id: "people",
    label: "People",
    emoji: [
      ["👥", "people group team"],
      ["👤", "person user"],
      ["🧑‍💼", "office worker"],
      ["👨‍💼", "man office worker"],
      ["👩‍💼", "woman office worker"],
      ["🧑‍🔧", "mechanic"],
      ["🧑‍🎨", "artist"],
      ["🧑‍🚀", "astronaut"],
      ["🦸", "superhero"],
      ["🧙", "mage wizard"],
      ["🤝", "handshake deal"],
      ["👏", "clap applause"],
      ["🙌", "raised hands"],
      ["🙋", "raising hand"],
      ["🤷", "shrug"],
      ["👍", "thumbs up approve"],
      ["👎", "thumbs down reject"],
      ["👌", "ok hand"],
      ["✌️", "victory hand"],
      ["🤞", "crossed fingers"],
      ["👋", "wave hello"],
      ["🫡", "salute"],
      ["💪", "flexed bicep strong"],
      ["🧠", "brain idea"],
      ["👀", "eyes review"],
      ["❤️", "red heart love"],
      ["💙", "blue heart"],
      ["💜", "purple heart"],
      ["✨", "sparkles magic"],
      ["⭐", "star"],
      ["🌟", "glowing star"],
      ["🔥", "fire hot"],
      ["⚡", "high voltage bolt"],
      ["💥", "collision boom"],
      ["🎉", "party popper celebrate"],
      ["🏆", "trophy win"],
      ["🥇", "gold medal first"],
      ["🎁", "wrapped gift"],
      ["🎈", "balloon"],
      ["🍀", "four leaf clover luck"],
    ],
  },
  {
    id: "nature",
    label: "Nature",
    emoji: [
      ["🌱", "seedling grow"],
      ["🌿", "herb plant"],
      ["🍃", "leaf fluttering wind"],
      ["🌳", "deciduous tree"],
      ["🌲", "evergreen tree"],
      ["🌴", "palm tree"],
      ["🌵", "cactus"],
      ["🌷", "tulip"],
      ["🌹", "rose"],
      ["🌻", "sunflower"],
      ["🌸", "cherry blossom"],
      ["💐", "bouquet flowers"],
      ["🌊", "water wave ocean"],
      ["💧", "droplet water"],
      ["☀️", "sun sunny"],
      ["⛅", "sun behind cloud"],
      ["🌧️", "rain cloud"],
      ["⛈️", "thunder cloud storm"],
      ["❄️", "snowflake cold"],
      ["🌙", "crescent moon night"],
      ["🌕", "full moon"],
      ["🌠", "shooting star"],
      ["🪐", "ringed planet"],
      ["🌍", "earth globe europe africa"],
      ["🌎", "earth globe americas"],
      ["🌏", "earth globe asia australia"],
      ["🌋", "volcano"],
      ["🏔️", "snow capped mountain"],
      ["🏕️", "camping tent"],
      ["🌅", "sunrise"],
      ["🐶", "dog puppy"],
      ["🐱", "cat kitten"],
      ["🦊", "fox"],
      ["🐼", "panda"],
      ["🦁", "lion"],
      ["🦉", "owl"],
      ["🐝", "honeybee"],
      ["🦋", "butterfly"],
    ],
  },
  {
    id: "objects",
    label: "Objects",
    emoji: [
      ["💡", "light bulb idea"],
      ["🔦", "flashlight"],
      ["🕯️", "candle"],
      ["🛒", "shopping cart"],
      ["🎒", "backpack"],
      ["👓", "glasses"],
      ["🕶️", "sunglasses"],
      ["⌚", "watch"],
      ["📷", "camera"],
      ["🎥", "movie camera"],
      ["🎬", "clapper board"],
      ["🎨", "artist palette"],
      ["🖌️", "paintbrush"],
      ["✂️", "scissors cut"],
      ["📚", "books library"],
      ["📖", "open book read"],
      ["📕", "closed book red"],
      ["📗", "green book"],
      ["📘", "blue book"],
      ["📙", "orange book"],
      ["📓", "notebook"],
      ["📰", "newspaper news"],
      ["🔖", "bookmark"],
      ["🏷️", "label tag"],
      ["🎵", "musical note"],
      ["🎧", "headphone"],
      ["🎤", "microphone"],
      ["🎸", "guitar"],
      ["🎲", "game die dice"],
      ["🧩", "puzzle piece"],
      ["🎮", "video game controller"],
      ["🕹️", "joystick"],
      ["🏀", "basketball"],
      ["⚽", "soccer ball football"],
      ["🎾", "tennis"],
      ["🏓", "ping pong"],
      ["🥊", "boxing glove"],
      ["🏃", "runner run"],
      ["🧘", "person in lotus meditate"],
      ["🍎", "red apple fruit"],
      ["🍋", "lemon"],
      ["🍇", "grapes"],
      ["🍓", "strawberry"],
      ["🥑", "avocado"],
      ["🍕", "pizza"],
      ["🍔", "hamburger"],
      ["☕", "hot beverage coffee"],
      ["🍵", "teacup tea"],
      ["🚗", "car"],
      ["🚌", "bus"],
      ["🚚", "truck delivery"],
      ["🚲", "bicycle"],
      ["✈️", "airplane flight"],
      ["🏠", "house home"],
      ["🏰", "castle"],
    ],
  },
  {
    id: "symbols",
    label: "Symbols",
    emoji: [
      ["✅", "check mark button done"],
      ["☑️", "check box"],
      ["✔️", "check mark"],
      ["❌", "cross mark no"],
      ["➕", "plus add"],
      ["➖", "minus subtract"],
      ["❓", "question help"],
      ["❗", "exclamation important"],
      ["⚠️", "warning caution"],
      ["🚫", "prohibited"],
      ["♻️", "recycling symbol"],
      ["🔄", "counterclockwise arrows refresh"],
      ["🔁", "repeat loop"],
      ["▶️", "play button"],
      ["⏸️", "pause button"],
      ["⏹️", "stop button"],
      ["⏭️", "next track"],
      ["⏩", "fast forward"],
      ["🔽", "downwards button"],
      ["🔼", "upwards button"],
      ["⬆️", "up arrow"],
      ["⬇️", "down arrow"],
      ["⬅️", "left arrow"],
      ["➡️", "right arrow"],
      ["↔️", "left right arrow"],
      ["🔃", "clockwise arrows"],
      ["🆗", "ok button"],
      ["🆕", "new button"],
      ["🆓", "free button"],
      ["🆒", "cool button"],
      ["🔢", "input numbers"],
      ["🔤", "input latin letters"],
      ["#️⃣", "keycap hash"],
      ["1️⃣", "keycap one"],
      ["2️⃣", "keycap two"],
      ["3️⃣", "keycap three"],
      ["💯", "hundred points score"],
      ["🔴", "red circle"],
      ["🟠", "orange circle"],
      ["🟡", "yellow circle"],
      ["🟢", "green circle"],
      ["🔵", "blue circle"],
      ["🟣", "purple circle"],
      ["⚫", "black circle"],
      ["⚪", "white circle"],
      ["🟥", "red square"],
      ["🟩", "green square"],
      ["🟦", "blue square"],
      ["⬛", "black large square"],
      ["⬜", "white large square"],
      ["🔶", "large orange diamond"],
      ["🔷", "large blue diamond"],
      ["💠", "diamond with a dot"],
      ["🏁", "chequered flag finish"],
      ["🚩", "triangular flag"],
    ],
  },
];

const ALL_EMOJI: EmojiEntry[] = EMOJI_CATEGORIES.flatMap((category) => category.emoji);

export interface IconPickerProps {
  /** Current icon value; empty string means no icon. */
  value: string;
  /** Called with a trimmed glyph, or "" to clear. */
  onChange: (icon: string) => void;
  disabled?: boolean;
  /** Forwarded to the trigger so an external `<Label htmlFor>` can target it. */
  id?: string;
  className?: string;
  /** Accessible name for the trigger, e.g. "Project icon". */
  label?: string;
}

/**
 * Accessible popover emoji/glyph picker. The trigger is a button showing the
 * current icon (or a neutral placeholder), and the content offers a searchable,
 * category-grouped grid plus a free-text fallback for any glyph.
 */
function IconPicker({
  value,
  onChange,
  disabled,
  id,
  className,
  label = "icon",
}: IconPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [custom, setCustom] = React.useState("");

  const trimmed = value.trim();

  const results = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    return ALL_EMOJI.filter(([, name]) => name.includes(needle));
  }, [query]);

  function select(icon: string) {
    onChange(icon.trim());
    setOpen(false);
    setQuery("");
    setCustom("");
  }

  function setCustomValue() {
    const next = custom.trim();
    if (next) select(next);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={trimmed ? `${label}: ${trimmed}. Change icon` : `Choose ${label}`}
          className={cn(
            "flex h-9 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm transition-colors",
            "hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
            "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-background",
            className,
          )}
        >
          {trimmed ? (
            <span className="text-base leading-none" aria-hidden="true">
              {trimmed}
            </span>
          ) : (
            <SmilePlus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-left",
              !trimmed && "text-muted-foreground",
            )}
          >
            {trimmed ? "Change icon" : "Choose an icon"}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search icons…"
            aria-label="Search icons"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="max-h-64 overflow-y-auto px-2 py-2">
          {results ? (
            results.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                No icons match your search.
              </p>
            ) : (
              <div className="grid grid-cols-8 gap-0.5">
                {results.map(([char, name]) => (
                  <EmojiButton
                    key={`result-${name}-${char}`}
                    char={char}
                    name={name}
                    selected={char === trimmed}
                    onSelect={select}
                  />
                ))}
              </div>
            )
          ) : (
            EMOJI_CATEGORIES.map((category) => (
              <section key={category.id} className="mb-2 last:mb-0">
                <h4 className="px-1 py-1 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {category.label}
                </h4>
                <div className="grid grid-cols-8 gap-0.5">
                  {category.emoji.map(([char, name]) => (
                    <EmojiButton
                      key={`${category.id}-${name}-${char}`}
                      char={char}
                      name={name}
                      selected={char === trimmed}
                      onSelect={select}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        <div className="border-t border-border p-2">
          <div className="flex items-center gap-2">
            <input
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  setCustomValue();
                }
              }}
              placeholder="Paste any emoji…"
              aria-label="Custom icon"
              className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
            />
            <button
              type="button"
              disabled={!custom.trim()}
              onClick={setCustomValue}
              className="h-8 rounded-md border border-border px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50"
            >
              Set
            </button>
          </div>
          {trimmed ? (
            <button
              type="button"
              onClick={() => select("")}
              className="mt-2 w-full rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
            >
              Remove icon
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface EmojiButtonProps {
  char: string;
  name: string;
  selected: boolean;
  onSelect: (char: string) => void;
}

function EmojiButton({ char, name, selected, onSelect }: EmojiButtonProps) {
  return (
    <button
      type="button"
      aria-label={`Use ${name}`}
      aria-pressed={selected}
      onClick={() => onSelect(char)}
      className={cn(
        "flex size-8 items-center justify-center rounded text-base leading-none transition-colors",
        "hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        selected && "bg-accent ring-1 ring-ring",
      )}
    >
      <span aria-hidden="true">{char}</span>
    </button>
  );
}

export { IconPicker };
