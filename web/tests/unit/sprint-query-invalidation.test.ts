import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import {
  invalidateSprintList,
  invalidateSprintScope,
  sprintKeys,
} from "@/features/sprints/lib/keys";

const PROJECT = "proj_1";
const SPRINT = "spr_3";

function seed(
  queryClient: QueryClient,
  keys: ReadonlyArray<readonly unknown[]>,
): void {
  for (const key of keys) queryClient.setQueryData(key, {});
}

function isInvalidated(
  queryClient: QueryClient,
  key: readonly unknown[],
): boolean {
  return queryClient.getQueryState(key)?.isInvalidated ?? false;
}

describe("invalidateSprintScope", () => {
  it("invalidates the sprint detail, issues, burndown and report", () => {
    const queryClient = new QueryClient();
    const keys = [
      sprintKeys.detail(SPRINT),
      sprintKeys.sprintIssues(PROJECT, SPRINT),
      sprintKeys.burndown(SPRINT),
      sprintKeys.report(PROJECT, SPRINT),
    ];
    seed(queryClient, keys);

    invalidateSprintScope(queryClient, SPRINT);

    for (const key of keys) {
      expect(isInvalidated(queryClient, key)).toBe(true);
    }
  });

  it("leaves other sprints, the sprint list and the candidate pool untouched", () => {
    const queryClient = new QueryClient();
    seed(queryClient, [
      sprintKeys.report(PROJECT, SPRINT),
      sprintKeys.report(PROJECT, "spr_4"),
      sprintKeys.list(PROJECT),
      sprintKeys.candidates(PROJECT),
    ]);

    invalidateSprintScope(queryClient, SPRINT);

    expect(isInvalidated(queryClient, sprintKeys.report(PROJECT, SPRINT))).toBe(true);
    expect(isInvalidated(queryClient, sprintKeys.report(PROJECT, "spr_4"))).toBe(false);
    expect(isInvalidated(queryClient, sprintKeys.list(PROJECT))).toBe(false);
    expect(isInvalidated(queryClient, sprintKeys.candidates(PROJECT))).toBe(false);
  });

  it("ignores missing sprint ids", () => {
    const queryClient = new QueryClient();
    seed(queryClient, [sprintKeys.report(PROJECT, SPRINT)]);

    invalidateSprintScope(queryClient, null);
    invalidateSprintScope(queryClient, undefined);

    expect(isInvalidated(queryClient, sprintKeys.report(PROJECT, SPRINT))).toBe(false);
  });
});

describe("invalidateSprintList", () => {
  it("invalidates only the given project's sprint list", () => {
    const queryClient = new QueryClient();
    seed(queryClient, [sprintKeys.list(PROJECT), sprintKeys.list("proj_2")]);

    invalidateSprintList(queryClient, PROJECT);

    expect(isInvalidated(queryClient, sprintKeys.list(PROJECT))).toBe(true);
    expect(isInvalidated(queryClient, sprintKeys.list("proj_2"))).toBe(false);
  });
});

describe("sprintKeys.all", () => {
  it("covers every sprint-scoped cache, including candidates", () => {
    const queryClient = new QueryClient();
    const keys = [
      sprintKeys.detail(SPRINT),
      sprintKeys.sprintIssues(PROJECT, SPRINT),
      sprintKeys.burndown(SPRINT),
      sprintKeys.report(PROJECT, SPRINT),
      sprintKeys.candidates(PROJECT),
    ];
    seed(queryClient, [...keys, sprintKeys.list(PROJECT)]);

    void queryClient.invalidateQueries({ queryKey: sprintKeys.all });

    for (const key of keys) {
      expect(isInvalidated(queryClient, key)).toBe(true);
    }
    expect(isInvalidated(queryClient, sprintKeys.list(PROJECT))).toBe(false);
  });
});
