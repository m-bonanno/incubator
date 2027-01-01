import type { Closed, CreationWaits, IdeaTrouble, PrivateKind } from '@monster-oven/core';
import { formatsOf } from './formats.ts';

type Each<T extends string> = Readonly<Record<T, string>>;

const { number, time, day } = formatsOf('en-GB', { day: 'numeric', month: 'short' });
const issues = (many: number) => (many === 1 ? '1 issue' : `${number(many)} issues`);

/** From an idea to its issues. */
export const ideaEnglish = {
  new: 'New idea',
  newSentence: 'Write it as it comes. Then I ask you a few questions, one at a time.',
  pick: 'Choose a repository',
  toConfirm: (name: string) => `${name} (rules to confirm again)`,
  yours: 'Your idea',
  begin: 'Start the questions',
  /** Why it cannot begin yet. */
  missing: {
    claude: 'First Claude has to be ready: look above.',
    repository: 'First choose a repository.',
    text: 'First write your idea.',
    shorter: 'First make your idea shorter.',
  },
  inTheEnd: 'In the end there are one or more issues. You read them first. None starts by itself.',
  tooLong: (here: number, most: number) =>
    `Too long: ${number(here)} characters, and the most is ${number(most)}.`,

  list: 'Ideas in progress',
  open: 'Open',
  resume: 'Resume',
  unreadable: 'A saved idea cannot be read. It was left where it is.',
  folderIs: (path: string) => `The folder is ${path}`,
  line: {
    first: 'Claude is reading the repository',
    thinks: 'Claude is thinking',
    waits: 'It waits: Claude is busy with another idea',
    held: 'It has stopped',
    question: 'A question waits for you',
    toRead: (many: number) =>
      many === 0 ? 'Nothing to create: read why' : `${issues(many)} to read`,
    creating: 'The issues are being created',
    waitsGitHub: 'Waiting for GitHub',
    created: (many: number) => `${issues(many)} created`,
  },

  sentence: (name: string) => `Idea for ${name}. You can leave, and come back when you want.`,
  decided: 'Decided already',
  throwAway: 'Throw the idea away…',
  throwAwayTitle: 'Throw this idea away?',
  throwAwayText:
    'What you wrote and answered is deleted from this computer. What is on GitHub already stays there.',
  throwAwayAct: 'Throw it away',
  takeOffText:
    'Its ideas stop where they are and stay here. Nothing more of them is created on GitHub. They can go on if you add it again.',
  canGoOn: 'It can go on from where it was.',
  move: 'Move the idea there',
  moveText:
    'You can move the idea to another repository. Claude reads that one, then prepares the issues again from what you decided.',

  firstLong:
    'Claude is reading the files and the issues of the repository. The first question can take a few minutes.',
  thinksLong: 'Claude is thinking of what comes next.',
  waitsLong: 'Claude is busy with another idea: this one goes on by itself when that one is done.',
  goesOn: 'You can leave this page: it goes on by itself as long as Monster Oven is open.',

  question: (at: number) => `Question ${String(at)}`,
  recommended: (answer: string) => `${answer} (recommended)`,
  why: (why: string) => `Why I recommend the first: ${why}`,
  other: 'Another answer',
  otherText: 'You write it, here below.',
  answer: 'Your answer',
  answerText: 'Also to add something to the one you chose.',
  send: 'Send the answer',
  enoughText:
    'Have you decided enough? I prepare the issues without this answer. You read them before they are created.',
  enough: 'Prepare the issues',

  issues: 'Issues of this idea',
  toRead: (many: number) => `${issues(many)} to read`,
  toReadText: 'Nothing is on GitHub yet. Read them, then create them or say what to change.',
  nothing: 'Nothing to create',
  after: (titles: string) => `It comes after ${titles}`,
  alone: 'It does not depend on others',
  create: (many: number) => (many === 1 ? 'Create the issue' : `Create the ${number(many)} issues`),
  createRest: (many: number) =>
    many === 1 ? 'Create the one left' : `Create the ${number(many)} left`,
  change: 'What should change?',
  changeText: 'Say it in your words. The issues come back here to be read again.',
  askChange: 'Ask for the change',
  changeAsked: 'You asked to change',
  there: 'It is there already',
  thereClosed: 'closed',

  privateTitle: (many: number) =>
    many === 1
      ? 'I found a piece of private data'
      : `I found ${number(many)} pieces of private data`,
  privateText: 'I created nothing. Whoever sees the repository reads its issues. You decide.',
  privateKind: {
    email: 'An email address',
    phone: 'A phone number',
    secret: 'A password or a key',
    path: 'A folder of a computer',
    computer: 'The name of this computer or of its user',
  } satisfies Each<PrivateKind>,
  takeOut: 'Take it out',
  takeOutWords: (found: string) =>
    `Take this private data out of the issues, and leave the rest as it is: ${found}`,
  notPrivate: 'It is not private: create them',

  creating: 'I am creating the issues on GitHub, one after the other.',
  creationWaits: {
    answer: 'GitHub is slow to answer. I am waiting for it.',
    certainty:
      'A request to GitHub was cut off, and that issue can still arrive. I wait half a minute or so, then I look: this way it is not created twice.',
    github: 'I keep trying by myself. No issue is created twice.',
  } satisfies Each<CreationWaits['for']>,
  lastOne:
    'I am only looking whether the issue that was on its way has arrived on GitHub. No other is created.',
  created: (many: number) => `${issues(many)} created`,
  createdText: 'They are on GitHub, among the issues to look at. None starts by itself.',
  openOnGitHub: (name: string) => `Open ${name}`,
  done: 'Done',
  doneText: 'The idea goes away from here. The issues stay on GitHub.',

  /** Why it does not go on, and what the person can do. */
  trouble: {
    limit: 'Your Claude plan has reached its limit.',
    'signed out': 'Claude needs you to sign in again.',
    unreachable: 'Claude could not be reached. Check the connection, then resume.',
    'no model': 'Your Claude plan does not have the model of the interview, Opus.',
    'no session':
      'The interview could not be taken up again. Resume: it begins again from what you decided.',
    'too long': 'Claude did not finish in time. Resume: nothing that you answered is lost.',
    unexpected: 'Claude stopped, and Monster Oven does not know why. Resume to try again.',
    'no skill':
      'The closed environment does not have the interview (grill-me), so it cannot begin.',
    'not ready': 'Claude is not ready on this computer.',
    'not written': 'The journal could not be written, so nothing was done. Try again.',
    'not filled':
      'The files of the repository could not be put in the closed environment. Resume to try again.',
    'too large': 'The repository is too large for the interview.',
    'no question': 'Claude answered with no question for you, twice. Resume to try again.',
    'not created':
      'GitHub did not create this issue. Nothing was lost: try again, or look at the repository on GitHub.',
    'not listed':
      'Its repository is no longer in Monster Oven, so this idea has stopped. To go on there, add it again.',
  } satisfies Each<Exclude<IdeaTrouble['why'], 'github'>>,
  limitUntil: (until: number) =>
    `Your Claude plan has reached its limit. You can resume from ${time(until)} of ${day(until)}.`,

  /** What is missing before Claude can be asked. */
  environment: {
    title: 'Before you begin',
    text: {
      'not known': 'I am checking whether Claude is ready…',
      'no containers':
        'Claude works in a closed environment, made with WSL, a part of Windows. Here it is missing or too old. In a terminal run wsl --update, or wsl --install if it is not there. Then check again. On Linux there are no ideas for now.',
      'not prepared':
        'Claude works in a closed environment on this computer, where it sees one repository and nothing else. It is made once: it takes a few minutes and about 1 GB of disk.',
      preparing: 'I am making the closed environment. It can take a few minutes.',
      'preparing failed':
        'The closed environment could not be made. Check the connection and the space on the disk, then try again.',
      'signed out':
        'Sign in to Claude with its own command: a window opens, and you follow what it says. Monster Oven never sees your password.',
      'signing in':
        'Finish in the window that opened. If the browser does not open by itself, hold Ctrl and click the address in that window, or copy it into your browser. If the browser gives you a code, paste it in the window and press Enter. Then this page goes on by itself. To stop, close the window.',
      unexpected: 'The closed environment did not answer as it should. Check again in a moment.',
    } satisfies Each<Exclude<Closed, 'ready'>>,
    prepare: 'Make the environment',
    signIn: 'Sign in to Claude',
    look: 'Check again',
  },
};

export type IdeaWords = typeof ideaEnglish;
