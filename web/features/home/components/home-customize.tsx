"use client";

import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import type { HomeSectionsState } from "../hooks";

interface HomeCustomizeMenuProps {
  home: HomeSectionsState;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Header "Customize" control: a popover of section checkboxes that persists
 * immediately on toggle. The trigger lives in the page header, but the popover
 * is controlled so the empty state can open the same menu.
 */
export function HomeCustomizeMenu({
  home,
  open,
  onOpenChange,
}: HomeCustomizeMenuProps) {
  const { sections, isVisible, toggle, showAll, reset } = home;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Customize home">
          <SlidersHorizontal />
          Customize
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <p className="text-sm font-medium text-foreground">Customize home</p>
        <div className="mt-2 space-y-0.5">
          {sections.map((section) => (
            <label
              key={section.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-sm px-1.5 py-1.5 text-sm text-foreground transition-colors hover:bg-accent/60"
            >
              <Checkbox
                checked={isVisible(section.id)}
                onCheckedChange={() => toggle(section.id)}
              />
              <span className="flex-1 select-none">{section.label}</span>
            </label>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
          <Button variant="ghost" size="sm" onClick={showAll}>
            Show all
          </Button>
          <Button variant="ghost" size="sm" onClick={reset}>
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
