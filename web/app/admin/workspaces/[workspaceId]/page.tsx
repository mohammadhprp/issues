"use client";

import { useParams } from "next/navigation";

import { AdminWorkspaceDetailPanel } from "@/features/admin/components/admin-workspace-detail";

export default function AdminWorkspacePage() {
  const params = useParams<{ workspaceId: string }>();
  return <AdminWorkspaceDetailPanel workspaceId={params.workspaceId} />;
}
