import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IdeaNow, Proposal, State } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { id } from './fixtures/entries.ts';
import {
  asked,
  openIdeas,
  pretendClaude,
  pretendIssues,
  proposed,
} from './fixtures/made-up-idea.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { GhFailure } from './gh.ts';
import { isWords } from './ideas.ts';
import { openIdeasFolder } from './ideas-file.ts';

const IDEA = id(1);
const text = 'A list of made-up seeds';

let dataDir: string;
let made: ReturnType<typeof pretendBox>;
let world: ReturnType<typeof pretendIssues>;
let claude: ReturnType<typeof pretendClaude>;
let opened: Awaited<ReturnType<typeof openIdeas>>;
type More = Partial<Parameters<typeof openIdeas>[0]>;

async function open(more: More = {}): Promise<void> {
  opened = await openIdeas({ dataDir, made, gh: world.gh, ...more });
}
async function reopen(more?: More): Promise<void> {
  await opened.close();
  // As a new program: what ran in the old one is over.
  made = pretendBox();
  claude = pretendClaude(made);
  await open(more);
}

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-ideas-'));
  made = pretendBox();
  claude = pretendClaude(made);
  world = pretendIssues([{ number: 12, title: 'Made up', body: 'Already there' }]);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await open();
  await opened.sessions.look();
});
afterEach(async () => {
  await opened.close();
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true });
});

const one = () => opened.ideas.state().ideas[0];
async function until<Is extends IdeaNow['is']>(is: Is): Promise<IdeaNow & { readonly is: Is }> {
  return vi.waitFor(() => {
    const now = one()?.now;
    expect(now?.is).toBe(is);
    return now as IdeaNow & { readonly is: Is };
  });
}
const begin = (more: object = {}) => opened.ideas.begin({ id: IDEA, repository: 7, text, ...more });
async function question() {
  return (await until('question')).question.id;
}
async function answer(words: string) {
  await opened.ideas.answer({ idea: IDEA, question: await question(), text: words });
}
async function toRead(): Promise<Proposal> {
  claude.gives(proposed);
  await begin();
  return (await until('to read')).proposal;
}
const create = (proposal: string, notPrivate = false) =>
  opened.ideas.create({ idea: IDEA, proposal, notPrivate });
const titles = () => world.issues.slice(1).map(({ title }) => title);
const files = () => (existsSync(join(dataDir, 'ideas')) ? readdirSync(join(dataDir, 'ideas')) : []);

