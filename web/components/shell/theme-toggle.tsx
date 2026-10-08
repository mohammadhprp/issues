"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMounted } from "@/lib/hooks/use-mounted";
import { MODE_OPTIONS, SYSTEM_THEME, type ThemeMode } from "@/lib/themes";
import { cn } from "@/lib/utils";

const MODE_ICONS: Record<ThemeMode, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

/**
 * Quick color-mode switcher for the topbar (Light / Dark / System). The design
 * system is chosen in Settings → Appearance, not here.
 */
function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const mounted = useMounted();

  const isDark = mounted && resolvedTheme === "dark";
  const Icon = !mounted ? Sun : isDark ? Moon : Sun;
  const active = (theme as ThemeMode | undefined) ?? SYSTEM_THEME;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle color mode"
          className={cn("text-muted-foreground", className)}
        >
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {MODE_OPTIONS.map((option) => {
          const selected = active === option.value;
          const OptionIcon = MODE_ICONS[option.value];
          return (
            <DropdownMenuItem
              key={option.value}
              onSelect={() => setTheme(option.value)}
              className={cn(selected && "bg-accent text-accent-foreground")}
            >
              <OptionIcon />
              <span>{option.label}</span>
              {selected ? <Check className="ml-auto" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { ThemeToggle };
