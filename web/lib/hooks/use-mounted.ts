"use client";

import * as React from "react";

const emptySubscribe = () => () => {};

/** True only after the component has mounted on the client (SSR-safe). */
export function useMounted(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Read a client-only value without triggering hydration mismatches. `server`
 * is used for the server render; `client` is read on the browser.
 */
export function useClientValue<T>(client: () => T, server: T): T {
  return React.useSyncExternalStore(
    emptySubscribe,
    client,
    () => server,
  );
}
