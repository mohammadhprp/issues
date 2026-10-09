"use client";

import {
  ArrowLeft,
  Building2,
  LayoutDashboard,
  SearchX,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { FullPageLoader } from "@/components/shell/app-shell-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

import { canAccessAdmin } from "../lib/gating";

interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

const ADMIN_NAV: AdminNavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Settings", href: "/admin/settings", icon: SlidersHorizontal },
  { label: "Workspaces", href: "/admin/workspaces", icon: Building2 },
  { label: "Users", href: "/admin/users", icon: Users },
];

function isActive(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Access gate and chrome for `/admin`. Signed-out visitors go to login; signed-in
 * non-admins get a not-found state so the panel is not revealed to them. The
 * backend enforces the same rule on every `/admin/*` endpoint.
 */
export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, user, pathname, router]);

  if (isLoading || !user) {
    return <FullPageLoader label="Loading admin…" />;
  }

  if (!canAccessAdmin(user)) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={SearchX}
            size="lg"
            title="Page not found"
            description="The page you're looking for doesn't exist or may have moved."
            action={
              <Button variant="outline" asChild>
                <Link href="/">Back to home</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-12 w-full max-w-[1100px] items-center gap-3 px-4 md:px-6">
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldCheck className="size-4 text-primary" />
            Admin console
          </span>
          <nav aria-label="Admin sections" className="ml-2 flex min-w-0 items-center gap-1 overflow-x-auto no-scrollbar">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors",
                    active
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto shrink-0">
            <Button variant="outline" size="sm" asChild>
              <Link href="/">
                <ArrowLeft />
                Back to app
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
