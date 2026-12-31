import { describe, expect, it } from 'vitest';
import {
  checkEntry,
  createMemory,
  thingKey,
  type Entry,
  type Kinds,
  type Memory,
  type Thing,
} from './journal.ts';

const kinds: Kinds = {
  acts: new Set(['first', 'second']),
  decisions: new Map([
    ['yes', ['commit']],
    ['size', ['size']],
    ['place', ['place']],
    ['marked', ['text']],
  ]),
};

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COMMIT = 'a1'.repeat(20);
const pull: Thing = { repository: 1234567, what: 'pull', id: 7 };
const stamp = { v: 1, at: '2026-12-31T14:00:00.000Z' };

const begin = { ...stamp, entry: 'begin', act: id(1), kind: 'first', on: pull };
const done = { ...stamp, entry: 'end', act: id(1), outcome: 'done', by: 'program' };
const failed = { ...done, outcome: 'failed', reason: 'refused' };
const world = { ...stamp, entry: 'world', act: id(1), happened: true };
const yes = { ...stamp, entry: 'decision', decision: id(2), kind: 'yes', on: pull, commit: COMMIT };
const question = {
  ...stamp,
  entry: 'question',
  question: id(3),
  session: id(4),
  state: 'open',
};
const attempt = {
  ...stamp,
  entry: 'attempt',
  on: { repository: 1234567, what: 'task', id: id(5) },
};
const voided = { ...stamp, entry: 'void', decision: id(2), kind: 'first' };

const all = { begin, done, failed, world, yes, question, attempt, voided };

describe('an entry that may be written', () => {
  it.each(Object.entries(all))('takes %s', (_, entry) => {
    expect(checkEntry(entry, kinds)).toBe(entry);
  });

  it.each(['issue', 'pull', 'session', 'worktree', 'task', 'group'])('is on: %s', (what) => {
    for (const one of [7, id(7)]) {
      const entry = { ...begin, on: { repository: 1, what, id: one } };
      expect(checkEntry(entry, kinds)).toBe(entry);
    }
  });

  it.each([
    ['a check and its run', { ...begin, on: { repository: 1, what: 'check', id: 8, run: 9 } }],
    ['the decision an act is for', { ...begin, for: id(2) }],
    ['what was found', { ...done, found: { issue: 1, pull: 2, run: 3, session: id(4) } }],
    ['a commit that was found', { ...world, found: { commit: 'b2'.repeat(32) } }],
    ['the commit that is no longer there', { ...failed, reason: 'moved' }],
    ['what the world says', { ...done, outcome: 'interrupted', by: 'world' }],
    ['what the owner says', { ...done, by: 'owner' }],
    [
      'a size',
      { ...stamp, entry: 'decision', decision: id(2), kind: 'size', on: pull, size: 'short' },
    ],
    [
      'a place',
      { ...stamp, entry: 'decision', decision: id(2), kind: 'place', on: pull, place: 0 },
    ],
    [
      'a fingerprint',
      {
        ...stamp,
        entry: 'decision',
        decision: id(2),
        kind: 'marked',
        on: pull,
        text: 'c3'.repeat(32),
      },
    ],
    ['a question that is closed', { ...question, state: 'closed' }],
    ['the session of an attempt', { ...attempt, session: id(4) }],
  ])('holds %s', (_, entry) => {
    expect(checkEntry(entry, kinds)).toBe(entry);
  });
});

const TEXTS = {
  title: 'A made-up title',
  branch: 'feat/12-a-made-up-branch',
  path: 'C:\\made-up\\folder',
  error: 'Error: a made-up message',
};

