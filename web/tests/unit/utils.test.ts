import { describe, expect, it } from "vitest";

import { avatarColor, initials, safeNextPath } from "@/lib/utils";

describe("initials", () => {
  it("uses the first and last word", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("Grace Brewster Hopper")).toBe("GH");
  });

  it("handles single names and empty input", () => {
    expect(initials("Plato")).toBe("PL");
    expect(initials("")).toBe("?");
    expect(initials(null)).toBe("?");
  });
});

describe("avatarColor", () => {
  it("is deterministic for a given seed", () => {
    expect(avatarColor("user-123")).toBe(avatarColor("user-123"));
  });
});

describe("safeNextPath", () => {
  it("allows same-origin paths", () => {
    expect(safeNextPath("/w/acme", "/login")).toBe("/w/acme");
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(safeNextPath("//evil.com", "/login")).toBe("/login");
    expect(safeNextPath("https://evil.com", "/login")).toBe("/login");
    expect(safeNextPath(null, "/login")).toBe("/login");
  });
});
