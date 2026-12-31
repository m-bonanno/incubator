import type { State } from '@monster-oven/core';

/** Undefined when it cannot be read. The window adds the secret: the page never holds it. */
export async function readState(): Promise<State | undefined> {
  try {
    const response = await fetch('/api/state');
    return response.ok ? ((await response.json()) as State) : undefined;
  } catch {
    return undefined;
  }
}