describe('the interview', () => {
  it('goes from an idea to the issues, one question at a time', async () => {
    claude.gives(asked, { ...asked, title: 'Another name', question: 'And when?' }, proposed);
    await begin();
    expect((await until('question')).question).toMatchObject(asked);
    expect(one()).toMatchObject({ text, title: asked.title, repository: 7, decided: [] });
    await answer('/all of them');
    expect((await until('question')).question.question).toBe('And when?');
    expect(one()?.title).toBe(asked.title);
    await answer('Later');
    const { proposal } = await until('to read');
    expect(proposal.issues).toMatchObject(proposed.issues);
    expect(one()?.decided).toEqual([
      { question: 'Who sees it?', answer: '/all of them' },
      { question: 'And when?', answer: 'Later' },
    ]);
    // A person's words never become a command of Claude Code.
    expect(claude.heard).toEqual([
      `/grill-me ${text}`,
      'The person answers:\n\n/all of them',
      'The person answers:\n\nLater',
    ]);
    const [begun] = made.runs[0]?.told ?? [];
    expect(begun).toMatchObject({ model: 'opus', skill: 'grill-me', resume: false });
    expect(begun?.do === 'begin' && begun.material).toContain('#12 (open) Made up: Already');
    expect(world.gh.fetch.mock.calls[0]?.[0].args.at(-1)).toContain('trunk');
  });

  it('begins once, however many times it is asked', async () => {
    claude.gives(asked);
    await Promise.all([begin(), begin({ text: 'Another' })]);
    await until('question');
    await begin();
    expect(opened.ideas.state().ideas).toHaveLength(1);
    expect(claude.heard).toHaveLength(1);
  });

  it('takes one answer to a question', async () => {
    claude.gives(asked);
    await begin();
    const open = await question();
    const first = opened.ideas.answer({ idea: IDEA, question: open, text: 'One' });
    const second = opened.ideas.answer({ idea: IDEA, question: open, text: 'Two' });
    await expect(second).rejects.toMatchObject({ kind: 'moved on' });
    await first;
    await vi.waitFor(() => {
      expect(claude.heard.slice(1)).toEqual(['The person answers:\n\nOne']);
    });
    expect(one()?.now).toEqual({ is: 'working', waits: false, first: false });
    await expect(opened.ideas.enough({ idea: id(9), question: open })).rejects.toThrow('moved on');
  });

  it('asks for the issues when the person has decided enough', async () => {
    claude.gives(asked, proposed);
    await begin();
    await opened.ideas.enough({ idea: IDEA, question: await question() });
    await until('to read');
    expect(claude.heard[1]).toContain('enough was decided');
    expect(one()?.decided).toEqual([]);
  });

  it('changes the issues as the person says', async () => {
    const { id: proposal } = await toRead();
    claude.gives({ ...proposed, issues: proposed.issues.slice(0, 1) });
    await opened.ideas.change({ idea: IDEA, proposal, text: 'Only one' });
    const now = await vi.waitFor(async () => {
      const read = await until('to read');
      expect(read.proposal.issues).toHaveLength(1);
      return read;
    });
    expect(claude.heard[1]).toContain('Only one');
    await expect(opened.ideas.change({ idea: IDEA, proposal, text: 'x' })).rejects.toThrow(
      'moved on',
    );
    await expect(create(proposal)).rejects.toThrow('moved on');
    expect(now.proposal.id).not.toBe(proposal);
  });

  it('shows an issue that is there already only when GitHub has it', async () => {
    const existing = [12, 13].map((number) => ({ number, why: 'It covers it' }));
    claude.gives({ ...proposed, issues: [], existing, none: 'All is there' });
    await begin();
    const { proposal } = await until('to read');
    expect(proposal).toMatchObject({
      none: 'All is there',
      existing: [
        {
          ...{ number: 12, title: 'Made up', open: true, why: 'It covers it' },
          url: 'https://github.com/acme/made-up/issues/12',
        },
      ],
    });
    expect(proposal.existing).toHaveLength(1);
    await expect(create(proposal.id)).rejects.toThrow('moved on');
  });

  it('has one place: a second idea waits for it', async () => {
    await begin();
    await begin({ id: id(2) });
    await vi.waitFor(() => {
      expect(opened.ideas.state().ideas.map(({ now }) => now)).toEqual([
        { is: 'working', waits: false, first: true },
        { is: 'working', waits: true, first: true },
      ]);
    });
    claude.gives(asked);
    made.runs[0]?.says({ is: 'asked', asked });
    made.runs[0]?.says({ is: 'ended', how: 'done' });
    await vi.waitFor(() => {
      expect(opened.ideas.state().ideas.map(({ now }) => now.is)).toEqual(['question', 'question']);
    });
  });
});

describe('what an idea needs to begin', () => {
  it.each<[string, () => Promise<void> | void]>([
    ['not listed', () => reopen({ repositories: [] })],
    [
      'not ready',
      async () => {
        await reopen();
        made.settings.signedIn = false;
        await opened.sessions.look();
      },
    ],
    ['to confirm', () => reopen({ repositories: reposToConfirm })],
    [
      'no journal',
      async () => {
        await opened.close();
        writeFileSync(join(dataDir, 'journal.jsonl'), 'made up\n');
        await open();
      },
    ],
  ])('is refused when "%s"', async (kind, when) => {
    await when();
    await expect(begin()).rejects.toMatchObject({ kind });
    expect(opened.ideas.state().ideas).toEqual([]);
    expect(files()).toEqual([]);
  });

  it('is its file, on the disk', async () => {
    writeFileSync(join(dataDir, 'ideas'), 'not a folder');
    await expect(begin()).rejects.toMatchObject({ kind: 'not saved' });
    expect(opened.ideas.state().ideas).toEqual([]);
    expect(claude.heard).toEqual([]);
  });

  it.each([
    ['', false],
    [' \n', false],
    ['x'.repeat(10_001), false],
    [7, false],
    ['x'.repeat(10_000), true],
  ])('has words, and not too many (%#)', (words, is) => {
    expect(isWords(words)).toBe(is);
  });
});

