import { open, readFile, rename, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import type { Shape } from './shapes.ts';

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
const nextOf = (path: string): string => `${path}.new`;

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

/** One that cannot be read is left as it is, and `path` says where. */
export type ReadWhole<T> =
  | { readonly readable: true; readonly content: T }
  | { readonly readable: false; readonly path: string };

export interface WholeFile<T> {
  read(): Promise<ReadWhole<T>>;
  /** One after the other, each as `writeWhole` does. */
  write(content: T): Promise<void>;
}

/** A file of the program's own, that is `empty` until it is there. */
export async function openWhole<T>(
  path: string,
  isOurs: Shape<T>,
  empty: T,
): Promise<WholeFile<T>> {
  // Left by a crash: it was never confirmed, and could hold what was taken off.
  await rm(nextOf(path), { force: true });

  let last: Promise<unknown> = Promise.resolve();
  return {
    async read() {
      try {
        const content: unknown = JSON.parse(await readFile(path, 'utf8'));
        if (isOurs(content)) return { readable: true, content };
      } catch (error) {
        if (codeOf(error) === 'ENOENT') return { readable: true, content: empty };
      }
      return { readable: false, path };
    },
    write(content) {
      const written = last.then(() => writeWhole(path, content));
      last = written.catch(() => undefined);
      return written;
    },
  };
}
