import { writeSync } from 'node:fs';
import { createBox } from '../box.ts';
import type { Call } from '../calls.ts';
import type { Answer } from '../gh.ts';
import { createIdeas } from '../ideas.ts';
import { openIdeasFolder } from '../ideas-file.ts';
import { createWork } from '../work.ts';
import { made7 } from './made-7.ts';

// Creates the issues of an idea on a made-up GitHub, and stops for good at the step that it is
// told, to be killed there. The steps are its calls, before and after each, and the writing.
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
  const init = call.input === undefined ? {} : { method: 'POST', body: call.input };
  const answer = await fetch(url, init);
  const body: unknown = await answer.json();
  stepHere();
  return { status: answer.status, headers: new Map(), body };
}

const gh = { ask, fetch: () => Promise.reject(new Error('made up')), close: () => undefined };
const box = createBox({ env: {}, cwd: dataDir, program: 'made-up-and-not-there' });
const work = createWork({ dataDir, gh, box, language: () => 'en', quietMs: 50 });
const folder = openIdeasFolder(dataDir);
const ideas = await createIdeas({
  folder: {
    ...folder,
    write: async (idea) => {
      stepHere();
      await folder.write(idea);
      stepHere();
    },
  },
  ...{ gh, own: [], ...work },
  repositories: {
    state: () => ({ repositories: taken === 'taken off' ? [] : [made7] }),
  },
});
await work.journal.start();
ideas.start();
for (;;) {
  const [idea] = ideas.state().ideas;
  const { now } = idea ?? {};
  if (now?.is === 'to read' && !idea?.trouble) {
    const { id: proposal } = now.proposal;
    await ideas.create({ idea: idea?.id ?? '', proposal, notPrivate: false });
  }
  if (now?.is === 'created' || idea?.trouble) say(idea?.trouble?.why ?? now?.is ?? '');
  await new Promise((resolve) => setTimeout(resolve, 20));
}
