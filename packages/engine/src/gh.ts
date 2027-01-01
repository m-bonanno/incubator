import { spawn } from 'node:child_process';
import type { FailureKind } from '@monster-oven/core';
import type { Call } from './calls.ts';

export interface Answer {
  readonly status: number;
  readonly headers: ReadonlyMap<string, string>;
  readonly body: unknown;
}

export interface Gh {
  ask(call: Call): Promise<Answer>;
  /** What GitHub gives as a file. The signal ends it half way. */
  fetch(call: Call, signal?: AbortSignal): Promise<Buffer | 'too large'>;
  close(): void;
}

/** `until`, for a limit: when GitHub can be asked again, in milliseconds. */
export class GhFailure extends Error {
  readonly kind: FailureKind;
  readonly until?: number;

  constructor(kind: FailureKind, until?: number) {
    super(kind);
    // Not a property: what is known of a failure is its kind and its time.
    Object.defineProperty(this, 'name', { value: 'GhFailure' });
    this.kind = kind;
    if (until !== undefined) this.until = until;
  }
}

interface Ended {
  readonly code: number | null;
  readonly stdout: Buffer;
  readonly stderr: string;
}

function waitedUntil(headers: ReadonlyMap<string, string>): number {
  const after = Number(headers.get('retry-after') ?? Number.NaN);
  const reset = Number(headers.get('x-ratelimit-reset') ?? Number.NaN);
  const times = [
    ...(headers.get('x-ratelimit-remaining') === '0' ? [reset * 1000] : []),
    Date.now() + after * 1000,
  ].filter((time) => Number.isFinite(time));
  return times.length > 0 ? Math.max(...times) : Date.now() + 60_000;
}

function parsed(text: string): { readonly body: unknown } | undefined {
  try {
    return { body: JSON.parse(text) };
  } catch {
    return undefined;
  }
}

interface Said {
  readonly message?: unknown;
  readonly errors?: unknown;
}

function saysLimit(status: number, headers: ReadonlyMap<string, string>, body: unknown): boolean {
  const { message, errors } = (body ?? {}) as Said;
  if (status === 403 || status === 429) {
    return (
      headers.get('x-ratelimit-remaining') === '0' ||
      headers.has('retry-after') ||
      (typeof message === 'string' && /rate limit/i.test(message))
    );
  }
  // GraphQL can tell a limit with a 200: only its errors say so.
  if (!Array.isArray(errors) || errors.length === 0) return false;
  return (
    headers.has('retry-after') ||
    (errors as (Said & { type?: unknown })[]).some(
      (error) => error.type === 'RATE_LIMITED' || /rate limit/i.test(String(error.message)),
    )
  );
}

/** The words of `gh` are looked at, never kept: they can hold a proxy's address and password. */
function whyNoAnswer({ code, stderr }: Ended, platform: NodeJS.Platform): FailureKind {
  if (code === 0) return 'unexpected';
  if (code === 127 && platform !== 'win32') return 'missing';
  return /^failed to create root command/m.test(stderr) ? 'bad configuration' : 'no network';
}

/** A session is not given more than this to read. */
const MOST_BYTES = 300 * 1024 * 1024;
const FETCH_MS = 5 * 60_000;

/** GitHub answered when the first line is that of HTTP, whatever the exit code. */
function read(ended: Ended, platform: NodeJS.Platform): Answer {
  if (ended.code === 4) throw new GhFailure('signed out');
  const stdout = ended.stdout.toString();
  const [, first] = /^HTTP\/\S+ (\d{3})/.exec(stdout) ?? [];
  if (first === undefined) throw new GhFailure(whyNoAnswer(ended, platform));
  const status = Number(first);
  if (status === 401) throw new GhFailure('refused');

  const [head = '', ...rest] = stdout.split(/\r?\n\r?\n/);
  const headers = new Map(
    head
      .split(/\r?\n/)
      .slice(1)
      .map((line) => {
        const colon = line.indexOf(':');
        return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()] as const;
      }),
  );
  const json = parsed(rest.join('\n\n'));
  if (saysLimit(status, headers, json?.body)) throw new GhFailure('limit', waitedUntil(headers));
  if (!json || status >= 500) throw new GhFailure('unexpected');
  return { status, headers, body: json.body };
}

