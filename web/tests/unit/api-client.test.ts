import { describe, expect, it } from "vitest";

import { ApiError, buildQueryString } from "@/lib/api/client";

describe("buildQueryString", () => {
  it("serializes primitives and skips empty values", () => {
    expect(
      buildQueryString({ q: "login", limit: 20, unread: true, cursor: undefined, x: null }),
    ).toBe("?q=login&limit=20&unread=true");
  });

  it("joins array values", () => {
    expect(buildQueryString({ labels: ["a", "b"] })).toBe("?labels=a%2Cb");
  });

  it("returns an empty string when nothing is set", () => {
    expect(buildQueryString()).toBe("");
    expect(buildQueryString({})).toBe("");
  });
});

describe("ApiError", () => {
  it("classifies status and connectivity", () => {
    const unauthorized = new ApiError("nope", { code: "unauthorized", status: 401 });
    expect(unauthorized.isUnauthorized).toBe(true);
    const offline = new ApiError("down", { code: "network_error", status: 0 });
    expect(offline.isNetworkError).toBe(true);
    expect(offline.isNotFound).toBe(false);
  });
});
