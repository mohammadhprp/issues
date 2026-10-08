"use client";

import { ThemeProvider } from "next-themes";

import { CommandMenuProvider } from "@/components/providers/command-menu-provider";
import { DesignThemeSync } from "@/components/providers/design-theme-sync";
import { SessionProvider } from "@/components/providers/session-provider";
import { CommandMenu } from "@/components/shell/command-menu";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryProvider } from "@/lib/query/query-provider";

/**
 * Single composition root for all client-side providers, mounted in the root
 * layout. Order matters: theme → query → session → tooltip → command menu.
 *
 * Two independent preferences: next-themes owns the light/dark/system mode
 * (`class` on `<html>`), while `DesignThemeSync` owns `data-theme`.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={["light", "dark"]}
      disableTransitionOnChange
    >
      <DesignThemeSync />
      <QueryProvider>
        <SessionProvider>
          <TooltipProvider delayDuration={250} skipDelayDuration={120}>
            <CommandMenuProvider>
              {children}
              <CommandMenu />
              <Toaster />
            </CommandMenuProvider>
          </TooltipProvider>
        </SessionProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
