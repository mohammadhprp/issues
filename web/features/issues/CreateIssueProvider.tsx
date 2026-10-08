"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { useWorkspace } from "@/components/providers/workspace-provider";
import { toast } from "@/components/ui/toast";
import type { CreateIssueInput } from "@/lib/api/issues";

import { CreateIssueDialog } from "./CreateIssueDialog";

export interface OpenCreateOptions {
  /** Lock creation to a project (otherwise the current URL project is used). */
  projectId?: string;
  defaults?: Partial<CreateIssueInput>;
}

interface CreateIssueContextValue {
  openCreate: (options?: OpenCreateOptions) => void;
  closeCreate: () => void;
}

const CreateIssueContext = React.createContext<CreateIssueContextValue | null>(null);

const OPEN_AFTER_KEY = "issues:create-open-after";

/**
 * Global issue-create entry point. Mounted once in the workspace shell so the
 * command menu and `C`/`N` shortcuts can open the dialog from anywhere.
 */
export function CreateIssueProvider({ children }: { children: React.ReactNode }) {
  const { workspace, projects, members } = useWorkspace();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [open, setOpen] = React.useState(false);
  const [lockedProjectId, setLockedProjectId] = React.useState<string | null>(null);
  const [defaults, setDefaults] = React.useState<Partial<CreateIssueInput>>({});
  const [openAfter, setOpenAfter] = React.useState(true);

  const currentProjectId = React.useMemo(() => {
    const segments = pathname.split("/").filter(Boolean);
    // /w/[slug]/projects/[key]/...
    if (segments[2] === "projects" && segments[3]) {
      const key = decodeURIComponent(segments[3]).toLowerCase();
      return projects.find((project) => project.key.toLowerCase() === key)?.id ?? null;
    }
    return null;
  }, [pathname, projects]);

  const updateOpenAfter = React.useCallback((value: boolean) => {
    setOpenAfter(value);
    window.localStorage.setItem(OPEN_AFTER_KEY, String(value));
  }, []);

  const openCreate = React.useCallback(
    (options?: OpenCreateOptions) => {
      const stored = window.localStorage.getItem(OPEN_AFTER_KEY);
      setOpenAfter(stored === null ? true : stored === "true");
      setLockedProjectId(options?.projectId ?? currentProjectId ?? null);
      setDefaults(options?.defaults ?? {});
      setOpen(true);
    },
    [currentProjectId],
  );

  const closeCreate = React.useCallback(() => setOpen(false), []);

  const handleCreated = React.useCallback(
    (issueKey: string, projectId: string) => {
      toast.success(`Created ${issueKey}`);
      const project = projects.find((item) => item.id === projectId);
      if (!openAfter || !project) return;
      const search = searchParams.toString();
      const suffix = search ? `?${search}` : "";
      router.push(`/w/${workspace.slug}/projects/${project.key}/issues/${issueKey}${suffix}`, {
        scroll: false,
      });
    },
    [openAfter, projects, router, searchParams, workspace.slug],
  );

  const value = React.useMemo<CreateIssueContextValue>(
    () => ({ openCreate, closeCreate }),
    [openCreate, closeCreate],
  );

  return (
    <CreateIssueContext.Provider value={value}>
      {children}
      {open ? (
        <CreateIssueDialog
          open={open}
          onOpenChange={(next) => setOpen(next)}
          projects={projects}
          members={members}
          lockedProjectId={lockedProjectId}
          defaults={defaults}
          openAfter={openAfter}
          onOpenAfterChange={updateOpenAfter}
          onCreated={handleCreated}
        />
      ) : null}
    </CreateIssueContext.Provider>
  );
}

export function useCreateIssueContext(): CreateIssueContextValue {
  const context = React.useContext(CreateIssueContext);
  if (!context) {
    throw new Error("useCreateIssueContext must be used within <CreateIssueProvider>");
  }
  return context;
}