describe('what goes wrong', () => {
  const ended = (how: 'limit' | 'unreachable' | 'done' | 'no session' | 'signed out') =>
    ({ is: 'ended', how, ...(how === 'limit' ? { until: 9 } : {}) }) as const;

  it.each([
    [ended('limit'), { why: 'limit', until: 9 }],
    [ended('unreachable'), { why: 'unreachable' }],
    [ended('signed out'), { why: 'signed out' }],
  ])('is said, and the answer is not lost (%#)', async (end, trouble) => {
    claude.gives(asked, end, { ...asked, question: 'And when?' });
    await begin();
    await answer('One');
    await until('held');
    expect(one()).toMatchObject({ trouble, decided: [{ answer: 'One' }] });
    made.settings.signedIn = true;
    await opened.sessions.look();
    await opened.ideas.again({ idea: IDEA });
    await opened.ideas.again({ idea: IDEA });
    expect((await until('question')).question.question).toBe('And when?');
    expect(claude.heard.slice(1)).toEqual(Array(2).fill('The person answers:\n\nOne'));
    expect(one()?.trouble).toBeUndefined();
  });

  it('is asked again once when Claude gives nothing for the page', async () => {
    claude.gives(ended('done'), asked);
    await begin();
    await until('question');
    expect(claude.heard[1]).toContain('ended without a tool');
    claude.gives(ended('done'), ended('done'));
    await answer('One');
    await until('held');
    expect(one()?.trouble).toEqual({ why: 'no question' });
  });

  it('begins again from what was decided when the session is lost', async () => {
    claude.gives(asked, ended('no session'), proposed);
    await begin();
    await answer('One');
    await until('to read');
    expect(claude.heard[2]).toMatch(/^\/grill-me A list[^]*Who sees it\?\n {2}One/);
    expect(made.box.fill).toHaveBeenCalledTimes(2);
  });

  it('keeps a question that came before the turn went wrong', async () => {
    made.settings.answer = (told, run) => {
      if (told.do === 'begin') run.says({ is: 'ready' });
      else {
        run.says({ is: 'asked', asked });
        run.says({ is: 'ended', how: 'limit' });
      }
    };
    await begin();
    expect((await until('question')).question.question).toBe('Who sees it?');
  });

  it.each<[string, () => void, object]>([
    [
      'the issues',
      () => {
        world.gh.says('newest issues', new GhFailure('no network'));
      },
      { why: 'github', failure: { kind: 'no network' } },
    ],
    [
      'the files',
      () => world.gh.fetch.mockRejectedValueOnce(new GhFailure('limit', 5)),
      { why: 'github', failure: { kind: 'limit', until: 5 } },
    ],
    [
      'files so large',
      () => world.gh.fetch.mockResolvedValueOnce('too large'),
      { why: 'too large' },
    ],
    [
      'a folder for the files',
      () => made.box.fill.mockResolvedValueOnce(false),
      { why: 'not filled' },
    ],
    [
      'the skill',
      () =>
        (made.settings.answer = (_, run) => {
          run.says({ is: 'refused', why: 'no skill' });
        }),
      { why: 'no skill' },
    ],
  ])('is said when it cannot have %s', async (_, when, trouble) => {
    when();
    await begin();
    await until('held');
    expect(one()).toMatchObject({ trouble, text });
  });

  it('is said when the repository is not in the list any more', async () => {
    claude.gives(asked);
    await begin();
    await until('question');
    await reopen({ repositories: [] });
    await answer('One');
    await until('held');
    expect(one()?.trouble).toEqual({ why: 'not listed' });
  });

  it('is not lost when it cannot be written', async () => {
    const folder = openIdeasFolder(dataDir);
    let isFull = false;
    await reopen({
      folder: {
        ...folder,
        write: (idea) => (isFull ? Promise.reject(new Error('made-up')) : folder.write(idea)),
      },
    });
    await opened.sessions.look();
    claude.gives(asked);
    await begin();
    isFull = true;
    const open = await question();
    const sent = opened.ideas.answer({ idea: IDEA, question: open, text: 'One' });
    await expect(sent).rejects.toThrow('not saved');
    expect(await question()).toBe(open);
  });
});

