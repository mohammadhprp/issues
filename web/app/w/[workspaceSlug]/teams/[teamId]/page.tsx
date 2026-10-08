"use client";

import { useParams } from "next/navigation";

import { TeamDetail } from "@/features/teams";

export default function TeamPage() {
  const params = useParams<{ teamId: string }>();
  return <TeamDetail teamId={params.teamId} />;
}
