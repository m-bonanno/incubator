import { writeSync } from 'node:fs';
import type { Repositories } from '../repositories.ts';
import { createBox } from '../box.ts';
import type { Call } from '../calls.ts';
import type { Answer } from '../gh.ts';
import { createMerges } from '../merging.ts';
import { readPull } from '../read-open.ts';
import { createWork } from '../work.ts';
import { made7 } from './made-7.ts';

// Merges a pull request on a made-up GitHub when it is told to, and stops for good at the step that
// it is told, to be killed there. The steps are its calls, before and after each.
const [dataDir = '', url = '', step = '', commit = ''] = process.argv.slice(2);

const say = (line: string) => writeSync(1, `${line}\n`);
let steps = 0;
function stepHere(): void {
  steps += 1;
  if (String(steps) !== step) return;
  say('stopped');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}

async function ask(call: Call): Promise<Answer> {
  stepHere();
  const answer = await fetch(url, { method: 'POST', body: JSON.stringify(call) });
  const body: unknown = await answer.json();
  stepHere();
  return { status: answer.status, headers: new Map(), body };
}

const gh = { ask, fetch: () => Promise.reject(new Error('made up')), close: () => undefined };
const box = createBox({ env: {}, cwd: dataDir, program: 'made-up-and-not-there' });
const work = createWork({ dataDir, gh, box, language: () => 'en', quietMs: 300 });
const pulls = { total: 1, list: [{ number: 12 }] };
const repositories = {
  // What was read before the merge: what is merged stays in it.
  state: () => ({ repositories: [{ ...made7, open: { pulls } }] }),
  readSoon: () => undefined,
  async pullNow(id: number, number: number) {
    const { is, ...pull } = await readPull(gh, { id, nodeId: 'R_7' }, number);
    const press = {
      is,
      commit: pull.commit,
      account: pull.account,
      waits: 'your ok',
      isToConfirm: false,
    };
    return { pull, press, profile: { facts: {}, choices: { way: 'squash' } }, facts: {} };
  },
} as unknown as Repositories;
const merges = createMerges({ ...work, repositories });
await work.journal.start();
if (commit !== '')
  await merges.merge({
    repository: 7,
    number: 12,
    commit,
    round: false,
    account: 'made-up-person',
  });
let last = '';
for (;;) {
  const [one] = merges.state().merges;
  const now = one?.is === 'not merged' ? `not merged: ${one.trouble.why}` : (one?.is ?? 'nothing');
  if (now !== last) say(now);
  last = now;
  await new Promise((resolve) => setTimeout(resolve, 10));
}