describe('an entry that is refused', () => {
  const places = Object.entries(all).flatMap(([name, entry]) =>
    Object.keys(entry).map((field) => ({ name, entry, field })),
  );

  it.each(places)('has a text as the $field of $name', ({ entry, field }) => {
    for (const text of Object.values(TEXTS)) {
      const answer = checkEntry({ ...entry, [field]: text }, kinds);
      expect(answer).toEqual({ refused: field });
    }
  });

  it.each(Object.entries(all))('has a field more: %s', (_, entry) => {
    for (const [name, text] of Object.entries(TEXTS)) {
      const answer = checkEntry({ ...entry, [name]: text }, kinds);
      expect(answer).toEqual({ refused: 'another field' });
      expect(JSON.stringify(answer)).not.toContain(text);
    }
  });

  it.each(places)('lacks the $field of $name', ({ entry, field }) => {
    const rest = Object.fromEntries(Object.entries(entry).filter(([name]) => name !== field));
    expect(checkEntry(rest, kinds)).toEqual({ refused: field });
  });

  it.each([
    ['a version to come', { ...begin, v: 2 }, 'v'],
    ['a kind of act not given', { ...begin, kind: 'third' }, 'kind'],
    ['a kind of decision not given', { ...yes, kind: 'no' }, 'kind'],
    ['a kind of act that a void does not know', { ...voided, kind: 'third' }, 'kind'],
    ['the step of a session', { ...stamp, entry: 'step', session: id(4) }, 'entry'],
    ['a time that is not UTC', { ...begin, at: '2026-12-31T14:00:00+01:00' }, 'at'],
    ['a day that is not there', { ...begin, at: '2026-02-31T14:00:00.000Z' }, 'at'],
    ['a number of no act', { ...begin, act: 7 }, 'act'],
    ['a yes with no commit', { ...yes, commit: undefined }, 'commit'],
    ['a yes with a size', { ...yes, size: 'full' }, 'size'],
    ['a short commit', { ...yes, commit: 'a1b2c3d' }, 'commit'],
    ['a free reason', { ...failed, reason: 'no reason' }, 'reason'],
    ['a reason, though done', { ...done, reason: 'refused' }, 'reason'],
    ['a result, though failed', { ...failed, found: { pull: 7 } }, 'found'],
    ['an empty result', { ...done, found: {} }, 'found'],
    ['a text in the result', { ...done, found: { pull: 'seven' } }, 'found'],
    ['a field more in the result', { ...done, found: { title: 7 } }, 'found'],
    ['a list for a result', { ...done, found: [7] }, 'found'],
    ['no thing', { ...begin, on: null }, 'on'],
    ['a thing with a name', { ...begin, on: { ...pull, name: 'made-up' } }, 'on'],
    ['a thing named by a word', { ...begin, on: { ...pull, id: 'seven' } }, 'on'],
    ['a thing numbered zero', { ...begin, on: { ...pull, id: 0 } }, 'on'],
    ['a repository by its name', { ...begin, on: { ...pull, repository: 'made/up' } }, 'on'],
    ['a thing not known', { ...begin, on: { ...pull, what: 'branch' } }, 'on'],
    ['a check without its run', { ...begin, on: { ...pull, what: 'check' } }, 'on'],
    ['a run of what is no check', { ...begin, on: { ...pull, run: 9 } }, 'on'],
    ['a half number', { ...begin, on: { ...pull, id: 1.5 } }, 'on'],
    [
      'a place below zero',
      { ...stamp, entry: 'decision', decision: id(2), kind: 'place', on: pull, place: -1 },
      'place',
    ],
  ])('has %s', (_, entry, refused) => {
    expect(checkEntry(entry, kinds)).toEqual({ refused });
  });

  it.each([null, undefined, 7, 'a text', [begin]])('is no entry at all: %j', (value) => {
    expect(checkEntry(value, kinds)).toEqual({ refused: 'entry' });
  });
});

function remember(...entries: readonly object[]): Memory {
  const memory = createMemory();
  for (const entry of entries) {
    const checked = checkEntry(entry, kinds);
    if ('refused' in checked) throw new Error(`refused: ${checked.refused}`);
    expect(memory.canTake(checked)).toBe(true);
    expect(memory.take(checked)).toBe(true);
  }
  return memory;
}

