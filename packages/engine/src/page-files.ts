import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';

export interface PageFile {
  readonly body: Buffer;
  readonly type: string;
}

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** Read once, at the start: an address is looked up here, so none ever reaches the disk. */
export async function readPage(dir: string): Promise<ReadonlyMap<string, PageFile>> {
  const page = new Map<string, PageFile>();
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    page.set(`/${relative(dir, path).split(sep).join('/')}`, {
      body: await readFile(path),
      type: TYPES[extname(path)] ?? 'application/octet-stream',
    });
  }
  const index = page.get('/index.html');
  if (!index) throw new Error('The built page has no index.html');
  return page.set('/', index);
}
