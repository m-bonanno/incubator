import type { Closed, OwnChecks, TrialResult, TrialStep, TrialTrouble } from '@monster-oven/core';
import { formatsOf } from './formats.ts';
import { ideaEnglish } from './idea-english.ts';

type Each<T extends string> = Readonly<Record<T, string>>;

// The month in letters: 01/12 is not the same day everywhere.
const { time, day } = formatsOf('en-GB', { day: 'numeric', month: 'short' });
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
    'What they print stays on this computer, until you close Monster Oven. The copy is deleted at the end, or when you close Monster Oven. If the program is cut off, at its next start.',

  choose: 'Which ones run?',
  chooseText: 'I ticked those that look like checks by their name. You confirm once.',
  chooseAgain: 'Those that you confirmed are ticked.',
  chooseLabel: 'Commands of its package.json',
  chooseNone: 'Tick at least one.',
  confirm: 'Confirm',
  reading: 'Reading the checks from GitHub…',
  noScripts:
    'This project has no commands to check itself. They go in its file package.json. Once there is one on GitHub, come back here.',
  cannot: {
    'no branch': 'The branch of its profile is no longer on GitHub. Choose another in the profile.',
    'not node':
      'For now I can only try projects made with JavaScript and npm, and this does not look like one. You have nothing to do: the rest of Monster Oven works all the same.',
    'no lockfile':
      'The file package-lock.json is missing: it says which packages to download. The project can make it with npm install. Once it is on GitHub, come back here. Projects that use pnpm or yarn cannot be tried for now.',
    'not readable':
      'The file package.json, where its commands are, cannot be read. It may have a mistake in it. Once it is put right on GitHub, come back here.',
  } satisfies Each<Exclude<OwnChecks['is'], 'there'>>,

  ready: 'To be tried',
  readyText: (names: string) => `These will run, one after the other: ${names}.`,
  try: 'Try the checks',
  toIssue: 'Back to the issue',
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
  today: (at: number) => `today at ${time(at)}`,
  on: (at: number) => `on ${day(at)} at ${time(at)}`,
  onCommit: (commit: string, base: string) => `on commit ${commit} of ${base}`,
  tried: (when: string, on: string | undefined) =>
    `Tried ${when}${on === undefined ? '' : ` ${on}`}.`,
  /** It begins with when. */
  cut: (when: string) =>
    `${when} the checks were cut off: Monster Oven was closed before their end. It is not known how they went.`,
  see: 'See them',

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
  maybeClosed:
    'It can be red only because of the closed environment: there is no internet in there, and the install scripts of the packages do not run.',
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
        'The checks run in a closed environment on this computer. Making it takes a few minutes and about 1 GB of disk. After an update of Monster Oven it may have to be made again.',
    } satisfies Each<Exclude<Closed, 'ready'>>,
  },
};

export type TrialWords = typeof trialEnglish;
