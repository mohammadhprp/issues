import { redirect } from "next/navigation";

/** Landing on a project sends you to its overview tab. */
export default async function ProjectIndexPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; projectKey: string }>;
}) {
  const { workspaceSlug, projectKey } = await params;
  redirect(`/w/${workspaceSlug}/projects/${projectKey}/overview`);
}
