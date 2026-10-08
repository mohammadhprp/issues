"use client";

import { LayoutDashboard, SlidersHorizontal } from "lucide-react";
import * as React from "react";

import { PageHeader } from "@/components/common/page-header";
import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useClientValue } from "@/lib/hooks/use-mounted";
import { cn } from "@/lib/utils";

import { useHomeSections } from "../hooks";
import { HomeCustomizeMenu } from "./home-customize";
import {
  ActiveSprintPanel,
  DueSoonPanel,
  HomeStats,
  MyOpenIssuesPanel,
  NotificationsSummaryPanel,
  RecentActivityPanel,
  RecentProjectsPanel,
} from "./panels";

function timeGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Workspace Home (spec §7.2) — compact, dense and always stateful. */
export function HomeDashboard() {
  const { workspace } = useWorkspace();
  const { user } = useSession();
  const greeting = useClientValue(
    () => timeGreeting(new Date().getHours()),
    "Welcome back",
  );
  const firstName = user?.name.split(" ")[0] ?? "there";

  const home = useHomeSections();
  const { isVisible } = home;
  const [customizeOpen, setCustomizeOpen] = React.useState(false);

  const statsVisible = isVisible("stats");
  const leftVisible =
    isVisible("my-open-issues") ||
    isVisible("due-soon") ||
    isVisible("recent-activity");
  const rightVisible =
    isVisible("active-sprint") ||
    isVisible("recent-projects") ||
    isVisible("notifications");
  const isEmpty = !statsVisible && !leftVisible && !rightVisible;

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 p-4 md:p-6">
      <PageHeader
        title={`${greeting}, ${firstName}`}
        description={`Here's what's moving in ${workspace.name}.`}
        actions={
          <HomeCustomizeMenu
            home={home}
            open={customizeOpen}
            onOpenChange={setCustomizeOpen}
          />
        }
      />

      {isEmpty ? (
        <EmptyState
          icon={LayoutDashboard}
          title="Your home is empty"
          description="Customize to add sections."
          action={
            <Button size="sm" onClick={() => setCustomizeOpen(true)}>
              <SlidersHorizontal />
              Customize
            </Button>
          }
        />
      ) : (
        <>
          {statsVisible ? <HomeStats /> : null}

          {leftVisible || rightVisible ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {leftVisible ? (
                <div
                  className={cn(
                    "flex flex-col gap-5",
                    rightVisible ? "lg:col-span-2" : "lg:col-span-3",
                  )}
                >
                  {isVisible("my-open-issues") ? <MyOpenIssuesPanel /> : null}
                  {isVisible("due-soon") ? <DueSoonPanel /> : null}
                  {isVisible("recent-activity") ? <RecentActivityPanel /> : null}
                </div>
              ) : null}
              {rightVisible ? (
                <div
                  className={cn(
                    "flex flex-col gap-5",
                    !leftVisible && "lg:col-span-3",
                  )}
                >
                  {isVisible("active-sprint") ? <ActiveSprintPanel /> : null}
                  {isVisible("recent-projects") ? <RecentProjectsPanel /> : null}
                  {isVisible("notifications") ? (
                    <NotificationsSummaryPanel />
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
