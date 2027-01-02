import { writeSync } from 'node:fs';
import type { Call } from '../calls.ts';
import type { Answer } from '../gh.ts';
import { sendChange } from './send-change.ts';

// Sends a change to a made-up GitHub, and stops for good at the step that it is told, to be killed
// there. The steps are its calls, before and after each, and the giving of the files.
const [dataDir = '', url = '', step = ''] = process.argv.slice(2);

let steps = 0;
function stepHere(): void {
  steps += 1;
  if (String(steps) !== step) return;
  writeSync(1, 'stopped\n');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}

async function ask(call: Call): Promise<Answer> {
  stepHere();
  const answer = await fetch(url, { method: 'POST', body: JSON.stringify(call) });
  const { status = 200, body } = (await answer.json()) as { status?: number; body: unknown };
  stepHere();
  return { status, headers: new Map(), body };
}

await sendChange({ dataDir, ask, onFiles: stepHere });
