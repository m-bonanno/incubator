import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readPage } from './page-files.ts';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'monster-oven-page-'));
});

afterEach(() => rm(dir, { recursive: true, force: true }));

describe('the files of the built page', () => {
  it('gives each file its address and its type', async () => {
    await mkdir(join(dir, 'assets'));
    const files = ['index.html', 'a.js', 'a.css', 'a.svg', 'a.woff2', 'a.other', 'assets/deep.js'];
    for (const file of files) await writeFile(join(dir, file), `made-up ${file}`);

    const page = await readPage(dir);

    expect(Object.fromEntries([...page].map(([address, { type }]) => [address, type]))).toEqual({
      '/': 'text/html; charset=utf-8',
      '/index.html': 'text/html; charset=utf-8',
      '/a.js': 'text/javascript; charset=utf-8',
      '/a.css': 'text/css; charset=utf-8',
      '/a.svg': 'image/svg+xml',
      '/a.woff2': 'font/woff2',
      '/a.other': 'application/octet-stream',
      '/assets/deep.js': 'text/javascript; charset=utf-8',
    });
    expect(page.get('/')?.body.toString()).toBe('made-up index.html');
    expect(page.get('/assets/deep.js')?.body.toString()).toBe('made-up assets/deep.js');
  });

  it('refuses a folder with no index.html', async () => {
    await writeFile(join(dir, 'a.js'), '');
    await expect(readPage(dir)).rejects.toThrow('index.html');
  });
});
