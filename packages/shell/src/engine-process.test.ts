import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followEngine } from './engine-process.ts';

const limits = { readyMs: 30_000, stopMs: 5_000, exitMs: 5_000 };
const engine = { port: 4321, secret: 'made-up-secret' };

class PretendChild extends EventEmitter {
  pid: number | undefined = 123_456;
}

let child: PretendChild;
// An invented pid can be that of a real program: nothing here may reach the real kill.
const kill = vi.spyOn(process, 'kill');
const fetch = vi.fn<(url: string, options: RequestInit) => Promise<Response>>();

function ends(code: number): true {
  child.emit('exit', code);
  return true;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetch);
  child = new PretendChild();
  kill.mockReset().mockImplementation(() => true);
  fetch.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
});

afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the start', () => {
  it('is ready with the port and the secret of the message', async () => {
    const { ready } = followEngine(child, limits);
    child.emit('message', engine);
    expect(await ready).toEqual(engine);
  });

  it('fails when the engine ends first, with its code', async () => {
    const { ready, ended } = followEngine(child, limits);
    ends(7);
    await expect(ready).rejects.toThrow('7');
    expect(await ended).toBe(7);
    expect(kill).not.toHaveBeenCalled();
  });

  it('fails when the engine is silent past the limit, and ends it', async () => {
    const { ready } = followEngine(child, limits);
    const failure = expect(ready).rejects.toThrow('30');
    await vi.advanceTimersByTimeAsync(limits.readyMs - 1);
    expect(kill).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await failure;
    expect(kill.mock.calls).toEqual([[123_456, 'SIGKILL']]);
  });
});

describe('the stop', () => {
  it('asks with the request and the secret, and waits for the end', async () => {
    const { stop } = followEngine(child, limits);
    child.emit('message', engine);
    const answer = stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch.mock.calls).toEqual([
      [
        'http://127.0.0.1:4321/api/stop',
        { method: 'POST', headers: { authorization: 'Bearer made-up-secret' } },
      ],
    ]);
    ends(0);
    expect(await answer).toBe('asked');
    expect(kill).not.toHaveBeenCalled();
  });

  it('asks an engine that is still starting once it is ready', async () => {
    const { stop } = followEngine(child, limits);
    const answer = stop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetch).not.toHaveBeenCalled();
    child.emit('message', engine);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledOnce();
    ends(0);
    expect(await answer).toBe('asked');
  });

  it.each<[string, () => Promise<Response>]>([
    ['was asked and stays', () => Promise.resolve(new Response(null, { status: 204 }))],
    ['never answers', () => new Promise(() => undefined)],
    ['cannot be asked', () => Promise.reject(new TypeError('made up'))],
  ])('ends by force, after the limit, an engine that %s', async (_, response) => {
    fetch.mockImplementation(response);
    kill.mockImplementation(() => ends(1));
    const { stop } = followEngine(child, limits);
    child.emit('message', engine);
    const answer = stop();
    await vi.advanceTimersByTimeAsync(limits.stopMs - 1);
    expect(kill).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await answer).toBe('forced');
    expect(kill.mock.calls).toEqual([[123_456, 'SIGKILL']]);
  });

  it('ends by force an engine that is never ready, counting from the call', async () => {
    kill.mockImplementation(() => ends(1));
    const { stop } = followEngine(child, limits);
    const answer = stop();
    await vi.advanceTimersByTimeAsync(limits.stopMs);
    expect(await answer).toBe('forced');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('answers anyway when the engine has not ended even after the kill', async () => {
    kill.mockImplementation(() => {
      throw new Error('made up: no such process');
    });
    const { stop } = followEngine(child, limits);
    child.emit('message', engine);
    const answer = stop();
    await vi.advanceTimersByTimeAsync(limits.stopMs + limits.exitMs);
    expect(await answer).toBe('not ended');
  });

  it('does not say that it asked when the engine ended before it could', async () => {
    const { stop } = followEngine(child, limits);
    const answer = stop();
    ends(1);
    expect(await answer).toBe('by itself');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('kills nothing when the process has no id', async () => {
    child.pid = undefined;
    const { stop } = followEngine(child, limits);
    const answer = stop();
    await vi.advanceTimersByTimeAsync(limits.stopMs);
    expect(kill).not.toHaveBeenCalled();
    ends(1);
    expect(await answer).toBe('forced');
  });
});