describe('a program that is closed and opened again', () => {
  it('has the same question, and takes the interview up with the answer', async () => {
    claude.gives(asked);
    await begin();
    const open = await question();
    await reopen();
    expect(await question()).toBe(open);
    expect(made.runs).toEqual([]);
    claude.gives(proposed);
    await answer('One');
    await until('to read');
    expect(made.runs[0]?.told[0]).toMatchObject({ session: IDEA, resume: true });
    expect(claude.heard).toEqual(['The person answers:\n\nOne']);
  });

  it('goes on by itself with what it had not said to Claude', async () => {
    claude.gives(asked);
    await begin();
    await answer('One');
    await vi.waitFor(() => {
      expect(claude.heard).toHaveLength(2);
    });
    await reopen();
    claude.gives(proposed);
    await until('to read');
    expect(claude.heard).toEqual(['The person answers:\n\nOne']);
  });

  it('begins again an idea that had no question yet', async () => {
    await begin();
    await vi.waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await reopen();
    await until('working');
    claude.gives(asked);
    await vi.waitFor(() => {
      expect(made.box.fill).toHaveBeenCalledOnce();
    });
  });

  it('leaves an idea that it cannot read where it is, and says so', async () => {
    claude.gives(asked);
    await begin();
    await until('question');
    const ideas = join(dataDir, 'ideas');
    writeFileSync(join(ideas, 'made-up.json'), '{');
    writeFileSync(join(ideas, `${IDEA}.json.new`), '{');
    writeFileSync(join(ideas, 'notes.txt'), 'mine');
    await reopen();
    expect(opened.ideas.state()).toMatchObject({ ideas: [{ id: IDEA }], unreadableIdeas: ideas });
    expect(files()).toEqual([`${IDEA}.json`, 'made-up.json', 'notes.txt']);
  });
});

describe('the issues', () => {
  it('are created in their order, each with the numbers of those before, and none is started', async () => {
    const { id: proposal } = await toRead();
    await Promise.all([create(proposal), create(proposal)]);
    await expect(opened.ideas.throwAway({ idea: IDEA })).rejects.toThrow('moved on');
    const { proposal: now } = await until('created');
    expect(now.issues.map(({ created }) => created)).toEqual([
      { number: 41, url: 'https://github.com/acme/made-up/issues/41' },
      { number: 42, url: 'https://github.com/acme/made-up/issues/42' },
    ]);
    expect(titles()).toEqual(['The list', 'The button']);
    expect(world.issues[2]?.body).toContain('It needs #41');
    // What was said is not needed any more.
    await vi.waitFor(() => {
      expect(made.box.forget).toHaveBeenCalledWith(IDEA);
    });
    expect(one()).toMatchObject({ text: '', decided: [] });
  });

  it('are not created with private data, unless the person says that it is not', async () => {
    await reopen({ own: ['annabella', 'acme'] });
    await opened.sessions.look();
    const [first, second] = proposed.issues;
    if (!first || !second) throw new Error('made up');
    claude.gives({
      ...proposed,
      issues: [first, { ...second, body: 'Of annabella at acme, anna@host.it' }],
    });
    await begin();
    const { proposal, found } = await until('to read');
    expect(Object.values(found)).toEqual([
      [
        { kind: 'email', text: 'anna@host.it' },
        { kind: 'computer', text: 'annabella' },
      ],
    ]);
    expect(Object.keys(found)).toEqual([proposal.issues[1]?.id]);
    await expect(create(proposal.id)).rejects.toMatchObject({ kind: 'private' });
    expect(titles()).toEqual([]);
    await create(proposal.id, true);
    await until('created');
  });

  it('stop at the one that GitHub refuses, and go on from it', async () => {
    const { id: proposal } = await toRead();
    let isRefused = true;
    world.gh.says('create issue', ({ input }) =>
      isRefused && input?.includes('The button') === true
        ? { status: 422, body: {} }
        : world.create(input),
    );
    await create(proposal);
    const now = await vi.waitFor(async () => {
      expect(one()?.trouble).toEqual({ why: 'not created' });
      return until('to read');
    });
    expect(now.proposal.issues.map(({ created }) => created?.number)).toEqual([41, undefined]);
    await expect(opened.ideas.change({ idea: IDEA, proposal, text: 'x' })).rejects.toThrow(
      'moved on',
    );
    isRefused = false;
    await create(proposal);
    await until('created');
    expect(titles()).toEqual(['The list', 'The button']);
    expect(one()?.trouble).toBeUndefined();
  });

  it('are not created while GitHub is not reached, and it is said', async () => {
    const { id: proposal } = await toRead();
    world.gh.says('issues since', new GhFailure('no network'));
    await create(proposal);
    await vi.waitFor(() => {
      expect(one()?.trouble).toEqual({ why: 'github', failure: { kind: 'no network' } });
    });
    expect(titles()).toEqual([]);
  });

  it('are created once when the answer of GitHub is lost', async () => {
    const { id: proposal } = await toRead();
    world.gh.says('create issue', ({ input }) => {
      world.create(input);
      return new GhFailure('no answer');
    });
    await create(proposal);
    await until('created');
    expect(titles()).toEqual(['The list', 'The button']);
  });

  it('are finished by the next program, and none is created twice', async () => {
    const { id: proposal } = await toRead();
    world.gh.says('create issue', ({ input }) => {
      world.create(input);
      // The program is closed in this moment.
      void opened.close();
      return new GhFailure('no answer');
    });
    await create(proposal);
    await vi.waitFor(() => {
      expect(titles()).toEqual(['The list']);
    });
    world.gh.says('create issue', ({ input }) => world.create(input));
    await reopen();
    await until('created');
    expect(titles()).toEqual(['The list', 'The button']);
  });

  it('are not created twice when the journal was set aside', async () => {
    const { id: proposal } = await toRead();
    world.gh.says('create issue', ({ input }) => {
      world.create(input);
      void opened.close();
      return new GhFailure('no answer');
    });
    await create(proposal);
    await vi.waitFor(() => {
      expect(titles()).toEqual(['The list']);
    });
    await opened.close();
    writeFileSync(join(dataDir, 'journal.jsonl'), 'made up\n');
    world.gh.says('create issue', ({ input }) => world.create(input));
    await reopen();
    await vi.waitFor(() => {
      expect(one()?.trouble).toEqual({ why: 'not written' });
    });
    await expect(create(proposal)).rejects.toMatchObject({ kind: 'no journal' });
    opened.journal.setAside();
    await create(proposal);
    await until('created');
    expect(titles()).toEqual(['The list', 'The button']);
  });
});

