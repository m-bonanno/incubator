import { readFile } from 'node:fs/promises';
import type { Page } from 'playwright-core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { keepFailure } from './failures.ts';
import {
  cleanUp,
  electronPath,
  newFolder,
  openApp,
  runCommand,
  SHELL,
  type OpenedApp,
} from './open-app.ts';

const NAMES = ['Issue', 'Preparazione', 'Lavoro', 'Controlli', 'Il tuo OK', 'Unite e rilasciate'];
const NUMBERED = NAMES.map((name, at) => `${String(at + 1)}. ${name}`);
const FIRST = 'Aggiungi il primo repository';

describe('the page of the real app', () => {
  let app: OpenedApp;
  let page: Page;

  beforeAll(async () => {
    app = await openApp();
    page = await app.page();
    await page.getByText('Aggiungi il primo repository').waitFor();
  });
  afterEach(keepFailure);
  afterAll(cleanUp);

  it('shows the logo and the six steps, claims nothing of them, and has one control beside the language', async () => {
    expect(await page.getByRole('heading', { level: 1 }).innerText()).toBe(FIRST);
    expect(
      await page.locator('main img').evaluate((image: HTMLImageElement) => image.naturalWidth > 0),
    ).toBe(true);
    const stations = await page.locator('ol > li').allInnerTexts();
    expect(stations.map((text) => text.split(/\s*\n\s*/)[0])).toEqual(NUMBERED);
    expect(await page.locator('body').innerText()).not.toMatch(/Niente qui|Nessun|Letto/);
    const controls = page.locator('button, a, input, select, textarea, [tabindex]');
    const names = await controls.evaluateAll((all) =>
      all.map((one) => one.getAttribute('aria-label') ?? one.textContent),
    );
    expect(names).toEqual(['Lingua: Italiano', 'Aggiungi un repository']);
  });

  it('is one ordered list of six named items for a screen reader', async () => {
    expect(await page.locator('ol').count()).toBe(1);
    const browser = await page.context().newCDPSession(page);
    const { nodes } = await browser.send('Accessibility.getFullAXTree');
    const byId = new Map(nodes.map((node) => [node.nodeId, node]));
    const named = (role: string) =>
      nodes.filter((node) => !node.ignored && node.role?.value === role);
    const words = (id: string): unknown[] => {
      const node = byId.get(id);
      if (node?.role?.value === 'StaticText') return [node.name?.value];
      return (node?.childIds ?? []).flatMap(words);
    };

    expect(named('list').map((node) => node.name?.value as unknown)).toEqual(['Stazioni']);
    expect(named('listitem').map((node) => words(node.nodeId)[0])).toEqual(NUMBERED);
  });

  it('has the font of its titles, served by the app itself', async () => {
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const title = document.querySelector('h1');
      return {
        family: title && getComputedStyle(title).fontFamily,
        loaded: [...document.fonts]
          .filter(({ status }) => status === 'loaded')
          .map(({ family }) => family.replaceAll('"', '')),
        hosts: performance
          .getEntriesByType('resource')
          .filter(({ name }) => name.endsWith('.woff2'))
          .map(({ name }) => new URL(name).host === location.host),
      };
    });
    expect(fonts.family).toContain('Bricolage Grotesque Variable');
    expect(fonts.loaded).toContain('Bricolage Grotesque Variable');
    expect(fonts.hosts.length).toBeGreaterThanOrEqual(2);
    expect(fonts.hosts).not.toContain(false);
  });

  it('is light or dark as the computer is set', async () => {
    const seen = async (theme: 'light' | 'dark') => {
      await app.electron.evaluate(({ nativeTheme }, source) => {
        nativeTheme.themeSource = source;
      }, theme);
      await page.waitForFunction(
        (dark) => matchMedia('(prefers-color-scheme: dark)').matches === dark,
        theme === 'dark',
      );
      // The brightness of the pixel in the corner, and of the name's colour, from 0 to 255.
      return page.evaluate(async () => {
        await Promise.all(document.getAnimations().map((animation) => animation.finished));
        const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
        const brightness = (colour: string) => {
          if (!canvas) throw new Error('No canvas');
          canvas.clearRect(0, 0, 1, 1);
          canvas.fillStyle = colour;
          canvas.fillRect(0, 0, 1, 1);
          const [red = 0, green = 0, blue = 0, alpha = 0] = canvas.getImageData(0, 0, 1, 1).data;
          return alpha === 0 ? undefined : (red + green + blue) / 3;
        };
        const title = document.querySelector('h1');
        if (!title) throw new Error('No name');
        return {
          background:
            brightness(getComputedStyle(document.body).backgroundColor) ??
            brightness(getComputedStyle(document.documentElement).backgroundColor),
          text: brightness(getComputedStyle(title).color),
        };
      });
    };

    const light = await seen('light');
    const dark = await seen('dark');
    expect(light.background).toBeGreaterThan(200);
    expect(light.text).toBeLessThan(80);
    expect(dark.background).toBeLessThan(80);
    expect(dark.text).toBeGreaterThan(200);
  });

  it('opens no window, goes to no other address and has no access to Node', async () => {
    const address = page.url();
    expect(await page.evaluate(() => window.open('https://example.com/') === null)).toBe(true);
    await page.evaluate(() => {
      location.href = 'https://example.com/';
    });
    await page.waitForTimeout(500);
    expect(page.url()).toBe(address);
    expect(await page.getByText('Aggiungi il primo repository').isVisible()).toBe(true);
    expect(
      await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length),
    ).toBe(1);
    expect(await page.evaluate('[typeof process, typeof require]')).toEqual([
      'undefined',
      'undefined',
    ]);
  });

  it('runs in the sandbox', async () => {
    const tabs = await app.electron.evaluate(({ app: running }) =>
      running.getAppMetrics().filter(({ type }) => type === 'Tab'),
    );
    expect(tabs).toHaveLength(1);
    const [tab] = tabs;
    if (process.platform === 'win32') {
      expect(tab).toMatchObject({ sandboxed: true, integrityLevel: 'untrusted' });
    } else {
      const status = await readFile(`/proc/${String(tab?.pid)}/status`, 'utf8');
      expect(status).toMatch(/^Seccomp:\s+2$/m);
      // One number for each namespace it is in: more than one means that it has its own.
      expect(status).toMatch(/^NSpid:\s+\d+\s+\d+/m);
    }
  });

  it('shows every station with the keyboard alone at its smallest size, with two Tab stops', async () => {
    const size = await app.electron.evaluate(({ BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows();
      window?.setSize(100, 100);
      return window?.getSize();
    });
    expect(size).toEqual([480, 360]);

    const wholly = () =>
      page.locator('ol > li').evaluateAll((items) =>
        items.flatMap((item) => {
          const { top, bottom, left, right } = item.getBoundingClientRect();
          const inside =
            top >= 0 && left >= 0 && bottom <= innerHeight && right <= document.body.clientWidth;
          return inside ? [(item as HTMLElement).innerText.split('\n')[0]] : [];
        }),
      );
    await expect.poll(async () => (await wholly()).length).toBeLessThan(NAMES.length);
    const seen = new Set(await wholly());
    for (let press = 0; press < 40 && seen.size < NAMES.length; press += 1) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(100);
      for (const name of await wholly()) seen.add(name);
    }
    expect([...seen].sort()).toEqual([...NUMBERED].sort());

    const focused = () =>
      page.evaluate(() => {
        const now = document.activeElement;
        return now?.getAttribute('aria-label') ?? now?.textContent;
      });
    for (let press = 0; press < 2; press += 1) {
      await page.keyboard.press('Tab');
      expect(await focused()).toBe('Lingua: Italiano');
      await page.keyboard.press('Tab');
      expect(await focused()).toBe('Aggiungi un repository');
    }
  });

  // The last one: it closes the app.
  it('never holds the secret, which no address and no log has', async () => {
    const requests = await app.electron.evaluate(
      ({ BrowserWindow, session }) =>
        new Promise<{ url: string; authorization: string | undefined }[]>((resolve) => {
          const seen: { url: string; authorization: string | undefined }[] = [];
          session.defaultSession.webRequest.onSendHeaders(({ url, requestHeaders }) => {
            seen.push({ url, authorization: requestHeaders.Authorization });
            if (url.endsWith('/api/state')) resolve(seen);
          });
          BrowserWindow.getAllWindows()[0]?.webContents.reload();
        }),
    );
    const secret = /^Bearer (.{43})$/.exec(requests[0]?.authorization ?? '')?.[1];
    if (secret === undefined) throw new Error('No secret was seen');
    expect(requests.length).toBeGreaterThanOrEqual(4);
    for (const { url, authorization } of requests) {
      expect(url).not.toContain(secret);
      expect(authorization).toBe(`Bearer ${secret}`);
    }

    await page.getByText('Aggiungi il primo repository').waitFor();
    const served = await (await fetch(page.url())).text();
    expect(served).toContain('Monster Oven');
    expect(served).not.toContain(secret);
    expect(await page.content()).not.toContain(secret);

    const closed = app.electron.waitForEvent('close');
    await app.closeWindow();
    await closed;
    expect(app.log()).toContain('The engine listens on 127.0.0.1:');
    expect(app.log()).toContain('The engine stopped when asked');
    expect(app.log()).not.toContain(secret);
  });
});

