import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Call } from './calls.ts';
import { createGh, GhFailure } from './gh.ts';

const spawn = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ spawn }));

class PretendChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly stdin = new PassThrough();
  readonly kill = vi.fn(() => true);

  ends(code: number, stdout: string | Buffer[] = '', stderr = ''): void {
    for (const part of typeof stdout === 'string' ? [stdout] : stdout) this.stdout.write(part);
    this.stderr.write(stderr);
    setImmediate(() => this.emit('close', code));
  }
}

const NOW = Date.parse('2026-12-31T12:00:00Z');
const read: Call = { name: 'made-up read', args: ['api', 'made-up/address'] };
const query: Call = { name: 'made-up query', args: ['api', 'graphql'], input: '{"query":"é"}' };
const env = { PATH: '/made-up', HTTPS_PROXY: 'http://person:pass-word@127.0.0.1:9' };

const http = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  [
    `HTTP/2.0 ${String(status)} Made Up`,
    ...Object.entries({ 'Content-Type': 'application/json', ...headers }).map(
      ([name, value]) => `${name}: ${value}`,
    ),
    '',
    typeof body === 'string' ? body : JSON.stringify(body),
  ].join('\r\n');

let child: PretendChild;
let log: MockInstance<typeof console.warn>;

const make = (platform: NodeJS.Platform = 'win32') =>
  createGh({ env, cwd: '/made-up/data', platform, timeoutMs: 1_000 });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  child = new PretendChild();
  spawn.mockReset().mockImplementation(() => child);
  log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('how gh is started', () => {
  it('is itself on Windows, in the folder given, with only the variables given', async () => {
    const asked = make('win32').ask(read);
    child.ends(0, http(200, []));
    await asked;
    expect(spawn.mock.calls).toEqual([
      [
        'gh',
        read.args,
        { env, cwd: '/made-up/data', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
      ],
    ]);
  });

  it('ends with the engine elsewhere, through setpriv', async () => {
    const asked = make('linux').ask(read);
    child.ends(0, http(200, []));
    await asked;
    expect(spawn.mock.calls[0]?.slice(0, 2)).toEqual([
      'setpriv',
      ['--pdeathsig', 'KILL', '--', 'gh', ...read.args],
    ]);
  });

  it('gets a query on its standard input', async () => {
    const written: Buffer[] = [];
    child.stdin.on('data', (part: Buffer) => written.push(part));
    const asked = make().ask(query);
    child.ends(0, http(200, {}));
    await asked;
    expect(Buffer.concat(written).toString()).toBe(query.input);
  });

  it('is not hurt by an input that it does not read', async () => {
    const asked = make().ask(query);
    child.stdin.emit('error', new Error('made up: EPIPE'));
    child.ends(4);
    await expect(asked).rejects.toMatchObject({ kind: 'signed out' });
  });
});

describe('an answer of GitHub', () => {
  it('has its status, its headers in small letters and its body', async () => {
    const asked = make().ask(read);
    child.ends(0, http(200, { a: 'made up' }, { 'X-RateLimit-Remaining': '4999' }));
    const answer = await asked;
    expect(answer.status).toBe(200);
    expect(answer.headers.get('x-ratelimit-remaining')).toBe('4999');
    expect(answer.body).toEqual({ a: 'made up' });
    expect(log).not.toHaveBeenCalled();
  });

  it('is read whole when it comes in pieces, with a letter cut in two', async () => {
    const bytes = Buffer.from(http(200, { title: 'perché è così' }));
    const cut = bytes.indexOf(Buffer.from('é')) + 1;
    const asked = make().ask(read);
    child.ends(0, [bytes.subarray(0, 5), bytes.subarray(5, cut), bytes.subarray(cut)]);
    expect((await asked).body).toEqual({ title: 'perché è così' });
  });

  it.each([
    [404, { message: 'Not Found' }],
    [403, { message: 'Upgrade to GitHub Pro or make this repository public' }],
    [422, { message: 'made up' }],
  ])('is one also with the status %i, though gh exits with 1', async (status, body) => {
    const asked = make().ask(read);
    child.ends(1, http(status, body), 'gh: made up');
    expect(await asked).toMatchObject({ status, body });
  });

  it('is one also when a query finds nothing', async () => {
    const body = { data: { node: null }, errors: [{ type: 'NOT_FOUND', path: ['node'] }] };
    const asked = make().ask(query);
    child.ends(1, http(200, body), 'gh: Could not resolve to a node');
    expect(await asked).toMatchObject({ status: 200, body });
  });

  it('is told from its headers when these end their lines without a return', async () => {
    const asked = make().ask(read);
    child.ends(0, http(200, { a: 1 }).replaceAll('\r\n', '\n'));
    expect((await asked).body).toEqual({ a: 1 });
  });
});

describe('a failure', () => {
  const reset = NOW / 1000 + 900;
  const spent = { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(reset) };
  const left = { 'X-RateLimit-Remaining': '4000', 'X-RateLimit-Reset': String(reset) };
  const secondary = { message: 'You have exceeded a secondary rate limit. Please wait' };
  const limited = { errors: [{ type: 'RATE_LIMITED', message: 'made up' }] };

  it.each<[string, string, number | undefined, number, string, string]>([
    ['is signed out', 'signed out', undefined, 4, '', 'To get started: gh auth login'],
    ['is refused', 'refused', undefined, 1, http(401, { message: 'Bad credentials' }), ''],
    [
      'cannot read its configuration',
      'bad configuration',
      undefined,
      1,
      '',
      'made-up first line\nfailed to create root command: made up',
    ],
    ['has no network', 'no network', undefined, 1, '', 'error connecting to api.github.com'],
    [
      'only names the configuration inside a line',
      'no network',
      undefined,
      1,
      '',
      'proxy said: failed to create root command',
    ],
    ['has no points left', 'limit', reset * 1000, 1, http(403, { message: 'made up' }, spent), ''],
    ['has none left, with 429', 'limit', reset * 1000, 1, http(429, 'not JSON', spent), ''],
    [
      'is asked to wait',
      'limit',
      NOW + 30_000,
      1,
      http(403, { message: 'made up' }, { ...left, 'Retry-After': '30' }),
      '',
    ],
    ['is told of a limit in words', 'limit', NOW + 60_000, 1, http(403, secondary, left), ''],
    ['spent its GraphQL points', 'limit', reset * 1000, 1, http(200, limited, spent), ''],
    ['is limited by GraphQL alone', 'limit', NOW + 60_000, 1, http(200, limited), ''],
    [
      'is slowed by GraphQL',
      'limit',
      NOW + 60_000,
      1,
      http(200, { errors: [secondary] }, left),
      '',
    ],
    [
      'is asked by GraphQL to wait',
      'limit',
      NOW + 30_000,
      1,
      http(200, { errors: [{ message: 'made up' }] }, { ...left, 'Retry-After': '30' }),
      '',
    ],
    ['meets a server in trouble', 'unexpected', undefined, 1, http(502, '<html>'), ''],
    ['meets one that speaks JSON', 'unexpected', undefined, 1, http(503, { message: 'x' }), ''],
    ['gets a body that is not JSON', 'unexpected', undefined, 0, http(200, '<html>'), ''],
    ['says nothing and is content', 'unexpected', undefined, 0, '', ''],
  ])('when gh %s is told apart', async (_, kind, until, code, stdout, stderr) => {
    const asked = make().ask(read);
    child.ends(code, stdout, stderr);
    const failure = await asked.catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(GhFailure);
    const told = failure as GhFailure;
    expect({ kind: told.kind, until: told.until }).toEqual({ kind, until });
  });

  const notFound = Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' });
  it.each<[string, NodeJS.Platform, string, () => void]>([
    ['gh not found on Windows', 'win32', 'missing', () => child.emit('error', notFound)],
    [
      'gh not found by setpriv',
      'linux',
      'missing',
      () => {
        child.ends(127);
      },
    ],
    ['setpriv not found', 'linux', 'unexpected', () => child.emit('error', notFound)],
    ['gh not allowed to start', 'win32', 'unexpected', () => child.emit('error', new Error('x'))],
  ])('of %s is told apart', async (_, platform, kind, happens) => {
    const asked = make(platform).ask(read);
    happens();
    await expect(asked).rejects.toMatchObject({ kind });
  });

  it('is "unexpected" when the system refuses at once to run gh', async () => {
    spawn.mockImplementation(() => {
      throw new Error('made up: spawn UNKNOWN');
    });
    const failure = await make()
      .ask(read)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(GhFailure);
    expect(failure).toMatchObject({ kind: 'unexpected' });
    expect(log.mock.calls).toEqual([['GitHub was not read: made-up read, unexpected']]);
  });

  it('is "no answer" past the limit of time, and gh is killed', async () => {
    const asked = make().ask(read);
    const failure = expect(asked).rejects.toMatchObject({ kind: 'no answer' });
    await vi.advanceTimersByTimeAsync(999);
    expect(child.kill).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await failure;
    expect(child.kill.mock.calls).toEqual([['SIGKILL']]);
  });

  it('is one line of the log: the read and the kind, and nothing that was said', async () => {
    const asked = make().ask({ ...query, args: ['api', 'made-up-shop'] });
    child.ends(1, '', 'proxy http://person:pass-word@127.0.0.1:9 refused');
    await expect(asked).rejects.toThrow();
    expect(log.mock.calls).toEqual([['GitHub was not read: made-up query, no network']]);
  });
});

describe('a file of GitHub', () => {
  const bytes = Buffer.from([0x1f, 0x8b, 0x0d, 0x0a, 0x0d, 0x0a, 0xff, 0x00]);
  const file = (status = 200) => [
    Buffer.from(`HTTP/2.0 ${String(status)} Made Up\r\nA: b\r\n\r\n`),
    bytes,
  ];

  it('is given byte by byte, and has more time', async () => {
    const asked = make().fetch(read);
    await vi.advanceTimersByTimeAsync(60_000);
    child.ends(0, file());
    expect(await asked).toEqual(bytes);
  });

  it('is refused when it is not whole, or larger than a session is given', async () => {
    const asked = make().fetch(read);
    child.ends(1, file());
    await expect(asked).rejects.toMatchObject({ kind: 'unexpected' });

    child = new PretendChild();
    const gh = createGh({ env, cwd: '/made-up', platform: 'win32', mostBytes: 30 });
    const large = gh.fetch(read);
    child.stdout.write(Buffer.alloc(31));
    await vi.waitFor(() => {
      expect(child.stdout.destroyed).toBe(true);
    });
    child.emit('close', 1);
    expect(await large).toBe('too large');
  });

  it('ends when it is not wanted any more, also before it began', async () => {
    const stop = new AbortController();
    const gh = make();
    const asked = gh.fetch(read, stop.signal);
    const failure = expect(asked).rejects.toBeInstanceOf(GhFailure);
    stop.abort();
    await failure;
    expect(child.kill.mock.calls).toEqual([['SIGKILL']]);
    child = new PretendChild();
    await expect(gh.fetch(read, stop.signal)).rejects.toBeInstanceOf(GhFailure);
    expect(child.kill).toHaveBeenCalledOnce();
  });

  it.each([
    [1, http(404, '404: Not Found'), 'not found'],
    [1, http(403, {}), 'unexpected'],
    [1, http(401, {}), 'refused'],
    [4, '', 'signed out'],
    [1, '', 'no network'],
  ])('fails as any other answer does (%i, %.12s)', async (code, said, kind) => {
    const asked = make().fetch(read);
    child.ends(code, said);
    await expect(asked).rejects.toMatchObject({ kind });
  });
});

describe('the close', () => {
  it('kills what still runs, and refuses new calls', async () => {
    const gh = make();
    const asked = gh.ask(read);
    const failure = expect(asked).rejects.toBeInstanceOf(GhFailure);
    gh.close();
    expect(child.kill.mock.calls).toEqual([['SIGKILL']]);
    await failure;
    await expect(gh.ask(read)).rejects.toBeInstanceOf(GhFailure);
    expect(spawn).toHaveBeenCalledOnce();
  });

  it('does not kill what has ended', async () => {
    const gh = make();
    const asked = gh.ask(read);
    child.ends(0, http(200, {}));
    await asked;
    gh.close();
    expect(child.kill).not.toHaveBeenCalled();
  });
});
