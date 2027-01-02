import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Call } from './calls.ts';
import { killChildren, startChild } from './fixtures/child.ts';
import { pullReply } from './fixtures/made-up-github.ts';

const COMMIT = 'a'.repeat(40);

let dataDir: string;
let server: Server;
let url: string;
/** How many times it was asked for, and for which commits. */
let requests: string[];
let merged: boolean;
let doesIt: 'at once' | 'late' | 'when told';

/** GitHub, outside the process that is killed. */
function answerOf({ name, input = '{}' }: Call): { status: number; body: unknown } {
  const result = { status: merged ? 'merged' : 'pending', details: { uuid: 'u-1' } };
  switch (name) {
    case 'pull': {
      const state = merged ? 'MERGED' : 'OPEN';
      const all = pullReply({ id: 7 }, 12, { title: 'made up', commit: COMMIT, state });
      return { status: 200, body: all['pull R_7 12']?.body };
    }
    case 'merge pull':
      requests.push((JSON.parse(input) as { sha: string }).sha);
      if (doesIt === 'at once') merged = true;
      if (doesIt === 'late') setTimeout(() => (merged = true), 150);
      return { status: 202, body: { ...result, status: 'pending' } };
    case 'merge result':
      return { status: 200, body: result };
    default:
      return { status: 200, body: { merged, head: { sha: COMMIT }, merge_commit_sha: COMMIT } };
  }
}

beforeEach(async () => {
  [requests, merged, doesIt] = [[], false, 'at once'];
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-merging-'));
  server = createServer((request, response) => {
    let sent = '';
    request.on('data', (part: Buffer) => (sent += part.toString()));
    request.on('end', () => {
      const { status, body } = answerOf(JSON.parse(sent) as Call);
      response.writeHead(status).end(JSON.stringify(body));
    });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterEach(async () => {
  await killChildren();
  server.closeAllConnections();
  server.close();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10 });
});

const start = (step: number | 'none', commit = '') =>
  startChild('./merging-process.ts', dataDir, url, String(step), commit);
const isOver = (line: string) => line === 'merged' || line.startsWith('not merged');

async function killAt(step: number): Promise<void> {
  const first = start(step, COMMIT);
  await first.said((line) => line === 'stopped');
  await first.kill();
}

describe('a merge whose program is killed', () => {
  // The pull request, the merge, its result and the look after it, each before and after.
  const STEPS = 8;

  it.each(Array.from({ length: STEPS }, (_, at) => at + 1))(
    'at step %i is asked for once, and no more',
    async (step) => {
      await killAt(step);
      const wasAsked = requests.length;
      const second = start('none');
      expect(await second.said(isOver)).toBe(merged ? 'merged' : 'not merged: cut');
      // Longer than the quiet after which an act that did not happen could be done again.
      await wait(500);
      expect(requests).toHaveLength(wasAsked);
      expect(requests.length).toBe(step > 3 ? 1 : 0);
      expect(merged).toBe(step > 3);
    },
  );

  it('has no more steps than those', async () => {
    const all = start(STEPS + 1, COMMIT);
    await all.said((line) => line === 'merged');
    expect(all.lines).not.toContain('stopped');
    expect(requests).toEqual([COMMIT]);
  });

  it('is known as done when GitHub does it only later', async () => {
    doesIt = 'late';
    await killAt(4);
    const second = start('none');
    expect(await second.said(isOver)).toBe('merged');
    expect(requests).toEqual([COMMIT]);
  });

  it('can be asked for again by the person', async () => {
    await killAt(1);
    const second = start('none');
    await second.said((line) => line === 'not merged: cut');
    await second.kill();
    const third = start('none', COMMIT);
    await third.said((line) => line === 'merged');
    expect(requests).toEqual([COMMIT]);
  });
});
