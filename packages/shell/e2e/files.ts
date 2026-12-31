import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** The files of the app's data that hold the text, as Chromium may write it too. */
export async function filesWith(folder: string, text: string): Promise<string[]> {
  const files = await readdir(folder, { recursive: true, withFileTypes: true });
  const found = await Promise.all(
    files
      .filter((one) => one.isFile())
      .map(async (one) => {
        const bytes = await readFile(join(one.parentPath, one.name));
        const has = bytes.includes(text) || bytes.includes(Buffer.from(text, 'utf16le'));
        return has ? [one.name] : [];
      }),
  );
  return found.flat();
}
