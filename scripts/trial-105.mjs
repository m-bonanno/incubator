import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBox } from '../packages/engine/src/box.ts';
import { ghVariables } from '../packages/engine/src/gh-variables.ts';
// What the engine asks of the containers at its start, and how it lets go of them at its end.
for (let n = 1; n <= 4; n++) {
  const cwd = mkdtempSync(join(tmpdir(), 'trial-'));
  const box = createBox({ env: ghVariables(process.env, process.platform), cwd });
  const from = performance.now();
  const say = (what) => (answer) =>
    console.log(
      n,
      what,
      JSON.stringify(answer ?? null).slice(0, 80),
      `${(performance.now() - from).toFixed(0)} ms`,
    );
  const no = (what) => (error) => say(what)(`failed: ${error.message}`);
  box.canRun().then(say('can run'), no('can run'));
  box.list().then(say('list'), no('list'));
  box.trials.left().then(say('trials'), no('trials'));
  box.issues.left().then(say('issues'), no('issues'));
  await new Promise((resolve) => setTimeout(resolve, 2_500));
  box.close();
  await new Promise((resolve) => setTimeout(resolve, 500));
}
process.exit(0);
