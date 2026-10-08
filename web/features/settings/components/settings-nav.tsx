"use client";

import {
  Bell,
  Building2,
  FolderKanban,
  Mail,
  Palette,
  Plug,
  ShieldCheck,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export interface SettingsSection {
  id: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "general", label: "General", icon: Building2 },
  { id: "members", label: "Members", icon: Users },
  { id: "teams", label: "Teams", icon: UsersRound },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "integrations", label: "Integrations", icon: Plug },
  { id: "smtp", label: "SMTP", icon: Mail, adminOnly: true },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "appearance", label: "Appearance", icon: Palette },
];

export function SettingsNav({
  slug,
  active,
}: {
  slug: string;
  active: string;
}) {
  return (
    <nav aria-label="Workspace settings" className="flex flex-col gap-0.5">
      {SETTINGS_SECTIONS.map((section) => {
        const Icon = section.icon;
        const isActive = active === section.id;
        return (
          <Link
            key={section.id}
            href={`/w/${slug}/settings?section=${section.id}`}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors",
              isActive
                ? "bg-accent font-medium text-accent-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{section.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
