import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FromLead, ToLead } from '@monster-oven/core';
import { fromLead } from './from-lead.ts';
import { createTrialBox, type IssueBox, type TrialBox } from './trial-box.ts';
import { BoxFailure, createWslc } from './wslc.ts';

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
  | { readonly issue: string; readonly plan: { readonly name: string; readonly text: string } };

/** The closed environment: of the sessions, and of the trials of a repository's own checks. */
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
  fill(session: string, files: Files): Promise<boolean>;
  start(what: Boxed, hear: (said: FromLead) => void): Led;
  /** Also of those that have ended and were not taken away. */
  list(): Promise<readonly Boxed[]>;
  /** Ends every process of the session. What it keeps on its volume stays. */
  end(session: string): Promise<void>;
  /** What the session has kept is deleted for good. */
  forget(session: string): Promise<void>;
  readonly trials: TrialBox;
  /** Apart from the trials, which take away all that is theirs. */
  readonly issues: IssueBox;
  close(): void;
}

const FILES = join(import.meta.dirname, '../container');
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
  const wslc = createWslc({ env, cwd, program, timeoutMs });

  const closedRun = ['run', '--pull', 'never', '--cap-add', 'NET_ADMIN'];
  const signInVolume = ['-v', `${prefix}-sign-in:/home/node/.claude`];

  async function list(): Promise<readonly Boxed[]> {
    const all = await wslc.labels(`monster-oven=${prefix}`);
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

  return {
    async canRun() {
      try {
        return (await wslc.run(['--version'])).code === 0;
      } catch {
        return false;
      }
    },

    isPrepared: async () => (await wslc.run(['image', 'inspect', image])).code === 0,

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

    async fill(session, files) {
      if (!Buffer.isBuffer(files)) {
        const { issue, plan } = files;
        const args = [
          ...['run', '--pull', 'never', '--rm', '-i', '--network', 'none'],
          ...['-v', `${prefix}-issue-${issue}:/work`, '-v', `${nameOf(session)}:/mine`],
          ...['--entrypoint', 'node', image, '/opt/monster-oven/copies.ts', 'hand', plan.name],
        ];
        return (await wslc.run(args, Buffer.from(plan.text), 5 * MINUTE)).code === 0;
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
        '': prefix,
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
    async forget(session) {
      await end(session);
      const volume = nameOf(session);
      await wslc.takeAway(['volume', 'remove', volume], async () => {
        return !(await wslc.volumes()).includes(volume);
      });
    },

    trials: createTrialBox({ wslc, image, prefix }),
    issues: createTrialBox({ wslc, image, prefix, kind: 'issue' }),
    close: wslc.close,
  };
}
