/**
 * Shared API types. These mirror the Go DTOs in `backend/internal/model` and
 * the shapes documented in `docs/api/api-contract.md`.
 *
 * Split by domain; this barrel preserves the `@/types` import path.
 */

export * from "./activity";
export * from "./board";
export * from "./common";
export * from "./issue";
export * from "./notification";
export * from "./project";
export * from "./report";
export * from "./sprint";
export * from "./team";
export * from "./user";
export * from "./wiki";
