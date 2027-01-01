import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FromLead, ToLead } from '@monster-oven/core';
import { fromLead } from './from-lead.ts';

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

/** The closed environment of the sessions, and the one place that starts `wslc`. */
export interface Box {
  /** Whether this computer has containers. */
  canRun(): Promise<boolean>;
  isPrepared(): Promise<boolean>;
  /** Whether the image was made. It can take minutes. */
  prepare(): Promise<boolean>;
  isSignedIn(): Promise<boolean>;
  /** Opens a window with Claude Code's own sign-in, and waits for its end. */
  signIn(): Promise<void>;
  /** Puts the files of a repository where the session reads them, in place of those there. */
  fill(session: string, archive: Buffer): Promise<boolean>;
  start(what: Boxed, hear: (said: FromLead) => void): Led;
  /** Also of those that have ended and were not taken away. */
  list(): Promise<readonly Boxed[]>;
  /** Ends every process of the session. What it keeps on its volume stays. */
  end(session: string): Promise<void>;
  /** What the session has kept is deleted for good. */
  forget(session: string): Promise<void>;
  close(): void;
}

export class BoxFailure extends Error {}

interface Ran {
  readonly code: number | null;
  readonly out: string;
  readonly err: string;
}

const FILES = join(import.meta.dirname, '../container');
/** `wslc` speaks UTF-16 when it is not in a window. */
const words = (parts: readonly Buffer[]) => Buffer.concat(parts).toString().replaceAll('\0', '');

/** A change in any file of the container gives another image. */
function versionOf(folder: string): string {
  const sum = createHash('sha256');
  for (const name of readdirSync(folder).sort()) {
    if (!name.endsWith('.test.ts'))
      sum
        .update(name)
        .update('\0')
        .update(readFileSync(join(folder, name)));
  }
  return sum.digest('hex').slice(0, 12);
}

const MINUTE = 60_000;

