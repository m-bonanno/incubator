import { once } from 'node:events';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Call } from './calls.ts';
import { killChildren, startChild } from './fixtures/child.ts';
import { filesOf, toldOf } from './fixtures/made-up-objects.cjs';
import { answerOf, remoteWith, type Remote } from './fixtures/made-up-remote.cjs';
import {
  BRANCH as OPEN,
  FILES,
  HEAD,
  NOW,
  remoteInConflict,
  TO_UPDATE,
  TOLD,
} from './fixtures/made-up-update.ts';
import { sendChange } from './fixtures/send-change.ts';
import { GhFailure, type Answer } from './gh.ts';

const BASE = 'a'.repeat(40);
const BRANCH = 'fix/12-made-up-3f9a1c2b';
const BEFORE = { 'a.ts': 'one\n', 'b.ts': 'two\n' };
const AFTER = { 'a.ts': '1\n', 'c.ts': 'three\n' };
const ISSUE = { title: 'Made-up issue', body: 'Made-up text' };

const folders: string[] = [];
const newFolder = () => {
  const folder = mkdtempSync(join(tmpdir(), 'monster-oven-sent-'));
  folders.push(folder);
  return folder;
};
afterAll(async () => {
  await killChildren();
  for (const one of folders) rmSync(one, { recursive: true, force: true, maxRetries: 10 });
});

interface World {
  readonly dataDir: string;
  readonly remote: Remote;
}
/** The same for a pull request that is open, and in conflict. */
function inConflict(): World {
  const dataDir = newFolder();
  writeFileSync(join(dataDir, 'change.json'), JSON.stringify({ what: TO_UPDATE, told: TOLD }));
  return { dataDir, remote: remoteInConflict() };
}

/** The data of a program that has a change to send, and its GitHub. */
function world(): World {
  const dataDir = newFolder();
  const { told, tree } = toldOf(BEFORE, AFTER);
  const files = filesOf(AFTER);
  const what = {
    ...{ id: '3f9a1c2b-0000-4000-8000-000000000001', number: 12, name: 'acme/made-up' },
    ...{ base: 'main', commit: BASE, tree, branch: BRANCH, found: [] },
    ...{ copied: told.base, account: 'made-up-person' },
    ...{ title: 'fix: made up', body: 'Made up\n\nCloses #12\n' },
    ...{ issue: ISSUE, repository: { id: 7, nodeId: 'R_7' } },
    files: ['a.ts', 'b.ts', 'c.ts'].map((path) => ({ path, blob: files[path]?.sha })),
  };
  writeFileSync(join(dataDir, 'change.json'), JSON.stringify({ what, told }));
  return { dataDir, remote: remoteWith({ id: 7, files: BEFORE, issue: { number: 12, ...ISSUE } }) };
}

const askOf = (remote: Remote) => (call: Call) => {
  const { status = 200, body } = answerOf(remote, call.args, call.input) ?? {};
  return Promise.resolve<Answer>({ status, headers: new Map(), body });
};

/** What a program leaves that is killed at this step: its data, and what GitHub has. */
async function killedAt(step: number, { dataDir, remote }: World): Promise<World> {
  // GitHub, outside the process that is killed.
  const server = createServer((request, response) => {
    let sent = '';
    request.on('data', (part: Buffer) => (sent += part.toString()));
    request.on('end', () => {
      const { args, input } = JSON.parse(sent) as Call;
      response.end(JSON.stringify(answerOf(remote, args, input)));
    });
  }).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    const program = startChild('./sending-process.ts', dataDir, url, String(step));
    await program.said((line) => line === 'stopped');
    await program.kill();
  } finally {
    server.closeAllConnections();
    server.close();
  }
  return { dataDir, remote };
}

/** One branch, with one commit that has those files, and one pull request. */
function expectOnce(remote: Remote): void {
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

describe.concurrent('a change that goes out', () => {
  it('has as many steps as those that are tried here', async () => {
    const { dataDir, remote } = world();
    let steps = 0;
    const ask = async (call: Call) => {
      steps += 2;
      return askOf(remote)(call);
    };
    expect(await sendChange({ dataDir, ask, onFiles: () => (steps += 1) })).toBe('sent');
    expect(steps).toBe(STEPS);
    expectOnce(remote);
  });

  // The program that starts again has only the disk and GitHub, so what it does is tried in here,
  // twice from the same kill.
  it.each(Array.from({ length: STEPS }, (_, at) => at + 1))(
    'is made once when its program is killed at step %i, and no further when it is not wanted',
    async (step) => {
      const { dataDir, remote } = await killedAt(step, world());
      const copy = newFolder();
      cpSync(dataDir, copy, { recursive: true });
      const before = structuredClone(remote);
      const other = structuredClone(remote);

      expect(await sendChange({ dataDir, ask: askOf(remote) })).toBe('sent');
      expectOnce(remote);

      const end = await sendChange({ dataDir: copy, ask: askOf(other), isWanted: false });
      // At the last step all was there.
      if (end === 'sent') expect(other.pulls).toHaveLength(1);
      expect(other).toEqual(before);
    },
  );

  it('makes each once when the answer of all three is lost', async () => {
    const { dataDir, remote } = world();
    const ask = async (call: Call) => {
      const answer = await askOf(remote)(call);
      // GitHub did it, and nobody knows.
      if (call.args.includes('POST')) throw new GhFailure('no answer');
      return answer;
    };
    expect(await sendChange({ dataDir, ask })).toBe('sent');
    expectOnce(remote);
  });
});

/** One commit more in its branch, after the one that was there and after the base. */
function expectUpdated({ refs, commits, pulls }: Remote): void {
  expect(Object.keys(refs)).toEqual(['main', OPEN]);
  const { parents, files } = commits[refs[OPEN] ?? ''] ?? {};
  expect(parents).toEqual([HEAD, NOW]);
  expect(files).toEqual(filesOf(FILES.both));
  expect(pulls).toHaveLength(1);
}
const TO_ONE_COMMIT = 23;

describe.concurrent('a pull request that is updated', () => {
  it('has as many steps as those that are tried here', async () => {
    const { dataDir, remote } = inConflict();
    let steps = 0;
    const ask = async (call: Call) => {
      steps += 2;
      return askOf(remote)(call);
    };
    expect(await sendChange({ dataDir, ask, onFiles: () => (steps += 1) })).toBe('sent');
    expect(steps).toBe(TO_ONE_COMMIT);
    expectUpdated(remote);
  });

  it.each(Array.from({ length: TO_ONE_COMMIT }, (_, at) => at + 1))(
    'has one commit more when its program is killed at step %i, and none when it is not wanted',
    async (step) => {
      const { dataDir, remote } = await killedAt(step, inConflict());
      const copy = newFolder();
      cpSync(dataDir, copy, { recursive: true });
      const other = structuredClone(remote);

      expect(await sendChange({ dataDir, ask: askOf(remote) })).toBe('sent');
      expectUpdated(remote);

      const { refs } = structuredClone(other);
      const end = await sendChange({ dataDir: copy, ask: askOf(other), isWanted: false });
      if (end === 'sent') expectUpdated(other);
      expect(other.refs).toEqual(refs);
    },
  );
});
