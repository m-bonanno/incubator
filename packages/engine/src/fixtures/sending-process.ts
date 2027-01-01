import { readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { createBox } from '../box.ts';
import type { Call } from '../calls.ts';
import { GhFailure, type Answer } from '../gh.ts';
import { ACTS, fingerprint, SEND_CHANGE, type ToSend } from '../sending.ts';
import { createWork } from '../work.ts';

// Sends a change to a made-up GitHub, and stops for good at the step that it is told, to be killed
// there. The steps are its calls, before and after each, and the giving of the files.
const [dataDir = '', url = '', step = '', taken = ''] = process.argv.slice(2);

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
  const { status = 200, body } = (await answer.json()) as { status?: number; body: unknown };
  stepHere();
  // GitHub did it, and nobody knows.
  if (taken === 'lost' && call.args.includes('POST')) throw new GhFailure('no answer');
  return { status, headers: new Map(), body };
}

const { what, told } = JSON.parse(readFileSync(join(dataDir, 'change.json'), 'utf8')) as {
  what: ToSend;
  told: { base: string; objects: Record<string, string> };
};
const gh = { ask, fetch: () => Promise.reject(new Error('made up')), close: () => undefined };
const real = createBox({ env: {}, cwd: dataDir, program: 'made-up-and-not-there' });
const outgoing = () => {
  stepHere();
  return Promise.resolve(told);
};
const box = { ...real, issues: { ...real.issues, outgoing } };
const { journal, acts, sendings } = createWork({ dataDir, gh, box, quietMs: 50 });
sendings.of = () => ({ ...what, isWanted: taken !== 'taken off' });
await journal.start();

const decision = '00000000-0000-4000-8000-000000000001';
if (
  !journal
    .memory()
    .decisions()
    .some((one) => one.decision === decision)
) {
  acts.decide({
    ...{ entry: 'decision', decision, kind: SEND_CHANGE, text: fingerprint(what) },
    on: { repository: what.repository.id, what: 'task', id: what.id },
  });
}
for (;;) {
  const all = journal.memory().actsFor(decision);
  const isSent = all.some(({ kind, outcome }) => kind === ACTS.pull && outcome === 'done');
  const isVoid = Object.values(ACTS).some((kind) => journal.memory().isVoid(decision, kind));
  if (isSent) say(`sent in ${String(steps)}`);
  else if (isVoid || all.some(({ outcome }) => outcome === 'failed')) say('not sent');
  await new Promise((resolve) => setTimeout(resolve, 20));
}
