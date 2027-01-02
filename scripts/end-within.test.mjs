import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000 });

const SCRIPT = new URL('end-within.mjs', import.meta.url);

async function run(...args) {
  const child = spawn(process.execPath, args);
  let said = '';
  for (const output of [child.stdout, child.stderr]) output.on('data', (part) => (said += part));
  const [code] = await once(child, 'close');
  return { code, said };
}
const within = (minutes, command) =>
  run(fileURLToPath(SCRIPT), String(minutes), 'node', '-e', `"${command}"`);
/** With a list of its own, or another limit for the real one: `how` is code. */
const endedWith = (minutes, command, how) =>
  run(
    '--input-type=module',
    '-e',
    `import { endWithin } from ${JSON.stringify(SCRIPT.href)};
     endWithin(${minutes}, ${JSON.stringify(`node -e "${command}"`)}, ${how});`,
  );

it.each([0, 3])('ends as its command does: %i', async (code) => {
  const ended = await within(1, `console.log('made-up');process.exit(${code})`);
  expect(ended.code).toBe(code);
  expect(ended.said.trim()).toBe('made-up');
});

const FOR_EVER = 'setInterval(()=>{},9)';

it.runIf(process.platform === 'win32')(
  'ends a command that stands still, and names what still ran, with no word of its own',
  // How long the list takes depends on what else the computer does: here it has all the time.
  { timeout: 360_000 },
  async () => {
    const { code, said } = await endedWith(
      0.1,
      `const c=require('child_process').spawn(process.execPath,['-e','${FOR_EVER}//secret']);console.log('pid',c.pid);${FOR_EVER}`,
      '{ listMs: 300_000 }',
    );
    expect(code).toBe(1);
    expect(said).toContain('Stood still for 0.1 minutes');
    expect(said).toMatch(/^node\.exe of node\.exe, \d+ s old, \d+ s of the processor$/m);
    expect(said).not.toContain('secret');
    const pid = Number(/pid (\d+)/.exec(said)?.[1]);
    expect(() => process.kill(pid, 0)).toThrow('ESRCH');
  },
);

it.each([
  ['stands still', '{ list: () => new Promise(() => {}), listMs: 100 }', 'no answer in 0.1 s'],
  [
    'fails',
    "{ list: () => Promise.reject(Object.assign(new Error('secret'), { code: 5 })) }",
    'it ended with 5',
  ],
  ['is empty', '{ list: () => Promise.resolve([]) }', 'it named none'],
])('ends also when the list of the programs %s, and says so', async (_, how, why) => {
  const { code, said } = await endedWith(0.02, 'setTimeout(()=>{},20_000)', how);
  expect(code).toBe(1);
  expect(said).toContain(`The programs could not be listed: ${why}\n`);
  expect(said).not.toContain('secret');
});
