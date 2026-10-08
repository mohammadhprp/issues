"use client";

import { useSearchParams } from "next/navigation";

import { PageHeader } from "@/components/common/page-header";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { cn } from "@/lib/utils";

import { AppearanceSection } from "./appearance-section";
import { GeneralSection } from "./general-section";
import { IntegrationsSection } from "./integrations-section";
import { MembersSection } from "./members-section";
import { NotificationPreferences } from "./notification-preferences";
import { ProjectsSettingsSection } from "./projects-section";
import { SecuritySection } from "./security-section";
import { SETTINGS_SECTIONS, SettingsNav } from "./settings-nav";
import { SmtpSection } from "./smtp-section";
import { TeamsSettingsSection } from "./teams-section";

/** Workspace settings (spec §48): URL-driven, role-gated sections. */
export function WorkspaceSettings() {
  const { workspace } = useWorkspace();
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get("section");
  const active = SETTINGS_SECTIONS.some((section) => section.id === sectionParam)
    ? (sectionParam as string)
    : "general";

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <PageHeader
        title="Workspace settings"
        description={`Configure ${workspace.name}.`}
      />

      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <div className="md:sticky md:top-4 md:self-start">
          <SettingsNav slug={workspace.slug} active={active} />
        </div>

        <div className={cn("flex min-w-0 flex-col gap-5")}>
          {active === "general" ? <GeneralSection /> : null}
          {active === "members" ? <MembersSection /> : null}
          {active === "teams" ? <TeamsSettingsSection /> : null}
          {active === "projects" ? <ProjectsSettingsSection /> : null}
          {active === "notifications" ? <NotificationPreferences /> : null}
          {active === "integrations" ? <IntegrationsSection /> : null}
          {active === "smtp" ? <SmtpSection /> : null}
          {active === "security" ? <SecuritySection /> : null}
          {active === "appearance" ? <AppearanceSection /> : null}
        </div>
      </div>
    </div>
  );
}
