import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';
import { leadName, takeLead, type Lead } from './lead.ts';

let dataDir: string;
let leads: Lead[];

async function take(dir = dataDir): Promise<Lead | undefined> {
  const lead = await takeLead(dir);
  if (lead) leads.push(lead);
  return lead;
}

beforeEach(async () => {
  leads = [];
  dataDir = await mkdtemp(join(tmpdir(), 'monster-oven-lead-'));
});

afterEach(async () => {
  await killChildren();
  await Promise.all(leads.map((lead) => lead.release()));
  await rm(dataDir, { recursive: true, force: true });
});

const leading = (line: string) => line === 'leads';
const waiting = (line: string) => line === 'waits';

describe('the lead of a data folder', () => {
  it('is one, until it is released', async () => {
    const first = await take();
    expect(first).toBeDefined();
    expect(await take()).toBeUndefined();
    await first?.release();
    expect(await take()).toBeDefined();
  });

  it('is another for another folder', async () => {
    const other = join(dataDir, 'other');
    await mkdir(other);
    expect(await take()).toBeDefined();
    expect(await take(other)).toBeDefined();
  });

  it('is the same by another path', async () => {
    await mkdir(join(dataDir, 'x'));
    expect(await take()).toBeDefined();
    // Not join(), which would make the two paths one.
    expect(await take(`${dataDir}/x/..`)).toBeUndefined();
  });

  it('says nothing to who connects, and closes', async () => {
    await take();
    const socket = connect(leadName(dataDir));
    let said = '';
    socket.on('data', (part) => (said += part.toString()));
    await new Promise((resolve) => socket.on('error', resolve).on('close', resolve));
    expect(said).toBe('');
    expect(await take()).toBeUndefined();
  });

  it('gives an error for a folder that is not there', async () => {
    await expect(takeLead(join(dataDir, 'not-there'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('gives an error on a system that has no such socket', async () => {
    await expect(takeLead(dataDir, 'darwin')).rejects.toMatchObject({ code: 'ENOTSUP' });
  });
});

describe('the lead of a process that is killed', () => {
  it('passes to the one that waits, ten times, with nothing left behind', async () => {
    let first = startChild('lead-process.ts', dataDir);
    await first.said(leading);
    for (let time = 0; time < 10; time++) {
      const second = startChild('lead-process.ts', dataDir);
      await second.said(waiting);
      expect([first.runs(), second.runs()]).toEqual([true, true]);
      expect(second.lines).toEqual(['waits']);

      const killed = performance.now();
      await first.kill();
      await second.said(leading);
      expect(performance.now() - killed).toBeLessThan(1000);
      first = second;
    }
    expect(await readdir(dataDir)).toEqual([]);
  }, 30_000);
});
