"use client";

import * as React from "react";

import { useMemberIndex } from "@/lib/hooks/use-workspace";
import type { Member, Project, Workspace } from "@/types";

interface WorkspaceContextValue {
  workspace: Workspace;
  members: Member[];
  memberIndex: Map<string, Member>;
  projects: Project[];
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  workspace,
  members,
  projects,
  children,
}: {
  workspace: Workspace;
  members: Member[];
  projects: Project[];
  children: React.ReactNode;
}) {
  const memberIndex = useMemberIndex(members);
  const value = React.useMemo<WorkspaceContextValue>(
    () => ({ workspace, members, memberIndex, projects }),
    [workspace, members, memberIndex, projects],
  );
  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const context = React.useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within <WorkspaceProvider>");
  }
  return context;
}
