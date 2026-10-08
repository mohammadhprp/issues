import { describe, expect, it } from "vitest";

import { dueSortValue, priorityRank, updatedSortValue } from "@/features/work/lib";
import type { Priority } from "@/types";

describe("priorityRank", () => {
  it("orders priorities from most to least urgent", () => {
    const order: Priority[] = ["urgent", "high", "medium", "low"];
    const ranks = order.map((priority) => priorityRank(priority));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(priorityRank("urgent")).toBe(0);
  });

  it("sorts unknown priorities last", () => {
    expect(priorityRank("nonsense" as Priority)).toBeGreaterThan(priorityRank("low"));
  });
});

describe("dueSortValue", () => {
  it("returns undefined when there is no due date", () => {
    expect(dueSortValue({ due_date: null })).toBeUndefined();
  });

  it("orders earlier due dates first", () => {
    const earlier = dueSortValue({ due_date: "2026-10-01" });
    const later = dueSortValue({ due_date: "2026-10-09" });
    expect(earlier).toBeDefined();
    expect(later).toBeDefined();
    expect((earlier as number) < (later as number)).toBe(true);
  });
});

describe("updatedSortValue", () => {
  it("is monotonic across timestamps", () => {
    const older = updatedSortValue({ updated_at: "2026-10-01T10:00:00Z" });
    const newer = updatedSortValue({ updated_at: "2026-10-02T10:00:00Z" });
    expect(newer).toBeGreaterThan(older);
  });

  it("falls back to 0 for unparseable timestamps", () => {
    expect(updatedSortValue({ updated_at: "not-a-date" })).toBe(0);
  });
});
