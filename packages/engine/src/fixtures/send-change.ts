import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { createBox } from '../box.ts';
import type { Call } from '../calls.ts';
import type { Answer } from '../gh.ts';
import { ACTS, fingerprint, SEND_CHANGE, UPDATE_PULL, type ToSend } from '../sending.ts';
import { createWork } from '../work.ts';

const DECISION = '00000000-0000-4000-8000-000000000001';

/** What a program that starts does with the change of this folder, until it is sent or not. */
export async function sendChange(options: {
  readonly dataDir: string;
  readonly ask: (call: Call) => Promise<Answer>;
  readonly onFiles?: () => void;
  readonly isWanted?: boolean;
}): Promise<'sent' | 'not sent'> {
  const { dataDir, ask, onFiles, isWanted = true } = options;
  const { what, told } = JSON.parse(readFileSync(join(dataDir, 'change.json'), 'utf8')) as {
    what: ToSend;
    told: { base: string; objects: Record<string, string> };
  };
  const [yes, last] =
    what.head === undefined ? [SEND_CHANGE, ACTS.pull] : [UPDATE_PULL, ACTS.update];
  const gh = { ask, fetch: () => Promise.reject(new Error('made up')), close: () => undefined };
  const real = createBox({ env: {}, cwd: dataDir, program: 'made-up-and-not-there' });
  const outgoing = () => {
    onFiles?.();
    return Promise.resolve(told);
  };
  const box = { ...real, issues: { ...real.issues, outgoing } };
  const { journal, acts, sendings } = createWork({
    dataDir,
    gh,
    box,
    language: () => 'en',
    quietMs: 50,
  });
  sendings.of = () => ({ ...what, isWanted });
  await journal.start();
  try {
    if (!journal.memory().hasDecision(DECISION)) {
      acts.decide({
        ...{ entry: 'decision', decision: DECISION, kind: yes, text: fingerprint(what) },
        on: { repository: what.repository.id, what: 'task', id: what.id },
      });
    }
    for (;;) {
      const all = journal.memory().actsFor(DECISION);
      if (all.some(({ kind, outcome }) => kind === last && outcome === 'done')) return 'sent';
      const isVoid = Object.values(ACTS).some((kind) => journal.memory().isVoid(DECISION, kind));
      if (isVoid || all.some(({ outcome }) => outcome === 'failed')) return 'not sent';
      await wait(20);
    }
  } finally {
    await journal.stop();
  }
}
