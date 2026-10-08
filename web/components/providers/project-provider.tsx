"use client";

import * as React from "react";

import type { Label, Project, ProjectStatus } from "@/types";

interface ProjectContextValue {
  project: Project;
  statuses: ProjectStatus[];
  labels: Label[];
}

const ProjectContext = React.createContext<ProjectContextValue | null>(null);

export function ProjectProvider({
  project,
  statuses,
  labels,
  children,
}: {
  project: Project;
  statuses: ProjectStatus[];
  labels: Label[];
  children: React.ReactNode;
}) {
  const value = React.useMemo<ProjectContextValue>(
    () => ({ project, statuses, labels }),
    [project, statuses, labels],
  );
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject(): ProjectContextValue {
  const context = React.useContext(ProjectContext);
  if (!context) {
    throw new Error("useProject must be used within <ProjectProvider>");
  }
  return context;
}

/** Optional access for chrome that renders outside a specific project. */
export function useOptionalProject(): ProjectContextValue | null {
  return React.useContext(ProjectContext);
}
