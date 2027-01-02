import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Call } from './calls.ts';
import { filesOf } from './fixtures/made-up-objects.cjs';
import { answerOf, type Remote } from './fixtures/made-up-remote.cjs';
import {
  BEGAN,
  BRANCH,
  FILES,
  HEAD,
  NOW,
  remoteInConflict,
  TO_UPDATE,
  TOLD,
  YES,
  yesTo,
} from './fixtures/made-up-update.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { GhFailure, type Answer } from './gh.ts';
import { weigh } from './sending.ts';
import { createWork, type Work } from './work.ts';

let remote: Remote;
/** What happens to a call before or after GitHub has done it. */
let on: (call: Call, when: 'before' | 'after') => Answer | undefined;
const asked: string[] = [];
const answer = (body: object, status = 200): Answer => ({ status, headers: new Map(), body });
const ask = (call: Call): Promise<Answer> => {
  asked.push(call.name);
  const early = on(call, 'before');
  const reply = early ?? answerOf(remote, call.args, call.input);
  const late = early ?? on(call, 'after');
  if (!reply) throw new Error(`Not made up: ${call.name}`);
  return Promise.resolve(
    late ?? answer(structuredClone('body' in reply ? reply.body : {}) as object, reply.status),
  );
};
const gh = { ask, fetch: vi.fn(), close: vi.fn() };
const box = () => {
  const made = pretendBox();
  made.box.issues.outgoing.mockResolvedValue(TOLD);
  return made.box;
};

let dataDir: string;
let work: Work;
const outcomes = (decision = YES) =>
  work.journal
    .memory()
    .actsFor(decision)
    .map(({ kind, outcome }) => `${kind}: ${outcome}`);
const yes = (decision = YES) => work.acts.decide(yesTo(TO_UPDATE, decision));
const isDone = (decision = YES) =>
  waitFor(() => {
    expect(outcomes(decision).at(-1)).toBe('update branch: done');
  });
const troubleAfter = async () => {
  yes();
  await waitFor(() => {
    expect(outcomes().at(-1)).toMatch(/failed$/);
  });
  return work.sendings.troubles.get(TO_UPDATE.id);
};
/** Puts a commit of somebody else in the branch. */
const someoneWrites = () => {
  const files = filesOf({ ...FILES.head, 'theirs.ts': 'x' });
  remote.commits['d'.repeat(40)] = { parents: [HEAD], files };
  remote.refs[BRANCH] = 'd'.repeat(40);
};

beforeEach(async () => {
  remote = remoteInConflict();
  on = () => undefined;
  asked.length = 0;
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-updating-'));
  work = createWork({
    ...{ dataDir, gh, box: box(), language: () => 'en', quietMs: 20, log: () => undefined },
  });
  work.sendings.of = () => TO_UPDATE;
  await work.journal.start();
});
afterEach(async () => {
  work.acts.stop();
  await work.journal.stop();
  rmSync(dataDir, { recursive: true, force: true });
});

function expectUpdated(): void {
  expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
  expect(remote.refs.main).toBe(NOW);
  const { parents, files, message } = remote.commits[remote.refs[BRANCH] ?? ''] ?? {};
  expect(parents).toEqual([HEAD, NOW]);
  expect(files).toEqual(filesOf(FILES.both));
  expect(message).toEqual({ headline: `Merge branch 'main' into ${BRANCH}` });
  expect(remote.pulls).toHaveLength(1);
}

describe('a pull request that is open', () => {
  it('gets one commit more, after its last one and after the base', async () => {
    yes();
    await isDone();
    expectUpdated();
    expect(work.journal.memory().actsFor(YES)[0]?.found).toEqual({ commit: remote.refs[BRANCH] });
    expect(asked.filter((name) => /create|open|move/.test(name))).toEqual([
      ...['create blob', 'create blob', 'create tree', 'create merge', 'move branch'],
    ]);
  });

  it.each(['create blob', 'create tree', 'create merge', 'move branch'])(
    'has it once when the answer of “%s” was lost',
    async (name) => {
      let lost = 0;
      on = (call, when) => {
        if (call.name !== name || when !== 'after' || lost > 0) return undefined;
        lost += 1;
        throw new GhFailure('no answer');
      };
      yes();
      if (name !== 'move branch') {
        // Nothing that anybody can see was asked for yet: the person is told.
        await waitFor(() => {
          expect(outcomes()).toEqual(['update branch: failed']);
        });
        expect(remote.refs[BRANCH]).toBe(HEAD);
        yes('00000000-0000-4000-8000-000000000002');
        await isDone('00000000-0000-4000-8000-000000000002');
      } else await isDone();
      expectUpdated();
    },
  );

  it.each<[string, () => void]>([
    ['before all', someoneWrites],
    [
      'at the last moment',
      () => {
        on = (call, when) => {
          if (call.name === 'move branch' && when === 'before') someoneWrites();
          return undefined;
        };
      },
    ],
  ])('loses nothing that somebody else has put in its branch %s', async (_, others) => {
    others();
    expect(await troubleAfter()).toEqual({ why: 'branch moved' });
    expect(remote.refs[BRANCH]).toBe('d'.repeat(40));
  });

  it.each<[string, () => void, RunTrouble]>([
    [
      'it was closed',
      () => {
        for (const one of remote.pulls) one.state = 'closed';
      },
      { why: 'pull closed' },
    ],
    [
      'its branch was deleted',
      () => Reflect.deleteProperty(remote.refs, BRANCH),
      { why: 'pull closed' },
    ],
    [
      'it goes in another base',
      () => remote.pulls.splice(0, 1, { ...remote.pulls[0], base: 'other' } as never),
      { why: 'other now', than: 'base' },
    ],
    [
      'its base was written again',
      () => (remote.refs.main = BEGAN),
      { why: 'other now', than: 'history' },
    ],
    [
      'another account is signed in',
      () => (remote.account = 'somebody-else'),
      { why: 'other account', account: 'somebody-else' },
    ],
  ])('is left as it is when %s', async (_, others, trouble) => {
    others();
    const before = structuredClone(remote.refs);
    expect(await troubleAfter()).toEqual(trouble);
    expect(remote.refs).toEqual(before);
  });

  it('says it with the words of GitHub where a branch takes no commit after two', async () => {
    remote.isLinear = true;
    expect(await troubleAfter()).toEqual({
      ...{ why: 'not taken', of: 'update' },
      said: 'This branch must not contain merge commits.',
    });
    expect(remote.refs[BRANCH]).toBe(HEAD);
  });

  it.each(['create blob', 'create tree', 'create merge'])(
    'says why GitHub did not take “%s”',
    async (name) => {
      on = (call, when) =>
        call.name === name && when === 'before' ? answer({ message: 'Made up' }, 403) : undefined;
      expect(await troubleAfter()).toEqual({ why: 'not taken', of: 'update', said: 'Made up' });
      expect(remote.refs[BRANCH]).toBe(HEAD);
    },
  );

  it('is searched for what is private only in what it has more than the base', async () => {
    const { id, number, name, base, commit, tree, copied, files, body, head } = TO_UPDATE;
    const ready = { id, number, name, base, commit, tree, copied, files, body, head };
    const weighed = await weigh(
      { box: box().issues, gh, own: ['gino', 'both'] },
      { ...ready, title: 'fix: what gino asked' },
      { repository: 7, branch: 'fix/gino' },
    );
    expect(weighed).toMatchObject({
      found: [{ where: 'file', path: 'a.ts', found: [{ kind: 'computer', text: 'both' }] }],
    });
  });
});
