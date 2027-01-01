import { writeSync } from 'node:fs';
import { createBox } from '../box.ts';
import { createNext } from '../next.ts';
import { openNextFile } from '../next-file.ts';
import { openRunFile } from '../run-file.ts';
import { createRuns } from '../runs.ts';
import { createWork } from '../work.ts';
import { issueReply, repository } from './made-up-github.ts';
import { pretendAsk } from './pretend-ask.ts';

// Has an issue done by a made-up Claude, and stops for good at the step that it is told, to be
// killed there. Each step is before something that stays: what it asks of the containers, and the
// writing. Started again it goes on as a person would: with one press.
const [dataDir = '', step = ''] = process.argv.slice(2);

const say = (line: string) => writeSync(1, `${line}\n`);
let steps = 0;
function stepHere(what: string): void {
  steps += 1;
  if (String(steps) !== step) return;
  say(`stopped before: ${what}`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}
/** The same, with a step before each of these. */
const stepping = <T extends object>(one: T, ...names: readonly (keyof T)[]): T =>
  new Proxy(one, {
    get: (_, name) => {
      if (names.includes(name as keyof T)) stepHere(String(name));
      return Reflect.get(one, name) as unknown;
    },
  });

const real = createBox({ env: {}, cwd: dataDir, program: process.execPath });
const issues = stepping(real.issues, 'copy', 'keep', 'packages', 'check', 'read', 'put');
const box = stepping({ ...real, issues }, 'fill', 'end');
const ask = pretendAsk({ ...repository({ id: 7 }), ...issueReply(7, 12) });
const gh = { ask, fetch: () => Promise.resolve(Buffer.from('x')), close: () => undefined };
const work = createWork({ dataDir, gh, box, quietMs: 50, log: say });
const { journal, sessions } = work;
const next = await createNext({ gh, file: await openNextFile(dataDir), journal });
await next.only([7]);
const file = await openRunFile(dataDir);
const shop = {
  ...{ id: 7, name: 'acme/made-up-7', ownChecks: ['test'] },
  profile: { choices: { base: 'main' } },
};
const runs = await createRuns({
  file: stepping(file, 'write'),
  ...{ gh, next, ...work, box: box.issues, againMs: 50, trial: () => undefined },
  repositories: {
    idsOf: () => ({ id: 7, nodeId: 'R_7' }),
    state: () => ({ repositories: [shop] }) as never,
  },
});
await journal.start();
await sessions.look();
const SHOP = { id: 7, nodeId: 'R_7' };
for (;;) {
  const { run } = runs.state();
  if (!run) {
    if (next.state().next.length === 0) {
      const { seen } = await next.read(SHOP, 12);
      await next.mark({ seen, size: 'short', after: null });
    }
    await runs.begin({ repository: 7, number: 12 });
  } else if (run.now.is === 'held') {
    const { why } = run.now.trouble;
    say(`held: ${why}`);
    if (why !== 'interrupted') break;
    await runs.again({ run: run.id });
  } else if (run.now.is === 'ready') {
    say(`ready: ${run.files.map(({ path }) => path).join(' ')}`);
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
}
say(`steps: ${String(steps)}`);
setInterval(() => undefined, 1_000);
