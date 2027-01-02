import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import { cleanUp, electronPath, newFolder, openApp, runCommand, SHELL } from './open-app.ts';
import { leftAfter } from './processes.ts';
import { prepareClaude } from './stand-in/make.ts';

const ROOT = join(SHELL, '../..');
const READY = 'Aggiungi il primo repository';
const READY_IN_ENGLISH = 'Add your first repository';

afterEach(cleanUp);

const shows = (page: Page, text: string) => page.getByText(text).waitFor({ timeout: 20_000 });

it('starts with the command of the README, once, and ends when its window is closed', async () => {
  const folder = await newFolder();
  const container = await newFolder();
  await prepareClaude(container, folder, []);
  const start = () =>
    runCommand('npm', ['start', '--', `"--user-data-dir=${folder}"`, '--remote-debugging-port=0'], {
      cwd: ROOT,
      shell: true,
    });
  const first = start();
  const port = await expect
    .poll(() => /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(first.log())?.[1], {
      timeout: 40_000,
    })
    .toBeDefined()
    .then(() => /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(first.log())?.[1] ?? '');
  const address = `http://127.0.0.1:${port}`;
  // A connection made before the page is there would never see it.
  await expect
    .poll(async () => (await fetch(`${address}/json/list`)).text(), { timeout: 20_000 })
    .toContain('"url": "http://127.0.0.1:');
  const browser = await chromium.connectOverCDP(address);
  const page = browser.contexts()[0]?.pages()[0];
  if (!page) throw new Error('No page');
  await shows(page, READY_IN_ENGLISH);

  if (process.env.TRIAL_REAL === undefined)
    await expect
      .poll(() => readFile(join(container, 'calls.jsonl'), 'utf8').catch(() => 'not the stand-in'))
      .toContain('"list"');

  const second = start();
  expect(await second.exit).toBe(0);
  expect(second.log()).not.toContain('The engine');
  expect(await page.getByText(READY_IN_ENGLISH).isVisible()).toBe(true);

  await page.close();
  expect(await first.exit).toBe(0);
  expect(first.log().match(/The engine listens/g)).toHaveLength(1);
  expect(first.log()).toContain('The engine stopped when asked');
});

it('comes back to the front, with the same engine, when it is started again', async () => {
  const app = await openApp();
  await shows(await app.page(), READY);
  const engine = await app.enginePid();
  expect(engine).toBeGreaterThan(0);
  const minimised = () =>
    app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.isMinimized()),
    );
  // The page is ready a moment before its window is shown.
  await expect
    .poll(() =>
      app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()),
    )
    .toBe(true);
  await app.electron.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.minimize();
  });
  await expect.poll(minimised).toEqual([true]);

  const second = runCommand(electronPath(), [SHELL, `--user-data-dir=${app.userData}`]);
  expect(await second.exit).toBe(0);
  expect(existsSync(join(app.userData, 'question'))).toBe(false);
  await expect.poll(minimised, { timeout: 5_000 }).toEqual([false]);
  await expect
    .poll(
      () =>
        app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isFocused()),
      { timeout: 5_000 },
    )
    .toBe(true);
  expect(await app.enginePid()).toBe(engine);
});

it('says that the engine did not start, and starts it with the button', async () => {
  const broken = join(await newFolder(), 'broken');
  await writeFile(broken, '');
  const app = await openApp({ engine: 'failing-engine.ts', env: { TEST_ENGINE_WHILE: broken } });
  const page = await app.page();
  await shows(page, 'Il motore non è partito');
  expect(app.log()).toContain('The engine did not start: Error: it ended with code 1');

  // Still broken: the same words again, never a blank page.
  await page.getByRole('button', { name: 'Avvia di nuovo' }).click();
  await expect.poll(() => app.log().match(/The engine did not start/g)?.length).toBe(2);
  await shows(page, 'Il motore non è partito');

  await rm(broken);
  await page.getByRole('button', { name: 'Avvia di nuovo' }).click();
  await shows(page, READY);
});

it('leaves no process when its window is closed', async () => {
  const app = await openApp();
  await shows(await app.page(), READY);
  const engine = await app.enginePid();
  const tree = await app.processTree();
  expect(tree.map(({ pid }) => pid)).toContain(engine);

  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
  expect(app.log()).toContain('The engine stopped when asked');
  expect(app.log()).not.toContain('by force');
});

it('leaves no process when it is closed while the engine starts', async () => {
  // An engine that starts only once the test lets it.
  const folder = await newFolder();
  const go = join(folder, 'go');
  const engineFile = join(folder, 'held-engine.mjs');
  await writeFile(
    engineFile,
    `import { existsSync } from 'node:fs';
     import { setTimeout as wait } from 'node:timers/promises';
     while (!existsSync(${JSON.stringify(go)})) await wait(50);
     await import(${JSON.stringify(pathToFileURL(join(SHELL, 'src/engine-entry.ts')).href)});`,
  );
  const app = await openApp({ engine: engineFile });
  await expect.poll(app.enginePid).toBeGreaterThan(0);
  const engine = await app.enginePid();
  const tree = await app.processTree();
  expect(tree.map(({ pid }) => pid)).toContain(engine);

  expect(app.log()).not.toContain('The engine');
  await app.closeWindow();
  await writeFile(go, '');
  expect(await leftAfter(tree)).toEqual([]);
  expect(app.log()).toContain('The engine stopped when asked');
  expect(app.log()).not.toMatch(/by force|did not start|listens|Error/);
});

it('ends an engine that does not stop when asked', async () => {
  const app = await openApp({ engine: 'deaf-engine.ts' });
  await shows(await app.page(), READY);
  const tree = await app.processTree();
  expect(tree.map(({ pid }) => pid)).toContain(await app.enginePid());

  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
  expect(app.log()).toContain('The deaf engine was asked to stop.');
  expect(app.log()).toContain('The engine was ended by force');
});

it('leaves no engine when the process of the window is killed', async () => {
  const app = await openApp();
  await shows(await app.page(), READY);
  const tree = await app.processTree();
  expect(tree.map(({ pid }) => pid)).toContain(await app.enginePid());

  process.kill(app.pid, 'SIGKILL');
  expect(await leftAfter(tree)).toEqual([]);
});

it('says that the engine is lost, and starts another only with the button', async () => {
  const app = await openApp();
  const page = await app.page();
  await shows(page, READY);
  const lost = await app.enginePid();
  if (lost === undefined) throw new Error('No engine');

  process.kill(lost, 'SIGKILL');
  await shows(page, 'Il motore si è fermato');
  await page.waitForTimeout(2_000);
  expect(await app.enginePid()).toBeUndefined();

  await page.getByRole('button', { name: 'Avvia di nuovo' }).click();
  await shows(page, READY);
  expect(await app.enginePid()).toBeGreaterThan(0);
  expect(await app.enginePid()).not.toBe(lost);
});