describe('what follows from the entries', () => {
  it('starts with nothing', () => {
    const memory = createMemory();
    expect(memory.open()).toEqual([]);
    expect(memory.decisions()).toEqual([]);
    expect(memory.questions()).toEqual([]);
    expect(memory.attempts(pull)).toBe(0);
    expect(memory.lastSaid(id(1))).toBeUndefined();
    expect(memory.actsFor(id(2))).toEqual([]);
    expect(memory.isVoid(id(2), 'first')).toBe(false);
  });

  it('keeps an act open until its end, whatever the clock says', () => {
    const other = { ...begin, act: id(9), on: { ...pull, repository: 7654321 } };
    const anHourBefore = '2026-12-31T13:00:00.000Z';
    const both = remember(begin, { ...other, at: anHourBefore });
    expect(both.open()).toEqual([begin, { ...other, at: anHourBefore }]);
    const one = remember(begin, other, { ...done, at: anHourBefore });
    expect(one.open()).toEqual([other]);
  });

  it.each([
    ['done', [done], true],
    ['failed', [failed], false],
    ['interrupted', [{ ...done, outcome: 'interrupted' }], false],
    ['failed, then seen', [failed, world], true],
    ['done, then not seen', [done, { ...world, happened: false }], false],
    ['not yet', [], undefined],
  ])('says whether an act happened: %s', (_, entries, happened) => {
    expect(remember(begin, ...entries).lastSaid(id(1))).toBe(happened);
  });

  it('counts the attempts that failed, and no act that was interrupted', () => {
    const on = attempt.on;
    const work = (n: number) => ({ ...begin, act: id(n), on });
    const end = (n: number, outcome: string) => ({ ...done, act: id(n), outcome });
    const memory = remember(
      ...[work(11), end(11, 'interrupted'), work(12), end(12, 'interrupted')],
      ...[work(13), end(13, 'done'), attempt],
    );
    expect(memory.attempts(on as Thing)).toBe(1);
    expect(memory.attempts(pull)).toBe(0);
  });

  it('counts the attempts at one check together, whatever the run', () => {
    const check = (run: number): Thing => ({ repository: 1, what: 'check', id: 8, run });
    const memory = remember({ ...attempt, on: check(1) }, { ...attempt, on: check(2) });
    expect(memory.attempts(check(3))).toBe(2);
    expect(thingKey(check(1))).toBe(thingKey(check(2)));
  });

  it('tells one thing from another', () => {
    const keys = [
      pull,
      { ...pull, id: 8 },
      { ...pull, repository: 1 },
      { ...pull, what: 'issue' } as const,
    ].map(thingKey);
    expect(new Set(keys).size).toBe(4);
  });

  it('knows a question until it is closed', () => {
    expect(remember(question).questions()).toEqual([question]);
    expect(remember(question, { ...question, state: 'closed' }).questions()).toEqual([]);
  });

  it('gives the decisions in their order', () => {
    const later = { ...yes, decision: id(8), at: '2026-12-31T13:00:00.000Z' };
    expect(remember(yes, later).decisions()).toEqual([yes, later]);
  });

  it('gives the acts of a decision, each with its outcome and its result', () => {
    const memory = remember(
      yes,
      { ...begin, for: id(2) },
      { ...done, found: { commit: COMMIT } },
      { ...begin, act: id(9), kind: 'second', for: id(2) },
      { ...begin, act: id(10) },
    );
    expect(memory.actsFor(id(2))).toEqual([
      { act: id(1), kind: 'first', outcome: 'done', everHappened: true, found: { commit: COMMIT } },
      { act: id(9), kind: 'second', outcome: 'open', everHappened: false, found: undefined },
    ]);
  });

  it('does not forget that an act was once seen', () => {
    const memory = remember(
      yes,
      { ...begin, for: id(2) },
      { ...done, outcome: 'interrupted' },
      { ...world, found: { pull: 7 } },
      { ...world, happened: false },
    );
    expect(memory.lastSaid(id(1))).toBe(false);
    expect(memory.actsFor(id(2))).toEqual([
      {
        act: id(1),
        kind: 'first',
        outcome: 'interrupted',
        everHappened: true,
        found: { pull: 7 },
      },
    ]);
  });

  it('knows for which kind of act a decision is void', () => {
    const memory = remember(yes, voided);
    expect(memory.isVoid(id(2), 'first')).toBe(true);
    expect(memory.isVoid(id(2), 'second')).toBe(false);
  });
});

describe('an entry that makes no sense after the others', () => {
  it.each<[string, readonly object[], object]>([
    ['the end of an act that never began', [], done],
    ['a second end', [begin, done], done],
    ['a second beginning', [begin], begin],
    ['a second beginning, after the end', [begin, done], begin],
    ['the world on an act that never began', [], world],
    ['the world on an act that is open', [begin], world],
    ['a question closed and never opened', [], { ...question, state: 'closed' }],
    ['a question opened twice', [question], question],
    ['a question opened again', [question, { ...question, state: 'closed' }], question],
    ['the same decision twice', [yes], yes],
    ['an act for a decision that is not there', [], { ...begin, for: id(2) }],
    ['a void for a decision that is not there', [], voided],
    ['a void given twice', [yes, voided], voided],
  ])('is %s', (_, before, entry) => {
    const memory = remember(...before);
    const picture = () => [memory.open(), memory.decisions(), memory.questions()];
    const was = picture();
    expect(memory.canTake(entry as Entry)).toBe(false);
    expect(memory.take(entry as Entry)).toBe(false);
    expect(picture()).toEqual(was);
  });
});
