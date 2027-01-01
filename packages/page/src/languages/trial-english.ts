import type { Closed, OwnChecks, TrialResult, TrialStep, TrialTrouble } from '@monster-oven/core';
import { ideaEnglish } from './idea-english.ts';

type Each<T extends string> = Readonly<Record<T, string>>;

const closed = ideaEnglish.environment;

/** The checks that a repository has written, and a run of them. */
export const trialEnglish = {
  open: 'Try its checks',
  title: (name: string) => `The checks of ${name}`,
  sentence: 'Those written in the repository. They run here, on a copy of its files.',

  row: 'Checks of its own',
  rowText: 'The commands that the repository has written to check itself.',
  rowChosen: (names: string) => `Run here: ${names}`,
  rowSee: 'See them and try them',

  safe: 'What they can reach',
  safeText:
    'They run in a closed environment. They see neither this computer, nor your sign-ins, nor the internet. The packages are downloaded first, only from npm, and their install scripts do not run.',
  stays: 'What is kept',
  staysText:
    'What they print stays on this computer, until you close Monster Oven. The copy is deleted at the end.',

  choose: 'Which ones run?',
  chooseText: 'I ticked those that look like checks by their name. You confirm once.',
  chooseAgain: 'Those that you confirmed are ticked.',
  chooseLabel: 'Commands of its package.json',
  chooseNone: 'Tick at least one.',
  confirm: 'Confirm',
  reading: 'Reading the checks from GitHub…',
  noScripts: 'Its package.json has no command to run.',
  cannot: {
    'no branch': 'The branch of its profile is no longer on GitHub. Choose another in the profile.',
    'not node':
      'For now I can only try Node repositories, and this one has no package.json among its first files.',
    'no lockfile':
      'For now I can only try repositories with a package-lock.json among their first files, and here it is missing.',
    'not readable': 'Its package.json cannot be read.',
  } satisfies Each<Exclude<OwnChecks['is'], 'there'>>,

  ready: 'To be tried',
  readyText: (names: string) => `These will run, one after the other: ${names}.`,
  try: 'Try the checks',
  again: 'Try again',
  change: 'Change the checks',
  stop: 'Stop',

  running: 'They are running',
  stopping: 'I am stopping them…',
  now: (name: string) => `Now: ${name}`,
  goesOn: 'You can leave this page: they go on as long as Monster Oven is open.',
  result: {
    green: 'All green',
    red: 'Something is red',
    unclear: 'It is not known how it went',
    stopped: 'Stopped',
    'not begun': 'The checks did not run',
  } satisfies Each<TrialResult>,
  tried: (commit: string, base: string) => `Tried on commit ${commit} of ${base}.`,

  copy: 'Copy of the files',
  packages: 'Packages from npm',
  is: {
    waiting: 'Waiting',
    running: 'Running',
    green: 'Green',
    red: 'Red',
    'too long': 'Out of time',
    stopped: 'Stopped',
    unclear: 'Not known',
    'not run': 'Not run',
  } satisfies Each<TrialStep['is']>,
  /** Of the two steps that are not checks. */
  done: 'Done',
  failed: 'Failed',
  took: (ms: number) => {
    const seconds = Math.floor(ms / 1_000);
    if (seconds === 0) return 'less than 1 s';
    const minutes = Math.floor(seconds / 60);
    return `${minutes === 0 ? '' : `${String(minutes)} min `}${String(seconds % 60)} s`;
  },
  printed: 'The end of what it printed',
  printedNothing: 'It printed nothing.',

  /** Why the files were not copied. */
  trouble: {
    'no branch': 'The branch of its profile is no longer on GitHub.',
    'too large': 'The repository is too large to be copied here.',
    'no lockfile': 'There is no package-lock.json beside its package.json.',
    'other packages':
      'Some of its packages do not come from npm’s own address. For now I do not download them.',
    'not copied': 'The files could not be put in the closed environment. Try again.',
  } satisfies Each<Exclude<TrialTrouble['why'], 'github'>>,

  /** What is missing before a container can run. */
  environment: {
    ...closed,
    title: 'Before you try them',
    text: {
      ...closed.text,
      'not known': 'I am checking whether the closed environment is there…',
      'no containers':
        'The checks run in a closed environment, made with WSL, a part of Windows. Here it is missing or too old. In a terminal run wsl --update, or wsl --install if it is not there. Then check again. On Linux they cannot be tried for now.',
      'not prepared':
        'The checks run in a closed environment on this computer. It is made once: it takes a few minutes and about 1 GB of disk.',
    } satisfies Each<Exclude<Closed, 'ready'>>,
  },
};

export type TrialWords = typeof trialEnglish;
