import { spawnSync, spawn } from 'node:child_process';
import { freemem } from 'node:os';
const [minutes, which] = process.argv.slice(2);
const say = (line) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${line}`);
if (which === 'sample') {
  let last = Date.now();
  setInterval(() => {
    const now = Date.now();
    say(`free ${(freemem() / 2 ** 30).toFixed(1)} GiB, late by ${now - last - 5000} ms`);
    last = now;
  }, 5000);
} else {
  const sampler = spawn(process.execPath, [process.argv[1], '0', 'sample'], { stdio: 'inherit' });
  const filter = which === 'hostile' ? 'made to stop it' : '^(?!.*made to stop it)';
  const end = Date.now() + minutes * 60_000;
  for (let n = 1; Date.now() < end; n++) {
    say(`round ${n}`);
    const { status } = spawnSync(
      process.execPath,
      [
        'node_modules/vitest/vitest.mjs',
        'run',
        '--project',
        'app',
        'packages/shell/e2e/next.e2e.test.ts',
        '-t',
        filter,
      ],
      { stdio: 'inherit' },
    );
    say(`round ${n} ended: ${status}`);
  }
  sampler.kill();
}
