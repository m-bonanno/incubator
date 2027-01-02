import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { createServer } from 'node:net';

/** Held by the one engine that may use a data folder's journal. */
export interface Lead {
  readonly release: () => Promise<void>;
}

/** Of one data folder, by any of its paths, and without saying where it is. */
export const markOf = (dataDir: string): string =>
  createHash('sha256').update(realpathSync.native(dataDir)).digest('hex');

/** A named pipe on Windows and an abstract socket on Linux: neither leaves a file behind. */
export function leadName(dataDir: string, platform: NodeJS.Platform = process.platform): string {
  const name = `monster-oven-${markOf(dataDir).slice(0, 32)}`;
  if (platform === 'win32') return `\\\\.\\pipe\\${name}`;
  if (platform === 'linux') return `\0${name}`;
  throw Object.assign(new Error(`no lead on ${platform}`), { code: 'ENOTSUP' });
}

/**
 * Undefined while another process has it. The system takes it back when the process ends, however
 * it ends: a file with a process id would stay, and the id would be used again by another program.
 */
export async function takeLead(
  dataDir: string,
  platform: NodeJS.Platform = process.platform,
): Promise<Lead | undefined> {
  const server = createServer((socket) => {
    socket.destroy();
  });
  server.listen(leadName(dataDir, platform));
  try {
    await once(server, 'listening');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') return undefined;
    throw error;
  }
  // A connection that fails takes nothing from the lead.
  server.on('error', () => undefined);
  return {
    release: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}
