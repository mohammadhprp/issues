import { api } from "./client";
import type { ID, Label, ListResponse, Member, Project, ProjectStatus } from "@/types";

export interface CreateProjectInput {
  name: string;
  key: string;
  description?: string;
  icon?: string;
  lead_id?: string;
  product_owner_id?: string;
}

export type UpdateProjectInput = Partial<
  CreateProjectInput & { project_manager_id?: string; status?: string }
>;

export async function listProjects(workspaceId: ID): Promise<Project[]> {
  const res = await api.get<ListResponse<Project>>(
    `/workspaces/${workspaceId}/projects`,
  );
  return res.data;
}

export function getProject(projectId: ID): Promise<Project> {
  return api.get<Project>(`/projects/${projectId}`);
}

export function createProject(
  workspaceId: ID,
  input: CreateProjectInput,
): Promise<Project> {
  return api.post<Project>(`/workspaces/${workspaceId}/projects`, input);
}

export function updateProject(
  projectId: ID,
  input: UpdateProjectInput,
): Promise<Project> {
  return api.patch<Project>(`/projects/${projectId}`, input);
}

export function deleteProject(projectId: ID): Promise<void> {
  return api.delete<void>(`/projects/${projectId}`);
}

export async function listStatuses(projectId: ID): Promise<ProjectStatus[]> {
  const res = await api.get<ListResponse<ProjectStatus>>(
    `/projects/${projectId}/statuses`,
  );
  return res.data;
}

export interface CreateStatusInput {
  name: string;
  category: ProjectStatus["category"];
  color?: string;
  position?: number;
}

export function createStatus(
  projectId: ID,
  input: CreateStatusInput,
): Promise<ProjectStatus> {
  return api.post<ProjectStatus>(`/projects/${projectId}/statuses`, input);
}

export function updateStatus(
  projectId: ID,
  statusId: ID,
  input: Partial<CreateStatusInput> & { is_default?: boolean; is_terminal?: boolean },
): Promise<ProjectStatus> {
  return api.patch<ProjectStatus>(
    `/projects/${projectId}/statuses/${statusId}`,
    input,
  );
}

/** `PUT /projects/{id}/statuses/order` — atomically rewrite status positions. */
export async function reorderStatuses(
  projectId: ID,
  statusIds: ID[],
): Promise<ProjectStatus[]> {
  const res = await api.put<ListResponse<ProjectStatus>>(
    `/projects/${projectId}/statuses/order`,
    { status_ids: statusIds },
  );
  return res.data;
}

export async function listLabels(projectId: ID): Promise<Label[]> {
  const res = await api.get<ListResponse<Label>>(`/projects/${projectId}/labels`);
  return res.data;
}

export function createLabel(
  projectId: ID,
  input: { name: string; color?: string; description?: string },
): Promise<Label> {
  return api.post<Label>(`/projects/${projectId}/labels`, input);
}

export async function listProjectMembers(projectId: ID): Promise<Member[]> {
  const res = await api.get<ListResponse<Member>>(`/projects/${projectId}/members`);
  return res.data;
}

export function addProjectMember(
  projectId: ID,
  input: { user_id: ID; role: string },
): Promise<Member> {
  return api.post<Member>(`/projects/${projectId}/members`, input);
}
