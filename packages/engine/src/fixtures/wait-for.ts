import { vi } from 'vitest';

// The one second of Vitest is less than what the disk takes on a computer that is busy.
vi.setConfig({ testTimeout: 30_000 });

/** For what follows a real write, a process or a connection. */
export const waitFor = <T>(look: () => T | Promise<T>): Promise<T> =>
  vi.waitFor(look, { timeout: 15_000 });
