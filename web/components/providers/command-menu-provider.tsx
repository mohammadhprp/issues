"use client";

import type { LucideIcon } from "lucide-react";
import * as React from "react";

export interface CommandAction {
  id: string;
  label: string;
  group: string;
  icon?: LucideIcon;
  keywords?: string[];
  /** Display-only hint, e.g. "⌘K" or "G B". */
  shortcut?: string;
  perform: () => void;
}

interface CommandMenuContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Open the menu, optionally pre-filling the search field. */
  openMenu: (seed?: string) => void;
  actions: CommandAction[];
  seed: string;
  register: (key: string, actions: CommandAction[]) => () => void;
}

const CommandMenuContext = React.createContext<CommandMenuContextValue | null>(null);

export function CommandMenuProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [seed, setSeed] = React.useState("");
  const [actions, setActions] = React.useState<CommandAction[]>([]);
  const registry = React.useRef(new Map<string, CommandAction[]>());

  const sync = React.useCallback(() => {
    setActions(Array.from(registry.current.values()).flat());
  }, []);

  const register = React.useCallback(
    (key: string, next: CommandAction[]) => {
      registry.current.set(key, next);
      sync();
      return () => {
        if (registry.current.get(key) === next) {
          registry.current.delete(key);
          sync();
        }
      };
    },
    [sync],
  );

  const openMenu = React.useCallback((nextSeed?: string) => {
    setSeed(nextSeed ?? "");
    setOpen(true);
  }, []);

  // Global Cmd/Ctrl+K shortcut.
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSeed("");
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const value = React.useMemo<CommandMenuContextValue>(
    () => ({ open, setOpen, openMenu, actions, seed, register }),
    [open, openMenu, actions, seed, register],
  );

  return (
    <CommandMenuContext.Provider value={value}>{children}</CommandMenuContext.Provider>
  );
}

export function useCommandMenu(): CommandMenuContextValue {
  const context = React.useContext(CommandMenuContext);
  if (!context) {
    throw new Error("useCommandMenu must be used within <CommandMenuProvider>");
  }
  return context;
}

/**
 * Register a group of command actions. Callers must memoize `actions`
 * (e.g. with `useMemo`) so the registry does not thrash on every render.
 */
export function useRegisterCommands(key: string, actions: CommandAction[]) {
  const { register } = useCommandMenu();
  React.useEffect(() => register(key, actions), [key, actions, register]);
}
