"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { useSession } from "@/components/providers/session-provider";
import { FullPageLoader } from "@/components/shell/app-shell-skeleton";

/** Entry point: route to the first workspace, onboarding, or login. */
export default function RootPage() {
  const { user, workspaces, isLoading } = useSession();
  const router = useRouter();

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    const first = workspaces[0];
    router.replace(first ? `/w/${first.slug}` : "/w");
  }, [user, workspaces, isLoading, router]);

  return <FullPageLoader label="Loading your workspace…" />;
}
