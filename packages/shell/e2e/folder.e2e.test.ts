import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanUp, electronPath, newFolder, runCommand, SHELL } from './open-app.ts';

afterEach(cleanUp);

/** As an app that has ended, whose folder Windows has not given back yet. */
async function startWithFolderHeld() {
  const folder = await newFolder();
  await writeFile(join(folder, 'settings.json'), JSON.stringify({ language: 'it' }));
  const held = await open(join(folder, 'lockfile'), 'w');
  const app = runCommand(electronPath(), [SHELL, `--user-data-dir=${folder}`]);
  let code: number | null | undefined;
  void app.exit.then((ended) => (code = ended));
  return { folder, held, app, code: () => code };
}

/** What a window of the program says in its bar, and asks it to close when it is told to. */
async function bar(pid: number, close = false): Promise<string> {
  const script = `$p = Get-Process -Id ${String(pid)}; $p.MainWindowTitle${close ? '; [void]$p.CloseMainWindow()' : ''}`;
  const { stdout } = await promisify(execFile)('powershell', ['-NoProfile', '-Command', script]);
  return stdout.trim();
}

// Elsewhere a program that has ended holds nothing.
describe.runIf(process.platform === 'win32')('a folder that is still held', () => {
  it('is waited for, and the app opens by itself once it is free', async () => {
    const { folder, held, app, code } = await startWithFolderHeld();
    await expect.poll(() => existsSync(join(folder, 'question')), { timeout: 20_000 }).toBe(true);
    await new Promise((done) => setTimeout(done, 3_000));
    expect(code()).toBeUndefined();
    expect(app.log()).not.toContain('The engine');

    await held.close();
    await expect.poll(app.log, { timeout: 30_000 }).toContain('The engine listens');
    expect(existsSync(join(folder, 'question'))).toBe(false);
  });

  it('is waited for with a message after a while, until the person does not want to', async () => {
    const { folder, held, app, code } = await startWithFolderHeld();
    await expect
      .poll(() => bar(app.pid), { timeout: 40_000, interval: 1_000 })
      .toBe('Monster Oven');
    expect(code()).toBeUndefined();

    await bar(app.pid, true);
    expect(await app.exit).toBe(0);
    expect(app.log()).not.toContain('The engine');
    expect(existsSync(join(folder, 'question'))).toBe(false);
    await held.close();
  });

  it('opens also while its message is there, which goes away', async () => {
    const { held, app } = await startWithFolderHeld();
    await expect
      .poll(() => bar(app.pid), { timeout: 40_000, interval: 1_000 })
      .toBe('Monster Oven');
    await held.close();
    await expect.poll(app.log, { timeout: 30_000 }).toContain('The engine listens');
  });
});
