import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FromLead, ToLead } from '@monster-oven/core';
import { fromLead } from './from-lead.ts';
import { markOf } from './lead.ts';
import type { Given } from '../container/copies.ts';
import { createTrialBox, type IssueBox, type TrialBox } from './trial-box.ts';
import { BoxFailure, createWslc, jsonLines } from './wslc.ts';

/** A session as its container says it. */
export interface Boxed {
  readonly repository: number;
  readonly session: string;
  /** The act that started the container. */
  readonly act: string;
}

export interface Led {
  tell(what: ToLead): void;
  /** Its program ends when nobody is at the other end, and its container with it. */
  leave(): void;
  readonly ended: Promise<void>;
}

/** From where the files of a session come. */
export type Files =
  /** As GitHub gives them: the session can only read them. */
  | Buffer
  /** From the copy of an issue, with its packages: they are the session's own, with the plan. */
  | (Given & { readonly issue: string });

/** The closed environment: of the sessions, and of the trials of a repository's own checks. */
export interface Box {
  /** Whether this computer has containers. */
  canRun(): Promise<boolean>;
  isPrepared(): Promise<boolean>;
  /** Whether there is an image of another version. */
  wasPrepared(): Promise<boolean>;
  /** Whether the image was made. It can take minutes. */
  prepare(): Promise<boolean>;
  isSignedIn(): Promise<boolean>;
  /** Opens a window with Claude Code's own sign-in, and waits for its end. */
  signIn(): Promise<void>;
  /** Ends the sign-in that this program left open when it was killed, and that of nobody else. */
  endSignIn(): Promise<void>;
  /** Puts the files of a repository where the session reads them, in place of those there. */
  fill(session: string, files: Files): Promise<boolean>;
  start(what: Boxed, hear: (said: FromLead) => void): Led;
  /** Also of those that have ended and were not taken away. */
  list(): Promise<readonly Boxed[]>;
  /** Ends every process of the session. What it keeps on its volume stays. */
  end(session: string): Promise<void>;
  /** What the session has kept is deleted for good. */
  forget(session: string): Promise<void>;
  /** The same for every session whose name begins so. */
  forgetAll(begins: string): Promise<void>;
  readonly trials: TrialBox;
  /** Apart from the trials, which take away all that is theirs. */
  readonly issues: IssueBox;
  close(): void;
}

const FILES = join(import.meta.dirname, '../container');
const VERSION = /^[0-9a-f]{12}$/;
/** A change in any file of the container gives another image. */
function versionOf(folder: string): string {
  const sum = createHash('sha256');
  for (const name of readdirSync(folder).sort()) {
    if (!/\.(?:test|real)\.ts$/.test(name))
      sum
        .update(name)
        .update('\0')
        .update(readFileSync(join(folder, name)));
  }
  return sum.digest('hex').slice(0, 12);
}

const MINUTE = 60_000;

type Env = Readonly<Record<string, string>>;

/** A window of its own, which the person types in: what they type never comes here. */
function openWindow(command: readonly string[], env: Env, cwd: string): ChildProcess {
  const shell = `${env.SystemRoot ?? 'C:\\Windows'}\\System32\\cmd.exe`;
  return spawn(shell, ['/d', '/c', 'start', '"Monster Oven"', '/wait', ...command], {
    env,
    cwd,
    windowsHide: true,
    windowsVerbatimArguments: true,
    stdio: 'ignore',
  });
}