describe('an idea that is thrown away', () => {
  it('leaves nothing on the computer, also while Claude works on it', async () => {
    await begin();
    await vi.waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.ideas.throwAway({ idea: IDEA });
    await opened.ideas.throwAway({ idea: IDEA });
    expect(opened.ideas.state().ideas).toEqual([]);
    await vi.waitFor(() => {
      expect(files()).toEqual([]);
    });
    expect(made.box.forget).toHaveBeenCalledWith(IDEA);
    expect(made.there.size).toBe(0);
    await expect(opened.ideas.again({ idea: IDEA })).rejects.toThrow('moved on');
  });

  it('is taken away at the next start when its session could not be forgotten', async () => {
    claude.gives(asked);
    await begin();
    await until('question');
    made.box.forget.mockRejectedValue(new Error('made-up'));
    await opened.ideas.throwAway({ idea: IDEA });
    await vi.waitFor(() => {
      expect(made.box.forget).toHaveBeenCalled();
    });
    expect(readFileSync(join(dataDir, 'ideas', `${IDEA}.json`), 'utf8')).not.toContain(text);
    await reopen();
    expect(opened.ideas.state().ideas).toEqual([]);
    await vi.waitFor(() => {
      expect(files()).toEqual([]);
    });
    expect(made.box.forget).toHaveBeenCalledWith(IDEA);
  });
});

it('writes nothing of what was said in the journal', async () => {
  const { id: proposal } = await toRead();
  await create(proposal);
  await until('created');
  const written = readFileSync(join(dataDir, 'journal.jsonl'), 'utf8');
  for (const words of [text, 'The list', 'Words', 'acme']) expect(written).not.toContain(words);
});

const reposToConfirm = [
  {
    ...{ id: 7, name: 'acme/made-up', changes: [{}] },
    profile: { choices: { base: 'trunk' } },
  },
] as unknown as State['repositories'];
