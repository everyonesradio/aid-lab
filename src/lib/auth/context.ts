import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

/**
 * The signed-in researcher for the current request, so events with
 * actor 'researcher' record who acted without threading it through every call.
 */
const store = new AsyncLocalStorage<{ email: string | null }>();

export function runAsResearcher<T>(email: string | null, fn: () => T): T {
  return store.run({ email }, fn);
}

export function currentResearcher(): string | null {
  return store.getStore()?.email ?? null;
}
