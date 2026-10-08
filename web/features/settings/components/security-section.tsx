"use client";

import { KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Section } from "@/components/common/section";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isWorkspaceAdmin, workspaceRoleLabel } from "../lib/roles";

const WORKSPACE_POLICY = [
  { role: "Owner", detail: "Full control, including workspace ownership." },
  { role: "Admin", detail: "Workspace config, members, teams, integrations, SMTP." },
  { role: "Member", detail: "View and contribute to projects they belong to." },
];

const PROJECT_POLICY = [
  { role: "Project Admin", detail: "Project configuration, workflow, members, sprints." },
  { role: "Project Manager", detail: "Board, backlog, sprints, reports, issues." },
  { role: "Product Owner", detail: "Backlog, epics, priorities, sprint planning." },
  { role: "Member", detail: "View project, create/edit issues, comment." },
];

/** Workspace settings → Security (spec §32, §40, §48). */
export function SecuritySection() {
  const { workspace } = useWorkspace();

  return (
    <div className="flex flex-col gap-5">
      <Section title="Authentication" description="How people sign in.">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="success">
            <ShieldCheck /> Email &amp; password
          </Badge>
          <span className="text-xs text-muted-foreground">
            Passwords are hashed with Argon2id. Sessions use HttpOnly cookies and
            are invalidated on sign out.
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/forgot-password">
              <KeyRound />
              Reset your password
            </Link>
          </Button>
          <span className="text-2xs text-muted-foreground">
            SSO, SAML and two-factor authentication are on the roadmap.
          </span>
        </div>
      </Section>

      <Section title="Your access" description="The role you hold in this workspace.">
        <div className="flex items-center gap-2">
          <Badge variant={isWorkspaceAdmin(workspace.role) ? "success" : "muted"}>
            {workspaceRoleLabel(workspace.role)}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {isWorkspaceAdmin(workspace.role)
              ? "You can manage workspace configuration and every project."
              : "You can contribute to projects you belong to."}
          </span>
        </div>
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Workspace roles" description="Permissions enforced by the API.">
          <ul className="divide-y divide-border">
            {WORKSPACE_POLICY.map((row) => (
              <li key={row.role} className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0">
                <span className="text-sm font-medium text-foreground">{row.role}</span>
                <span className="text-xs text-muted-foreground">{row.detail}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Project roles" description="Permissions enforced by the API.">
          <ul className="divide-y divide-border">
            {PROJECT_POLICY.map((row) => (
              <li key={row.role} className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0">
                <span className="text-sm font-medium text-foreground">{row.role}</span>
                <span className="text-xs text-muted-foreground">{row.detail}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
