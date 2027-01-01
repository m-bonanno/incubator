import { open, rename, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

export const codeOf = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? '';

/** On Windows an antivirus that reads the file can have the rename refused for a moment. */
async function renameSoon(from: string, to: string): Promise<void> {
  for (let left = 10; ; left -= 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (left === 0 || !['EPERM', 'EACCES', 'EBUSY'].includes(codeOf(error))) throw error;
      await wait(100);
    }
  }
}

/** Where the new content is, until it is whole. */
export const nextOf = (path: string): string => `${path}.new`;

/** The old content or the new one is on the disk, whole, whenever the process ends. */
export async function writeWhole(path: string, content: unknown): Promise<void> {
  const next = nextOf(path);
  try {
    const file = await open(next, 'w', 0o600);
    try {
      await file.writeFile(JSON.stringify(content));
      await file.sync();
    } finally {
      await file.close();
    }
    await renameSoon(next, path);
  } catch (error) {
    await rm(next, { force: true });
    throw error;
  }
}