export function createBox(options: {
  readonly env: Readonly<Record<string, string>>;
  /** Not where the app was started: a program there would be taken before PATH's. */
  readonly cwd: string;
  /** Of every name that is given here. */
  readonly prefix?: string;
  readonly program?: string;
  readonly timeoutMs?: number;
}): Box {
  const { env, cwd, prefix = 'monster-oven', program = 'wslc', timeoutMs = MINUTE } = options;
  const image = `${prefix}-session:${versionOf(FILES)}`;
  const nameOf = (session: string) => `${prefix}-${session}`;
  const running = new Set<ChildProcess>();
  let closed = false;

  function start(args: readonly string[]): ChildProcess {
    if (closed) throw new BoxFailure('closed');
    const child = spawn(program, args, { env, cwd, windowsHide: true });
    running.add(child);
    child.on('close', () => running.delete(child));
    child.on('error', () => running.delete(child));
    // It can end before it has read all: its exit says why.
    child.stdin.on('error', () => undefined);
    return child;
  }

  /** It always answers, or throws. What `wslc` says can hold a path: it never reaches the log. */
  function run(args: readonly string[], input?: Buffer, limitMs = timeoutMs): Promise<Ran> {
    return new Promise((resolve, reject) => {
      const child = start(args);
      const out: Buffer[] = [];
      const err: Buffer[] = [];
      child.stdout?.on('data', (part: Buffer) => out.push(part));
      child.stderr?.on('data', (part: Buffer) => err.push(part));
      const late = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new BoxFailure('no answer'));
      }, limitMs);
      child.on('error', () => {
        clearTimeout(late);
        reject(new BoxFailure('not started'));
      });
      child.on('close', (code) => {
        clearTimeout(late);
        resolve({ code, out: words(out), err: words(err) });
      });
      child.stdin?.end(input);
    });
  }

  async function must(args: readonly string[], input?: Buffer): Promise<string> {
    const { code, out } = await run(args, input);
    if (code !== 0) throw new BoxFailure('refused');
    return out;
  }

  const closedRun = ['run', '--pull', 'never', '--cap-add', 'NET_ADMIN'];
  const signInVolume = ['-v', `${prefix}-sign-in:/home/node/.claude`];

  async function list(): Promise<readonly Boxed[]> {
    const out = await must([
      ...['list', '--all', '--no-trunc', '--format', 'json'],
      ...['--filter', `label=monster-oven=${prefix}`],
    ]);
    return out.split(/\r?\n/).flatMap((line) => {
      if (!line.startsWith('{')) return [];
      const { Labels = '' } = JSON.parse(line) as { Labels?: string };
      const label = (name: string) =>
        new RegExp(`(?:^|,)monster-oven\\.${name}=([0-9a-f-]+)(?:,|$)`).exec(Labels)?.[1] ?? '';
      const repository = Number(label('repository'));
      return [{ repository, session: label('session'), act: label('act') }];
    });
  }

  /** Taking away what is not there is no failure: it is asked for what is there instead. */
  async function takeAway(args: readonly string[], isGone: () => Promise<boolean>): Promise<void> {
    const { code } = await run(args);
    if (code !== 0 && !(await isGone())) throw new BoxFailure('refused');
  }

  const end = (session: string) =>
    takeAway(['remove', '--force', nameOf(session)], async () =>
      (await list()).every((one) => one.session !== session),
    );

  return {
    async canRun() {
      try {
        return (await run(['--version'])).code === 0;
      } catch {
        return false;
      }
    },

    isPrepared: async () => (await run(['image', 'inspect', image])).code === 0,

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
      return (await run([...args, FILES], undefined, 20 * MINUTE)).code === 0;
    },

    async isSignedIn() {
      const said = await must([...closedRun, '--rm', ...signInVolume, image, 'signed-in']);
      // A container that could not do its work is not a person who is signed out.
      if (!['yes', 'no'].includes(said.trim())) throw new BoxFailure('refused');
      return said.trim() === 'yes';
    },

    signIn: () =>
      new Promise((resolve, reject) => {
        // A window of its own, which the person types in: what they type never comes here.
        const command = [program, ...closedRun, '--rm', '-it', ...signInVolume, image, 'sign-in'];
        const shell = `${env.SystemRoot ?? 'C:\\Windows'}\\System32\\cmd.exe`;
        const child = spawn(shell, ['/d', '/c', 'start', '"Monster Oven"', '/wait', ...command], {
          env,
          cwd,
          windowsHide: true,
          windowsVerbatimArguments: true,
          stdio: 'ignore',
        });
        child.on('error', () => {
          reject(new BoxFailure('not started'));
        });
        child.on('exit', () => {
          resolve();
        });
      }),

    async fill(session, archive) {
      // Of a start that failed nothing is left, so the session can have the same id again.
      // Root's own, so the session can only read them. Without links, which could point outside.
      const script = [
        'rm -rf /work/repository /work/said',
        'mkdir -p /work/repository',
        'tar -xz --strip-components=1 --no-same-owner --no-same-permissions -C /work/repository',
        'find /work/repository -type l -delete',
      ].join(' && ');
      const { code } = await run(
        [
          ...['run', '--pull', 'never', '--rm', '-i', '--network', 'none'],
          ...['-v', `${nameOf(session)}:/work`, '--entrypoint', '/bin/sh', image, '-c', script],
        ],
        archive,
        5 * MINUTE,
      );
      return code === 0;
    },

    start({ repository, session, act }, hear) {
      const labels = {
        '': prefix,
        '.repository': String(repository),
        '.session': session,
        '.act': act,
      };
      const child = start([
        ...[...closedRun, '-i', '--name', nameOf(session), '--memory', '2G', '--cpus', '2'],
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
    async forget(session) {
      await end(session);
      const volume = nameOf(session);
      await takeAway(['volume', 'remove', volume], async () => {
        const all = await must(['volume', 'list', '--format', 'json']);
        return !all.includes(volume);
      });
    },

    close() {
      closed = true;
      // With nobody at the other end each container ends by itself.
      for (const child of running) child.kill('SIGKILL');
    },
  };
}
