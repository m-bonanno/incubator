import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The new idea as the next start finds it. Not the file beside it, where the words are before they
 * are saved: what is killed then loses them, and on Windows who reads it holds the saving up.
 */
export const savedNewIdea = (userData: string): Promise<string> =>
  readFile(join(userData, 'ideas', 'new-idea.unsent'), 'utf8').catch(() => '');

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