describe('the start of the real app', () => {
  afterEach(cleanUp);

  it.each([
    ['--no-sandbox', ['--no-sandbox'], {}],
    ['ELECTRON_DISABLE_SANDBOX', [], { ELECTRON_DISABLE_SANDBOX: '1' }],
  ])('refuses to run without the sandbox, asked with %s', async (_, args, env) => {
    const folder = `--user-data-dir=${await newFolder()}`;
    const command = runCommand(electronPath(), [SHELL, folder, ...args], { env });
    expect(await command.exit).toBe(1);
    expect(command.log()).toContain('never runs without the sandbox');
    expect(command.log()).not.toContain('The engine');
  });

  it('gives the engine no variable but those of its list', async () => {
    const app = await openApp({
      engine: 'env-engine.ts',
      env: { ANTHROPIC_API_KEY: 'made-up', MADE_UP_VARIABLE: 'made-up' },
    });
    await (await app.page()).getByText('Aggiungi il primo repository').waitFor();
    expect(await app.electron.evaluate(() => process.env.MADE_UP_VARIABLE)).toBe('made-up');
    const names = /The engine has (\[.*\])\./.exec(app.log())?.[1];
    // The person who runs the tests can have set these.
    const theirs = [
      'GH_CONFIG_DIR',
      'XDG_CONFIG_HOME',
      'XDG_STATE_HOME',
      ...['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY'].flatMap((name) =>
        process.platform === 'win32' ? [name] : [name, name.toLowerCase()],
      ),
    ].filter((name) => process.env[name] !== undefined);
    expect(JSON.parse(names ?? 'null')).toEqual(
      [
        'MONSTER_OVEN_DATA',
        'MONSTER_OVEN_PAGE',
        'PATH',
        ...theirs,
        ...(process.platform === 'win32'
          ? ['APPDATA', 'LOCALAPPDATA', 'SystemRoot']
          : // Chromium sets the first by itself, to the fixed text `disabled:`.
            ['DBUS_SESSION_BUS_ADDRESS', 'HOME']),
      ].sort(),
    );
  });
});
