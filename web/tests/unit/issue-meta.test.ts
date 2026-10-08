import { describe, expect, it } from "vitest";

import { getIssueTypeMeta, getPriorityMeta, getStatusMeta } from "@/lib/issue-meta";

describe("domain metadata", () => {
  it("maps known status categories", () => {
    expect(getStatusMeta("in_progress").label).toBe("In Progress");
    expect(getStatusMeta("done").color).toBe("var(--status-done)");
  });

  it("falls back for unknown values", () => {
    expect(getStatusMeta("nonsense").category).toBe("backlog");
    expect(getPriorityMeta("nonsense").priority).toBe("medium");
    expect(getIssueTypeMeta("nonsense").type).toBe("task");
  });

  it("exposes semantic color variables", () => {
    expect(getPriorityMeta("urgent").color).toBe("var(--priority-urgent)");
    expect(getIssueTypeMeta("bug").color).toBe("var(--priority-urgent)");
  });
});
