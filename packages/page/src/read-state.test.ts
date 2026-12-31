import { afterEach, describe, expect, it, vi } from 'vitest';
import { readState } from './read-state.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

function answering(answer: () => Promise<Response>) {
  const fetch = vi.fn(answer);
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('the state asked of the engine', () => {
  it('is the answer, asked without a secret', async () => {
    const fetch = answering(() => Promise.resolve(Response.json({ repositories: [] })));
    expect(await readState()).toEqual({ repositories: [] });
    expect(fetch.mock.calls).toEqual([['/api/state']]);
  });

  it.each<[string, () => Promise<Response>]>([
    ['is refused', () => Promise.resolve(Response.json({ repositories: [] }, { status: 403 }))],
    ['is not JSON', () => Promise.resolve(new Response('made up'))],
    ['never comes', () => Promise.reject(new TypeError('made up'))],
  ])('is unknown when the answer %s', async (_, answer) => {
    answering(answer);
    expect(await readState()).toBeUndefined();
  });
});
