import { open, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { newFolder } from '../open-app.ts';
import { prepareClaude, prepareStandIn } from './make.ts';

/** What is changed while the app runs, and so while a stand-in can be reading it. */
const KINDS = {
  'scenario.json': async (folder: string) => {
    const { says } = await prepareStandIn(folder, await newFolder(), {});
    return () => says({ 'made-up': { body: {} } });
  },
  'says.json': async (folder: string) => {
    const { says } = await prepareClaude(folder, await newFolder(), []);
    return () => says({ red: { 'made-up': [] } });
  },
};

describe.each(Object.entries(KINDS))('%s', (name, prepare) => {
  it('is replaced once its reader has ended, and is whole for who reads it meanwhile', async () => {
    const folder = await newFolder();
    const change = await prepare(folder);
    const before = await readFile(join(folder, name), 'utf8');
    const reader = await open(join(folder, name));
    const changed = change();
    await wait(300);
    expect(await reader.readFile('utf8')).toBe(before);
    await reader.close();
    await changed;
    expect(await readFile(join(folder, name), 'utf8')).toContain('made-up');
  });

  // Elsewhere a file that is open can be replaced.
  it.runIf(process.platform === 'win32')('says why when its reader never ends', async () => {
    const folder = await newFolder();
    const change = await prepare(folder);
    const reader = await open(join(folder, name));
    await expect(change()).rejects.toThrow('EPERM');
    await reader.close();
  });
});
