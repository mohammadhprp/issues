"use client";

import { LayoutDashboard, Rocket, Target, Users } from "lucide-react";
import { useParams } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/common/page-header";
import { useProject } from "@/components/providers/project-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useReportRange } from "../hooks";
import { ProductReportTab } from "./product-report-tab";
import { ProjectOverviewTab } from "./project-overview-tab";
import { SprintReportTab } from "./sprint-report-tab";
import { TeamReportTab } from "./team-report-tab";

type ReportTab = "overview" | "sprint" | "team" | "product";

const TABS: Array<{
  value: ReportTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "sprint", label: "Sprint", icon: Rocket },
  { value: "team", label: "Team", icon: Users },
  { value: "product", label: "Product", icon: Target },
];

/**
 * Project reports (spec §12, Workflow D): overview, sprint, team and product
 * tabs sharing a URL-driven date range. This is the PM review surface.
 */
function ProjectReportsView() {
  const { project } = useProject();
  const params = useParams<{ workspaceSlug: string }>();
  const workspaceSlug = params.workspaceSlug;
  const { range, setRange } = useReportRange();
  const [tab, setTab] = React.useState<ReportTab>("overview");

  return (
    <div className="mx-auto w-full max-w-[1400px] p-4 md:p-6">
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as ReportTab)}
        className="space-y-5"
      >
        <PageHeader
          title="Reports"
          description={`Delivery analytics for ${project.name} · planning and visibility, not performance scoring`}
        >
          <TabsList className="h-auto flex-wrap justify-start">
            {TABS.map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value}>
                <Icon className="size-3.5" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </PageHeader>

        <TabsContent value="overview" className="mt-0">
          <ProjectOverviewTab
            projectId={project.id}
            projectKey={project.key}
            range={range}
            onRangeChange={setRange}
          />
        </TabsContent>
        <TabsContent value="sprint" className="mt-0">
          <SprintReportTab projectId={project.id} projectKey={project.key} />
        </TabsContent>
        <TabsContent value="team" className="mt-0">
          <TeamReportTab
            projectId={project.id}
            projectKey={project.key}
            range={range}
            onRangeChange={setRange}
          />
        </TabsContent>
        <TabsContent value="product" className="mt-0">
          <ProductReportTab
            projectId={project.id}
            projectKey={project.key}
            workspaceSlug={workspaceSlug}
            range={range}
            onRangeChange={setRange}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export { ProjectReportsView };
