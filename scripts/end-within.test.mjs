import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('end-within.mjs', import.meta.url));

async function run(minutes, ...command) {
  const child = spawn(process.execPath, [SCRIPT, String(minutes), ...command]);
  let said = '';
  for (const output of [child.stdout, child.stderr]) output.on('data', (part) => (said += part));
  const [code] = await once(child, 'close');
  return { code, said };
}

it.each([0, 3])(
  'ends as its command does: %i',
  async (code) => {
    const ended = await run(1, 'node', '-e', `"console.log('made-up');process.exit(${code})"`);
    expect(ended.code).toBe(code);
    expect(ended.said.trim()).toBe('made-up');
  },
  60_000,
);

it.runIf(process.platform === 'win32')(
  'ends a command that stands still, and names what still ran, with no word of its own',
  async () => {
    const inner = `setInterval(()=>{},9)//secret`;
    const outer = `const c=require('child_process').spawn(process.execPath,['-e','${inner}']);console.log('pid',c.pid);setInterval(()=>{},9)`;
    const { code, said } = await run(0.1, 'node', '-e', `"${outer}"`);
    expect(code).toBe(1);
    expect(said).toContain('Stood still for 0.1 minutes');
    expect(
      said.match(/^node(\.exe)? of node(\.exe)?, \d+ s old, \d+ s of the processor$/gm),
    ).not.toBeNull();
    expect(said).not.toContain('secret');
    const pid = Number(/pid (\d+)/.exec(said)?.[1]);
    expect(() => process.kill(pid, 0)).toThrow('ESRCH');
  },
  120_000,
);
