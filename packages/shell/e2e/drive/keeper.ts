// Keeps one real app open on made-up data, and does one act at a time, asked with `act.ts`.
// `drive.ts` starts it, and goes away once it is ready.
import { mkdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { isDeepStrictEqual, stripVTControlCharacters } from 'node:util';
import { text } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import type { Page } from 'playwright-core';
import { watch } from '../failures.ts';
import { cleanUp, NARROW, newFolder, openApp, pageOf, WIDE, type OpenedApp } from '../open-app.ts';
import { pressWhereDrawn, until, type Role } from '../press.ts';
import { endThem, leftAfter } from '../processes.ts';
import { beginRun } from '../run.ts';
import {
  prepareClaude,
  type Closed,
  type Created,
  type Scenario,
  type StandIn,
} from '../stand-in/make.ts';
import { ACTS, type Answer, type Told } from './address.ts';
import { gitHub, INTERVIEW } from './world.ts';

/** One that was forgotten would keep the others waiting. */
const FORGOTTEN = 10 * 60_000;
const PICTURES = join(import.meta.dirname, 'pictures');
const AWAY: Readonly<Record<string, Scenario>> = {
  away: { '*': { exit: 1, stderr: 'made up' } },
  refused: { '*': { exit: 4 } },
  slow: { '*': { never: true } },
  back: {},
};

/** To the one that started it, while it is there. */
const tell = (told: Told) =>
  new Promise((done) => {
    process.send?.(told, done);
  });
// Nobody waits for it any more, and it would open an app by itself.
const given = () => process.exit(1);
process.once('disconnect', given);
const endRun = await beginRun(() => {
  void tell({ is: 'waiting' });
});
await rm(PICTURES, { recursive: true, force: true });
await mkdir(PICTURES);
const userData = await newFolder();
const standIn = await newFolder();
const AT_WORK: Closed = { trialMs: 1_500, forEach: true };
const claude = await prepareClaude(await newFolder(), userData, INTERVIEW, AT_WORK);

let app: OpenedApp | undefined;
/** Also while the app is closed: what it created is there when it opens again. */
let github: StandIn | undefined;
let logged: readonly string[] = [];
let size = WIDE;
let changed: Scenario = {};
let rewritten: readonly Created[] = [];
let told = gitHub([], [], []);
let pictures = 0;

async function open(): Promise<void> {
  app = await openApp({
    ...{ userData, standIn, language: 'none', github: told },
    // Only the test of this program names one.
    ...(process.env.TEST_ENGINE !== undefined && { engine: process.env.TEST_ENGINE }),
  });
  ({ github } = app);
  ({ logged } = watch(app.electron));
  const first = await pageOf(app, size);
  // A name that is not there is said soon: others wait for their turn.
  first.setDefaultTimeout(5_000);
  // The page is empty until the engine answers it. Or the page says that no engine started.
  await first.locator('#root').filter({ hasText: /\S/ }).waitFor({ timeout: 60_000 });
}
function opened(): OpenedApp {
  if (!app) throw new Error('The app is closed. Open it again with: open');
  return app;
}
const page = (): Promise<Page> => opened().page();

/** What was created is there the next time that the app reads GitHub. */
async function tellGitHub(): Promise<void> {
  const standing = github;
  if (!standing) return;
  // Again, when the made-up `gh` is using the same files.
  await until(async () => {
    const made = gitHub(await standing.created(), rewritten, await standing.merged());
    const now = { ...made, ...changed };
    if (!isDeepStrictEqual(now, told)) await standing.says(now);
    told = now;
    return true;
  }, 'The made-up GitHub could not be told');
}

const PART = 'part:';
const named = (name: string) =>
  name.startsWith(PART) ? new RegExp(name.slice(PART.length).replace(/[^\w\s]/g, '\\$&')) : name;

type Act = (...words: string[]) => Promise<string | undefined>;
const nothing = undefined;
const acts: Readonly<Record<string, { readonly words?: string; readonly act: Act }>> = {
  look: { act: async () => (await page()).locator('body').ariaSnapshot() },
  picture: {
    words: '[whole]',
    act: async (what) => {
      const path = join(PICTURES, `${String((pictures += 1))}.png`);
      await (await page()).screenshot({ path, fullPage: what === 'whole' });
      return path;
    },
  },
  press: {
    words: '<role> <whole name, or part:some of it>',
    act: async (role, name = '') => {
      await pressWhereDrawn(await page(), role as Role, named(name));
      return nothing;
    },
  },
  twice: {
    words: '<role> <whole name, or part:some of it>',
    act: async (role, name = '') => {
      const at = await pressWhereDrawn(await page(), role as Role, named(name));
      await (await page()).mouse.click(at.x, at.y);
      return nothing;
    },
  },
  at: {
    words: '<x> <y>',
    act: async (x, y) => {
      await (await page()).mouse.click(Number(x), Number(y));
      return nothing;
    },
  },
  type: {
    words: '<text>',
    act: async (typed = '') => {
      await (await page()).keyboard.type(typed);
      return nothing;
    },
  },
  paste: {
    words: '<text> [times]',
    act: async (pasted = '', times = '1') => {
      await (await page()).keyboard.insertText(pasted.repeat(Number(times)));
      return nothing;
    },
  },
  key: {
    words: '<key, as Tab or Shift+Tab>',
    act: async (key = '') => {
      await (await page()).keyboard.press(key);
      return nothing;
    },
  },
  focus: {
    act: async () =>
      (await page()).evaluate(() => {
        const one = document.activeElement;
        return `${one?.getAttribute('role') ?? one?.tagName ?? ''} "${one?.getAttribute('aria-label') ?? one?.textContent.slice(0, 80) ?? ''}"`;
      }),
  },
  size: {
    words: 'wide | narrow',
    act: async (to) => {
      size = to === 'narrow' ? NARROW : WIDE;
      await (await page()).setViewportSize(size);
      return nothing;
    },
  },
  theme: {
    words: 'light | dark',
    act: async (to) => {
      await (await page()).emulateMedia({ colorScheme: to === 'light' ? 'light' : 'dark' });
      return nothing;
    },
  },
  wait: {
    words: '<text that will be on the page> | <seconds>',
    act: async (what = '') => {
      if (Number(what) > 0) await wait(Math.min(Number(what), 90) * 1_000);
      else {
        const shown = (await page()).getByText(what).first();
        // GitHub goes on meanwhile: a release that began comes to its end.
        const going = setInterval(() => void tellGitHub().catch(() => undefined), 2_000);
        await shown.waitFor({ timeout: 90_000 }).finally(() => {
          clearInterval(going);
        });
      }
      return nothing;
    },
  },
  close: {
    act: async () => {
      const closing = opened();
      const tree = await closing.processTree();
      await closing.closeWindow();
      // On a busy computer Electron was seen to take 14 s, with its engine already ended.
      const left = await leftAfter(tree);
      app = undefined;
      await endThem(left);
      if (left.length > 0) throw new Error(`${String(left.length)} of its programs did not end`);
      return nothing;
    },
  },
  kill: {
    act: async () => {
      await endThem(await opened().processTree());
      app = undefined;
      return nothing;
    },
  },
  open: {
    act: async () => {
      if (app) throw new Error('It is open. First: close, or kill');
      await open();
      return nothing;
    },
  },
  github: {
    words: 'away | refused | slow | back | <replies in JSON, by the names of stand-in/make.ts>',
    act: async (what = '') => {
      changed = AWAY[what] ?? { ...changed, ...(JSON.parse(what) as Scenario) };
      await tellGitHub();
      return nothing;
    },
  },
  issue: {
    words: '<number> <title> <text>: written again on GitHub, in acme/seed-swap',
    act: async (number, title = '', body = '') => {
      rewritten = [{ number: Number(number), title, body }, ...rewritten];
      await tellGitHub();
      return nothing;
    },
  },
  claude: {
    words: '<Closed of stand-in/make.ts in JSON, as {"signedIn":false}>',
    act: async (says = '{}') => {
      await claude.says({ ...AT_WORK, ...(JSON.parse(says) as Closed) });
      return nothing;
    },
  },
  sent: {
    act: async () =>
      [
        ...(await opened().github.calls())
          .filter(({ args }) => args.includes('--method'))
          .map(({ args, input = '' }) => `To GitHub: ${args.at(-1) ?? ''} ${input}`),
        ...(await claude.heard()).map((heard) => `To Claude: ${heard}`),
      ].join('\n') || 'Nothing',
  },
  log: { act: () => Promise.resolve(`${opened().log()}\n${logged.join('\n')}`) },
  end: { act: () => Promise.resolve(nothing) },
};
const usage = Object.entries(acts)
  .map(([name, { words = '' }]) => `  ${name} ${words}`.trimEnd())
  .join('\n');

async function answerTo([name = '', ...words]: readonly string[]): Promise<Answer> {
  try {
    const found = Object.hasOwn(acts, name) ? acts[name] : undefined;
    if (!found) throw new Error(`No act "${name}". There are:\n${usage}`);
    await tellGitHub();
    return { failed: false, says: (await found.act(...words)) ?? 'Done' };
  } catch (error) {
    return { failed: true, says: stripVTControlCharacters(String(error)) };
  }
}

async function end(): Promise<void> {
  try {
    await cleanUp();
  } finally {
    await endRun();
  }
  // Last: another program can be showing one. The next start takes away what is left.
  await rm(PICTURES, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
const forget = () =>
  setTimeout(() => {
    void end().finally(() => process.exit(1));
  }, FORGOTTEN);

const stop = () => void end().finally(() => process.exit(1));
process.once('SIGINT', stop).once('SIGTERM', stop);
process.off('disconnect', given).once('disconnect', stop);
await open().catch(async (error: unknown) => {
  await end();
  await tell({ is: 'failed', why: String(error) });
  process.exit(1);
});
let forgotten = forget();
let last = Promise.resolve();
createServer((request, response) => {
  last = last.then(async () => {
    clearTimeout(forgotten);
    const words = JSON.parse(await text(request)) as string[];
    const answer = await answerTo(words);
    const over = words[0] === 'end';
    const left = over ? await end().catch(String) : undefined;
    response.end(JSON.stringify(left ? { failed: true, says: left } : answer), () => {
      if (over) process.exit(0);
    });
    forgotten = forget();
  });
}).listen(ACTS, () => {
  process.off('disconnect', stop);
  void tell({ is: 'ready', usage });
});