/** The same, for an answer that is not text when it is good. */
function readFile(
  ended: Ended,
  platform: NodeJS.Platform,
  mostBytes: number,
): Buffer | 'too large' {
  if (ended.stdout.length > mostBytes) return 'too large';
  const head = ended.stdout.subarray(0, 64 * 1024);
  const [, status] = /^HTTP\/\S+ (\d{3})/.exec(head.toString('latin1')) ?? [];
  if (status === '404') throw new GhFailure('not found');
  if (status !== '200') {
    read(ended, platform);
    throw new GhFailure('unexpected');
  }
  const end = head.indexOf('\r\n\r\n');
  // Cut half way, it ends with an error.
  if (end === -1 || ended.code !== 0) throw new GhFailure('unexpected');
  return ended.stdout.subarray(end + 4);
}

/** The one place that starts `gh`. */
export function createGh(options: {
  readonly env: Readonly<Record<string, string>>;
  /** Not where the app was started: on Windows a `gh.exe` there would be taken before PATH's. */
  readonly cwd: string;
  readonly platform: NodeJS.Platform;
  readonly timeoutMs?: number;
  readonly mostBytes?: number;
}): Gh {
  const { env, cwd, platform, timeoutMs = 30_000, mostBytes = MOST_BYTES } = options;
  const running = new Set<() => void>();
  let closed = false;
  // A function, so that each wait is followed by a fresh look.
  const isClosed = () => closed;

  // Off Windows a child outlives a parent that is killed: setpriv has the system end it.
  const start = (call: Call) =>
    spawn(
      platform === 'win32' ? 'gh' : 'setpriv',
      platform === 'win32' ? call.args : ['--pdeathsig', 'KILL', '--', 'gh', ...call.args],
      {
        env,
        cwd,
        windowsHide: true,
        stdio: [call.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      },
    );

  function run(call: Call, limitMs = timeoutMs, signal?: AbortSignal): Promise<Ended> {
    return new Promise((resolve, reject) => {
      const child = start(call);
      const out: Buffer[] = [];
      const err: Buffer[] = [];
      let length = 0;
      child.stdout?.on('data', (part: Buffer) => {
        out.push(part);
        length += part.length;
        if (length > mostBytes) child.stdout?.destroy();
      });
      child.stderr?.on('data', (part: Buffer) => err.push(part));

      const settle = () => {
        clearTimeout(late);
        running.delete(end);
        signal?.removeEventListener('abort', end);
      };
      const kill = (kind: FailureKind) => {
        settle();
        child.kill('SIGKILL');
        reject(new GhFailure(kind));
      };
      const end = () => {
        kill('unexpected');
      };
      const late = setTimeout(kill, limitMs, 'no answer');
      running.add(end);
      signal?.addEventListener('abort', end);
      if (signal?.aborted) end();

      child.on('error', (error: NodeJS.ErrnoException) => {
        settle();
        const missing = error.code === 'ENOENT' && platform === 'win32';
        reject(new GhFailure(missing ? 'missing' : 'unexpected'));
      });
      child.on('close', (code) => {
        settle();
        resolve({
          code,
          stdout: Buffer.concat(out),
          stderr: Buffer.concat(err).toString(),
        });
      });
      // It can end before it has read the query: its exit says why.
      child.stdin?.on('error', () => undefined);
      child.stdin?.end(call.input);
    });
  }

  async function asked<T>({ name }: Call, answer: () => Promise<T>): Promise<T> {
    if (isClosed()) throw new GhFailure('unexpected');
    try {
      return await answer();
    } catch (error) {
      // Not every refusal to start is an event of the child: some are thrown at once.
      const failure = error instanceof GhFailure ? error : new GhFailure('unexpected');
      if (!isClosed()) console.warn(`GitHub was not read: ${name}, ${failure.kind}`);
      throw failure;
    }
  }

  return {
    ask: (call) => asked(call, async () => read(await run(call), platform)),
    fetch: (call, signal) =>
      asked(call, async () => readFile(await run(call, FETCH_MS, signal), platform, mostBytes)),
    close() {
      closed = true;
      for (const end of [...running]) end();
    },
  };
}
