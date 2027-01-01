import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Call } from './calls.ts';
import { killChildren, startChild } from './fixtures/child.ts';
import { filesOf, toldOf } from './fixtures/made-up-objects.cjs';
import { answerOf, remoteWith, type Remote } from './fixtures/made-up-remote.cjs';

const BASE = 'a'.repeat(40);
const BRANCH = 'fix/12-made-up-3f9a1c2b';
const BEFORE = { 'a.ts': 'one\n', 'b.ts': 'two\n' };
const AFTER = { 'a.ts': '1\n', 'c.ts': 'three\n' };
let dataDir: string;
let server: Server;
let url: string;
let remote: Remote;

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-sent-'));
  const issue = { title: 'Made-up issue', body: 'Made-up text' };
  remote = remoteWith({ id: 7, files: BEFORE, issue: { number: 12, ...issue } });
  const { told, tree } = toldOf(BEFORE, AFTER);
  const files = filesOf(AFTER);
  const what = {
    ...{ id: '3f9a1c2b-0000-4000-8000-000000000001', number: 12, name: 'acme/made-up' },
    ...{ base: 'main', commit: BASE, tree, branch: BRANCH, found: [] },
    ...{ copied: told.base, account: 'made-up-person' },
    ...{ title: 'fix: made up', body: 'Made up\n\nCloses #12\n' },
    ...{ issue, repository: { id: 7, nodeId: 'R_7' } },
    files: ['a.ts', 'b.ts', 'c.ts'].map((path) => ({ path, blob: files[path]?.sha })),
  };
  writeFileSync(join(dataDir, 'change.json'), JSON.stringify({ what, told }));
  // GitHub, outside the process that is killed.
  server = createServer((request, response) => {
    let sent = '';
    request.on('data', (part: Buffer) => (sent += part.toString()));
    request.on('end', () => {
      const { args, input } = JSON.parse(sent) as Call;
      response.end(JSON.stringify(answerOf(remote, args, input)));
    });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterEach(async () => {
  await killChildren();
  server.closeAllConnections();
  server.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const start = (step: string, taken = '') =>
  startChild('./sending-process.ts', dataDir, url, step, taken);
const isSent = (line: string) => line.startsWith('sent in');

/** One branch, with one commit that has those files, and one pull request. */
function expectOnce(): void {
  expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
  expect(remote.refs.main).toBe(BASE);
  expect(Object.keys(remote.commits)).toHaveLength(2);
  const { parents, files } = remote.commits[remote.refs[BRANCH] ?? ''] ?? {};
  expect(parents).toEqual([BASE]);
  expect(files).toEqual(filesOf(AFTER));
  expect(remote.pulls.map(({ head, base }) => [head, base])).toEqual([[BRANCH, 'main']]);
}

// For each of the three a look, the issue, the base, the act and another look, with the files
// before the commit.
const STEPS = 37;
const steps = Array.from({ length: STEPS }, (_, at) => at + 1);

it('has as many steps as those that are tried here', async () => {
  const line = await start('none').said(isSent);
  expect(line).toBe(`sent in ${String(STEPS)}`);
  expectOnce();
});

it.each(steps)('makes each of the three once, when it is killed at step %i', async (step) => {
  const first = start(String(step));
  await first.said((line) => line === 'stopped');
  await first.kill();
  await start('none').said(isSent);
  expectOnce();
});

it.each(steps)('makes nothing more once it is not wanted, killed at step %i', async (step) => {
  const first = start(String(step));
  await first.said((line) => line === 'stopped');
  await first.kill();
  const before = structuredClone(remote);
  // At the last step all was there.
  const line = await start('none', 'taken off').said((one) => one === 'not sent' || isSent(one));
  if (isSent(line)) expect(remote.pulls).toHaveLength(1);
  expect(remote).toEqual(before);
});

it('makes each once when the answer of all three is lost', async () => {
  await start('none', 'lost').said(isSent);
  expectOnce();
});
