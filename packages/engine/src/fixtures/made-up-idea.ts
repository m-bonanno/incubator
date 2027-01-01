import type { Asked, FromLead, Proposed, State } from '@monster-oven/core';
import { createIdeas } from '../ideas.ts';
import { openIdeasFolder, type IdeasFolder } from '../ideas-file.ts';
import { createWork } from '../work.ts';
import { ghByName } from './gh-by-name.ts';
import type { pretendBox } from './pretend-box.ts';

export const asked: Asked = {
  title: 'A made-up idea',
  question: 'Who sees it?',
  why: 'It is the simplest.',
  options: [
    { label: 'All', description: '' },
    { label: 'One', description: 'Only who wrote it' },
  ],
};
export const proposed: Proposed = {
  title: 'A made-up idea, decided',
  issues: [
    { title: 'The list', body: 'Words', after: [] },
    { title: 'The button', body: 'It needs #{1}', after: [1] },
  ],
  existing: [],
  none: '',
};

interface MadeUpIssue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
}

/** GitHub with the issues of one repository, and what it does when one is created. */
export function pretendIssues(issues: MadeUpIssue[] = []) {
  const gh = ghByName();
  const all = () => ({
    body: issues.map((one) => ({
      ...one,
      state: 'open',
      html_url: `https://github.com/acme/made-up/issues/${String(one.number)}`,
    })),
  });
  const create = (input = '') => {
    const { title, body } = JSON.parse(input) as { title: string; body: string };
    const number = 40 + issues.length;
    issues.push({ number, title, body });
    return { status: 201, body: { number } };
  };
  gh.says('newest issues', all);
  gh.says('issues since', all);
  gh.says('create issue', ({ input }) => create(input));
  return { gh, issues, create };
}

const repository = {
  ...{ id: 7, name: 'acme/made-up', facts: {} },
  profile: { choices: { base: 'trunk' } },
} as unknown as State['repositories'][number];

/** The ideas with all that they stand on: made up are only the containers and GitHub. */
export async function openIdeas(options: {
  readonly dataDir: string;
  readonly made: ReturnType<typeof pretendBox>;
  readonly gh: ReturnType<typeof ghByName>;
  readonly folder?: IdeasFolder;
  readonly repositories?: State['repositories'];
  readonly own?: readonly string[];
}) {
  const { dataDir, made, gh, folder = openIdeasFolder(dataDir), own = [] } = options;
  const { repositories = [repository] } = options;
  const work = createWork({ dataDir, gh, box: made.box, quietMs: 30, log: () => undefined });
  const { journal, acts, sessions } = work;
  const ideas = await createIdeas({
    ...{ folder, gh, own, ...work },
    repositories: { state: () => ({ repositories }) },
  });
  await journal.start();
  ideas.start();
  return {
    ...{ ideas, journal, sessions },
    async close() {
      ideas.stop();
      sessions.stop();
      acts.stop();
      await journal.stop();
    },
  };
}

/** What a made-up Claude gives at each of its turns: with no more of it, its turn never ends. */
export function pretendClaude(made: ReturnType<typeof pretendBox>) {
  const turns: (readonly FromLead[])[] = [];
  const heard: string[] = [];
  made.settings.answer = (told, run) => {
    if (told.do === 'begin') {
      run.says({ is: 'ready' });
      return;
    }
    heard.push(told.text);
    for (const said of turns.shift() ?? []) run.says(said);
  };
  return {
    heard,
    gives: (...said: readonly (FromLead | Asked | Proposed)[]) => {
      for (const one of said) {
        if ('question' in one)
          turns.push([
            { is: 'asked', asked: one },
            { is: 'ended', how: 'done' },
          ]);
        else if ('issues' in one) {
          turns.push([
            { is: 'proposed', proposed: one },
            { is: 'ended', how: 'done' },
          ]);
        } else turns.push([one]);
      }
    },
  };
}
