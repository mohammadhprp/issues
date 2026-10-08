import { describe, expect, it } from "vitest";

import {
  buildBreadcrumbTrail,
  sprintIdFromPath,
} from "@/components/shell/breadcrumb-trail";

const workspace = { name: "Acme", slug: "acme" };
const projects = [{ key: "ENG", name: "Engineering" }];

function trail(pathname: string, sprintName?: string) {
  return buildBreadcrumbTrail({ workspace, pathname, projects, sprintName });
}

describe("buildBreadcrumbTrail", () => {
  it("returns only the workspace on the workspace root", () => {
    expect(trail("/w/acme")).toEqual([{ label: "Acme", href: "/w/acme" }]);
  });

  it("labels workspace-level pages", () => {
    expect(trail("/w/acme/my-work").map((item) => item.label)).toEqual([
      "Acme",
      "My Work",
    ]);
  });

  it("uses the project name and labels project sub-pages", () => {
    const items = trail("/w/acme/projects/ENG/overview");
    expect(items.map((item) => item.label)).toEqual(["Acme", "Engineering", "Overview"]);
    expect(items[1]?.href).toBe("/w/acme/projects/ENG");
    expect(items[2]?.href).toBe("/w/acme/projects/ENG/overview");
  });

  it("falls back to the upper-cased key for unknown projects", () => {
    expect(trail("/w/acme/projects/xyz/board")[1]?.label).toBe("XYZ");
  });

  it("uses the sprint name when it is known", () => {
    const items = trail("/w/acme/projects/ENG/sprints/spr_1", "Sprint 4");
    expect(items.map((item) => item.label)).toEqual([
      "Acme",
      "Engineering",
      "Sprints",
      "Sprint 4",
    ]);
    expect(items[3]?.href).toBe("/w/acme/projects/ENG/sprints/spr_1");
  });

  it("falls back to a generic sprint label while the name loads", () => {
    expect(trail("/w/acme/projects/ENG/sprints/spr_1")[3]?.label).toBe("Sprint");
  });

  it("shows the issue key for issue detail paths", () => {
    expect(trail("/w/acme/projects/ENG/issues/ENG-12")[3]?.label).toBe("ENG-12");
  });
});

describe("sprintIdFromPath", () => {
  it("extracts the id from a sprint detail path", () => {
    expect(sprintIdFromPath("/w/acme/projects/ENG/sprints/spr_1")).toBe("spr_1");
  });

  it("returns undefined for non-sprint paths", () => {
    expect(sprintIdFromPath("/w/acme/projects/ENG/sprints")).toBeUndefined();
    expect(sprintIdFromPath("/w/acme/projects/ENG/board")).toBeUndefined();
    expect(sprintIdFromPath("/w/acme/my-work")).toBeUndefined();
  });
});
