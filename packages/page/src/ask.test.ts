import { afterEach, describe, expect, it, vi } from 'vitest';
import { askMine, confirm, look, remove, retryJournal, setJournalAside } from './ask.ts';

const answers = (status: number, body?: unknown) => {
  const fetched = vi.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
const sent = (fetched: ReturnType<typeof answers>) => {
  const [path, { method, body } = {}] = fetched.mock.calls[0] as unknown as [string, RequestInit?];
  const json: unknown = body === undefined ? undefined : JSON.parse(body as string);
  return [method ?? 'GET', path, json];
};

describe('what the page asks of the engine', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is the list, one repository, a confirmation and a removal', async () => {
    const choices = { base: 'main', checks: [], release: { how: 'never' } } as const;
    const mine = { repositories: [], whole: true };
    let fetched = answers(200, mine);
    expect(await askMine()).toEqual({ value: mine });
    expect(sent(fetched)).toEqual(['GET', '/api/mine', undefined]);

    fetched = answers(200, { seen: 'made-up' });
    expect(await look(7)).toEqual({ value: { seen: 'made-up' } });
    expect(sent(fetched)).toEqual(['POST', '/api/look', { id: 7 }]);
    fetched = answers(200, {});
    await look(7, 'dev');
    expect(sent(fetched)).toEqual(['POST', '/api/look', { id: 7, base: 'dev' }]);

    fetched = answers(204);
    expect(await confirm({ id: 7, seen: 'made-up', choices })).toEqual({ value: undefined });
    expect(sent(fetched)).toEqual(['POST', '/api/confirm', { id: 7, seen: 'made-up', choices }]);

    fetched = answers(204);
    expect(await remove(7)).toEqual({ value: undefined });
    expect(sent(fetched)).toEqual(['POST', '/api/remove', { id: 7 }]);
  });

  it('is the journal set aside, or tried again, and whether it was done', async () => {
    let fetched = answers(204);
    expect(await setJournalAside()).toEqual({ value: undefined });
    expect(sent(fetched)).toEqual(['POST', '/api/journal/set-aside', {}]);
    fetched = answers(409);
    expect(await retryJournal()).toHaveProperty('problem');
    expect(sent(fetched)).toEqual(['POST', '/api/journal/retry', {}]);
  });

  it.each([
    [502, { failure: { kind: 'limit', until: 5 } }, { kind: 'limit', until: 5 }],
    [409, { refused: 'look again' }, { kind: 'look again' }],
    [500, undefined, { kind: 'broken' }],
    [403, {}, { kind: 'broken' }],
  ])('gives the problem of a %i', async (status, body, problem) => {
    answers(status, body);
    expect(await askMine()).toEqual({ problem });
  });

  it('gives a problem when the engine does not answer', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('made up')));
    expect(await remove(7)).toEqual({ problem: { kind: 'broken' } });
  });
});
