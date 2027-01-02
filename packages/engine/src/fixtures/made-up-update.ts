import type { Decision } from '@monster-oven/core';
import { fingerprint, UPDATE_PULL, type ToSend } from '../sending.ts';
import { filesOf, toldOf, type Files } from './made-up-objects.cjs';
import { remoteWith, type Remote } from './made-up-remote.cjs';
import { PULL } from './opened-by-us.ts';

// An open pull request whose base has moved, and the two put together.
export const BEGAN = 'a'.repeat(40);
export const HEAD = 'b'.repeat(40);
export const NOW = 'c'.repeat(40);
export const BRANCH = 'fix/12-made-up-3f9a1c2b';

/** As they were, in the branch, in the base as it is now, and with both. */
export const FILES = {
  began: { 'a.ts': 'one\n', 'b.ts': 'two\n', 'c.ts': 'three\n' },
  head: { 'a.ts': 'one of ours\n', 'b.ts': 'two\n' },
  now: { 'a.ts': 'one of theirs\n', 'b.ts': '2\n', 'c.ts': 'three\n' },
  both: { 'a.ts': 'one of both\n', 'b.ts': '2\n', 'd.ts': 'new\n' },
} as const satisfies Readonly<Record<string, Files>>;

export function remoteInConflict(): Remote {
  const remote = remoteWith({ id: 7, files: FILES.began });
  remote.commits[HEAD] = { parents: [BEGAN], files: filesOf(FILES.head) };
  remote.commits[NOW] = { parents: [BEGAN], files: filesOf(FILES.now) };
  Object.assign(remote.refs, { main: NOW, [BRANCH]: HEAD });
  remote.pulls.push({
    ...{ number: PULL, title: 'fix: made up', body: 'Made up\n\nCloses #12\n' },
    ...{ head: BRANCH, base: 'main', state: 'open', conflict: true },
  });
  return remote;
}

const { told, tree } = toldOf(FILES.now, FILES.both);
export const TOLD = told;
const blobs = filesOf(FILES.both);
/** What was checked, and what the person said yes to. */
export const TO_UPDATE: ToSend = {
  ...{ id: '3f9a1c2b-0000-4000-8000-000000000001', number: PULL, name: 'acme/made-up' },
  ...{ base: 'main', commit: NOW, tree, branch: BRANCH, found: [], head: HEAD },
  ...{ copied: told.base, account: 'made-up-person' },
  ...{ title: 'fix: made up', body: 'Made up\n\nCloses #12\n' },
  issue: { title: 'fix: made up', body: 'Made up\n\nCloses #12\n' },
  ...{ repository: { id: 7, nodeId: 'R_7' }, isWanted: true },
  files: ['a.ts', 'c.ts', 'd.ts'].map((path) => {
    const blob = blobs[path]?.sha;
    return { path, ...(blob !== undefined && { blob }) };
  }),
};

export const YES = '00000000-0000-4000-8000-000000000001';
export const yesTo = (what: ToSend, decision = YES): Decision => ({
  ...{ entry: 'decision', decision, kind: UPDATE_PULL, text: fingerprint(what) },
  on: { repository: what.repository.id, what: 'task', id: what.id },
});
