import type { Begin, Decision } from '@monster-oven/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { ghByName } from './fixtures/gh-by-name.ts';
import { id } from './fixtures/entries.ts';
import { GhFailure } from './gh.ts';
import { createDrafts, type Drafts } from './ideas.ts';
import { issueKind, newestIssues, type ToCreate } from './issues.ts';

const DRAFT = id(1);
const MARK = `<!-- monster-oven: ${DRAFT} -->`;
const issue = (number: number, more: object = {}) => ({
  ...{ number, title: `Made up ${String(number)}`, state: 'open', body: null },
  ...{ html_url: `https://github.com/made/up/issues/${String(number)}`, more: 1 },
  ...more,
});
const what: ToCreate = {
  ...{ title: 'Made up', body: 'Words', text: 'a'.repeat(64), since: 9_000_000, isWanted: true },
};

let gh: ReturnType<typeof ghByName>;
let drafts: Map<string, ToCreate>;
let why: Drafts['failures'];
let unanswered: Drafts['unanswered'];
let kind: ReturnType<typeof issueKind>;
const input = { repository: 7, draft: DRAFT };
const on = { repository: 7, what: 'task', id: DRAFT } as const;

beforeEach(() => {
  gh = ghByName();
  drafts = new Map([[DRAFT, what]]);
  const made: Drafts = { ...createDrafts(), of: (draft) => drafts.get(draft) };
  ({ failures: why, unanswered } = made);
  kind = issueKind({ gh, drafts: made });
  gh.says('issues since', { body: [issue(3)] });
});

it('reads the newest issues, and not the pull requests among them', async () => {
  gh.says('newest issues', {
    body: [issue(2, { pull_request: {} }), issue(1, { state: 'closed', body: 'Words' })],
  });
  expect(await newestIssues(gh, 7)).toEqual([
    {
      ...{ number: 1, title: 'Made up 1', open: false, body: 'Words' },
      url: 'https://github.com/made/up/issues/1',
    },
  ]);
  gh.says('newest issues', { status: 404, body: {} });
  await expect(newestIssues(gh, 7)).rejects.toThrow('not found');
  gh.says('newest issues', { body: [{ number: 'one' }] });
  await expect(newestIssues(gh, 7)).rejects.toThrow('unexpected');
});

describe('an issue', () => {
  it('is created with a mark that says which one it is', async () => {
    gh.says('create issue', { status: 201, body: issue(4) });
    expect(await kind.do(input, id(2))).toEqual({ outcome: 'done', found: { issue: 4 } });
    const sent = gh.asked.find(({ name }) => name === 'create issue')?.input ?? '';
    expect(JSON.parse(sent)).toEqual({ title: 'Made up', body: `Words\n\n${MARK}\n` });
    expect(gh.asked.map(({ name }) => name)).toEqual(['issues since', 'create issue']);
  });

  it('is not created when it is there already', async () => {
    gh.says('issues since', { body: [issue(5, { body: `Words\n\n${MARK}` })] });
    expect(await kind.do(input, id(2))).toEqual({ outcome: 'done', found: { issue: 5 } });
    expect(gh.asked).toHaveLength(1);
    const begin = { entry: 'begin', act: id(2), kind: kind.name, on } satisfies Begin;
    expect(await kind.ask(begin)).toEqual({ happened: true, found: { issue: 5 } });
    gh.says('issues since', new GhFailure('no network'));
    await expect(kind.ask(begin)).rejects.toThrow('no network');
    expect(unanswered.get(DRAFT)).toEqual({ kind: 'no network' });
    gh.says('issues since', { body: [] });
    expect(await kind.ask(begin)).toEqual({ happened: false });
    expect(unanswered.size).toBe(0);
  });

  it('is not done, and says why, when GitHub cannot be asked or refuses it', async () => {
    const failures: unknown[] = [];
    const failed = async () => {
      expect(await kind.do(input, id(2))).toEqual({ outcome: 'failed', reason: 'refused' });
      failures.push(why.get(DRAFT));
    };
    gh.says('issues since', new GhFailure('no network'));
    await failed();
    gh.says('issues since', { body: [] });
    gh.says('create issue', new GhFailure('limit', 5));
    await failed();
    gh.says('create issue', { status: 422, body: {} });
    await failed();
    expect(failures).toEqual([{ kind: 'no network' }, { kind: 'limit', until: 5 }, 'not created']);
  });

  it('can have been done, when the answer was lost', async () => {
    for (const lost of ['no answer', 'no network', 'unexpected'] as const) {
      gh.says('create issue', new GhFailure(lost));
      expect(await kind.do(input, id(2))).toBe('unclear');
    }
    gh.says('create issue', { status: 201, body: {} });
    expect(await kind.do(input, id(2))).toBe('unclear');
    expect(why.size).toBe(0);
  });

  it('is meant as long as its text is the one that was read', async () => {
    const yes = { entry: 'decision', decision: id(3), kind: kind.name, on } satisfies Decision;
    const meant = (text: string) => kind.stillMeant?.({ ...yes, text }, []);
    expect(await meant(what.text)).toBe(true);
    expect(await meant('b'.repeat(64))).toBe('never');
    drafts.set(DRAFT, { ...what, isWanted: false });
    expect(await meant(what.text)).toBe('never');
    drafts.set(DRAFT, { ...what, isWanted: 'unreachable' });
    expect(await meant(what.text)).toBe('unreachable');
    drafts.clear();
    expect(await meant(what.text)).toBe('never');
    expect(await kind.do(input, id(2))).toMatchObject({ outcome: 'failed' });
    expect(kind.inputOf?.({ ...yes, text: what.text }, [])).toEqual(input);
  });
});