export function createBox(options: {
  readonly env: Env;
  /**
   * Not where the app was started: a program there would be taken before PATH's. Of one program
   * only: by this folder it finds what it left, and nothing of another's.
   */
  readonly cwd: string;
  /** Of every name that is given here. */
  readonly prefix?: string;
  readonly program?: string;
  readonly timeoutMs?: number;
  readonly window?: typeof openWindow;
}): Box {
  const { env, cwd, prefix = 'monster-oven', program = 'wslc', timeoutMs = MINUTE } = options;
  const { window = openWindow } = options;
  const images = `${prefix}-session`;
  const image = `${images}:${versionOf(FILES)}`;
  /** Two apps can be open, each with its data: they share the image and the sign-in alone. */
  const own = `${prefix}-${markOf(cwd).slice(0, 12)}`;
  const nameOf = (session: string) => `${own}-${session}`;
  const wslc = createWslc({ env, cwd, program, timeoutMs });

  const issues = createTrialBox({ wslc, image, prefix: own, kind: 'issue' });

  const closedRun = ['run', '--pull', 'never', '--cap-add', 'NET_ADMIN'];
  const signInVolume = ['-v', `${prefix}-sign-in:/home/node/.claude`];

  async function list(): Promise<readonly Boxed[]> {
    const all = await wslc.labels(`monster-oven=${own}`);
    return all.map((labels) => {
      const label = (name: string) =>
        new RegExp(`(?:^|,)monster-oven\\.${name}=([0-9a-f-]+)(?:,|$)`).exec(labels)?.[1] ?? '';
      const repository = Number(label('repository'));
      return { repository, session: label('session'), act: label('act') };
    });
  }

  const end = (session: string) =>
    wslc.takeAway(['remove', '--force', nameOf(session)], async () =>
      (await list()).every((one) => one.session !== session),
    );

  async function forget(session: string): Promise<void> {
    await end(session);
    const volume = nameOf(session);
    await wslc.takeAway(['volume', 'remove', volume], async () => {
      return !(await wslc.volumes()).includes(volume);
    });
  }

  /** Written before its container starts, so that a kill at any moment leaves its name. */
  const signInFile = join(cwd, 'sign-in-open');
  function openSignIn(): string | undefined {
    try {
      const name = readFileSync(signInFile, 'utf8');
      return /^[a-z-]+-sign-in-[0-9a-f-]{36}$/.test(name) ? name : undefined;
    } catch {
      return undefined;
    }
  }
  /** Its container goes on when its window is closed, and holds the sign-in's volume. */
  async function endSignIn(): Promise<void> {
    const name = openSignIn();
    if (name === undefined) return;
    await wslc.takeAway(['remove', '--force', name], async () => {
      const all = await wslc.must(['list', '--all', '--no-trunc', '--format', 'json']);
      return !all.includes(name);
    });
    rmSync(signInFile, { force: true });
  }

  return {
    async canRun() {
      try {
        return (await wslc.run(['--version'])).code === 0;
      } catch {
        return false;
      }
    },

    isPrepared: async () => (await wslc.run(['image', 'inspect', image])).code === 0,

    async wasPrepared() {
      const { code, out } = await wslc.run(['image', 'list', '--format', 'json']);
      if (code !== 0) return false;
      // One that was not made to its end has no version.
      return jsonLines<{ Repository?: string; Tag?: string }>(out).some(
        ({ Repository, Tag = '' }) => Repository === images && VERSION.test(Tag),
      );
    },

    async prepare() {
      const args = [
        'build',
        '--progress',
        'plain',
        '-t',
        image,
        '-f',
        join(FILES, 'Containerfile'),
      ];
      return (await wslc.run([...args, FILES], undefined, 20 * MINUTE)).code === 0;
    },

    async isSignedIn() {
      const said = await wslc.must([...closedRun, '--rm', ...signInVolume, image, 'signed-in']);
      // A container that could not do its work is not a person who is signed out.
      if (!['yes', 'no'].includes(said.trim())) throw new BoxFailure('refused');
      return said.trim() === 'yes';
    },

    async signIn() {
      await endSignIn();
      const name = `${prefix}-sign-in-${randomUUID()}`;
      writeFileSync(signInFile, name, { mode: 0o600, flush: true });
      // Node's own warning on a file of the image would be the first thing that the person reads.
      const quiet = ['-e', 'NODE_OPTIONS=--disable-warning=MODULE_TYPELESS_PACKAGE_JSON'];
      const command = [
        ...[program, ...closedRun, '--rm', '-it', '--name', name, ...quiet],
        ...[...signInVolume, image, 'sign-in'],
      ];
      await new Promise<void>((resolve, reject) => {
        const child = window(command, env, cwd);
        child.on('error', () => {
          reject(new BoxFailure('not started'));
        });
        child.on('exit', () => {
          resolve();
        });
      });
      await endSignIn();
    },
    endSignIn,

    async fill(session, files) {
      if (!Buffer.isBuffer(files)) {
        const { issue, ...given } = files;
        return issues.hand(issue, session, given);
      }
      // Of a start that failed nothing is left, so the session can have the same id again.
      // Root's own, so the session can only read them. Without links, which could point outside.
      const script = [
        'rm -rf /work/repository /work/said',
        'mkdir -p /work/repository',
        'tar -xz --strip-components=1 --no-same-owner --no-same-permissions -C /work/repository',
        'find /work/repository -type l -delete',
      ].join(' && ');
      const { code } = await wslc.run(
        [
          ...['run', '--pull', 'never', '--rm', '-i', '--network', 'none'],
          ...['-v', `${nameOf(session)}:/work`, '--entrypoint', '/bin/sh', image, '-c', script],
        ],
        files,
        5 * MINUTE,
      );
      return code === 0;
    },

    start({ repository, session, act }, hear) {
      const labels = {
        '': own,
        '.repository': String(repository),
        '.session': session,
        '.act': act,
      };
      const child = wslc.start([
        ...[...closedRun, '-i', '--name', nameOf(session), '--memory', '4G', '--cpus', '2'],
        ...Object.entries(labels).flatMap(([name, value]) => [
          '-l',
          `monster-oven${name}=${value}`,
        ]),
        ...[...signInVolume, '-v', `${nameOf(session)}:/work`, image, 'session'],
      ]);
      child.stdout?.on('data', fromLead(hear));
      // Or it would wait for who reads it.
      child.stderr?.resume();
      const ended = new Promise<void>((resolve) => {
        child.on('close', () => {
          resolve();
        });
        child.on('error', () => {
          resolve();
        });
      });
      return {
        tell: (what) => child.stdin?.write(`${JSON.stringify(what)}\n`),
        leave: () => child.stdin?.end(),
        ended,
      };
    },

    list,
    end,
    forget,
    async forgetAll(begins) {
      // The copies of the trials and of the issues have the same prefix: only whole names of
      // sessions, by a whole beginning.
      if (!/^(?:[0-9a-f]+-){4}$/.test(begins)) return;
      const names = (await wslc.volumes()).flatMap((volume) =>
        volume.startsWith(nameOf(begins)) ? [volume.slice(nameOf('').length)] : [],
      );
      for (const session of names) await forget(session);
    },

    trials: createTrialBox({ wslc, image, prefix: own }),
    issues,
    close() {
      // Nobody waits for the end of a window's container: if it fails, the next start does it.
      const name = openSignIn();
      wslc.close(name === undefined ? undefined : ['remove', '--force', name]);
    },
  };
}
