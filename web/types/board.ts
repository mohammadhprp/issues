import type { ID } from "./common";
import type { IssueSummary } from "./issue";
import type { ProjectStatus } from "./project";

export interface Board {
  statuses: ProjectStatus[];
  issues: Record<ID, IssueSummary[]>;
}
