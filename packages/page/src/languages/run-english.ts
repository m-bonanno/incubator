import type {
  Back,
  GaveUp,
  Made,
  Missed,
  PrivateIn,
  RunNow,
  RunStep,
  RunTrouble,
  SendStep,
  WhatItRestsOn,
  WhyNotGoOn,
} from '@monster-oven/core';
import { formatsOf } from './formats.ts';
import { ideaEnglish } from './idea-english.ts';

type Each<T extends string> = Readonly<Record<T, string>>;
type PartOfRun = 'before' | 'test' | 'change' | 'review' | 'text' | 'sending';
type Said = Exclude<
  RunTrouble['why'],
  | 'limit'
  | 'github'
  | 'not green before'
  | 'gave up'
  | 'protected'
  | 'not text'
  | 'other now'
  | 'failed twice'
  | 'cannot send'
  | 'not taken'
  | 'other account'
>;

const { number, time, day } = formatsOf('en-GB', { day: 'numeric', month: 'short' });
const closed = ideaEnglish.environment;

const filesOf = (many: number) => `${number(many)} ${many === 1 ? 'file' : 'files'} changed`;

/** The words of an issue that Claude does, from the button that starts it. */
export const runEnglish = {
  start: 'Start…',
  startOf: (title: string) => `Start “${title}”`,
  startSentence: (name: string) => `${name}. Claude does it on this computer.`,
  happens: 'What happens, if you start',
  parts: {
    before: 'The starting point',
    test: 'Writing the test',
    change: 'The change',
    review: 'The second reading',
    text: 'The description',
    sending: 'To GitHub',
  } satisfies Each<PartOfRun>,
  partsText: {
    before:
      'I try the project as it is now, with no change. If a check does not pass, it stops there.',
    test: 'Claude writes a proof of what the issue asks. It has to fail now: it will pass with the change.',
    change: 'Claude writes it. Then the test and all the checks have to pass.',
    review:
      'Another Claude, which did not write it, reads it again and puts it right. Then I repeat the checks.',
    text: 'Claude writes what changes. Then you read it all: it goes to GitHub only with your yes.',
    sending: 'I make the branch, put the change in it and open the pull request.',
  } satisfies Each<PartOfRun>,
  partIs: {
    waiting: 'Waiting',
    running: 'Under way',
    done: 'Went well',
    failed: 'Went wrong',
    stopped: 'Stopped',
  },
  uses: 'It uses your Claude plan. You can pause it or stop it whenever you want.',
  begin: 'Yes, start',
  toChecks: 'See its checks',
  toProfile: 'Open its profile',
  gone: 'This issue is no longer in “Next”.',
  readAgain: 'Read it again',

  /** For one that was stopped, and is in “Next” again. */
  there: 'There is work already',
  thereText: (files: number) =>
    `You stopped this issue. What was done is still on this computer: ${filesOf(files)}.`,
  thereNotKnown:
    'You stopped this issue. What was done is still on this computer, but I have not read which files Claude changed last.',
  fromThere: 'Go on from there',
  fromZero: 'Begin again…',
  fromZeroTitle: 'Begin again from nothing?',
  fromZeroText:
    'What Claude did for this issue is deleted from this computer, and cannot be brought back. Then it begins from the files as they are now on GitHub.',
  fromZeroAct: 'Delete and begin',
  cannot: {
    text: 'The issue has another text now, so it cannot go on from there.',
    base: 'The repository has another base branch now, so it cannot go on from there.',
    checks: 'The checks of the repository are others now, so it cannot go on from there.',
    history:
      'The history of its base branch was written again on GitHub, so it cannot go on from there.',
    trouble: 'It had ended in a way that cannot go on, so it cannot go on from there.',
  } satisfies Each<WhyNotGoOn>,

  reach: 'What Claude can touch',
  reachText:
    'A copy of the files of this repository, in a closed environment, and Claude’s own service. It cannot reach GitHub, the rest of the internet or the rest of this computer.',
  stays: 'What stays',
  staysText:
    'The copy with the change stays on this computer until you throw it away, or until its pull request is on GitHub.',

  open: 'Open',
  openOf: (title: string) => `Open the work on “${title}”`,
  unreadable:
    'The work under way cannot be read, so no issue starts. I left everything where it is: put the file right, then close and reopen Monster Oven. If you remove it instead, what Claude did is deleted too when you reopen, and cannot be recovered.',

  is: {
    'at work': 'Under way',
    pausing: 'I am pausing it…',
    stopping: 'I am stopping it…',
    waiting: 'Waiting for its turn',
    question: 'A question for you',
    held: 'It has stopped',
    ready: 'Ready to read',
    sending: 'I am sending it to GitHub…',
    opened: 'Its pull request is open',
    stopped: 'You stopped it',
  } satisfies Each<RunNow['is']>,
  /** In place of `held`, when it was the person. */
  paused: 'Paused',
  begins: 'I am getting the work ready',
  looks: 'I am looking at what Claude changed',
  since: (time: string) => `For ${time}. How long is left is not known.`,
  /** `all` is the time in which something of it ran. */
  sinceInAll: (time: string, all: string) =>
    `For ${time}. In all it has worked for ${all}, without the waits. How long is left is not known.`,
  goesOn:
    'You can leave and come back: it goes on as long as Monster Oven is open on the computer. When it waits for you, you find it in “Your turn”.',
  again: 'The first try was not good. This is the second one, and the last.',
  waitsLong: 'Claude is at something else. This goes on by itself when there is a place.',
  pause: 'Pause it',
  stop: 'Stop it',
  /** What the two do, beside their buttons. */
  pauseOrStop:
    'Paused it stays in Work, and another issue can start meanwhile. If you stop it, it goes back to “To triage”. What is done stays on this computer.',
  stopOnly: 'If you stop it, it goes back to “To triage”. What is done stays on this computer.',
  /** The same as a stop, for one that does not go on. */
  aside: 'Put it aside',
  asideText: 'It goes back to “To triage”, and the work stays on this computer.',
  asideFromHere:
    'It goes back to “To triage”, and the work stays on this computer: if you start it again, you can go on from here.',
  notWanted: 'Do you not want it?',
  stoppedText:
    'The issue is no longer in Work, and nothing goes on by itself. What was done is still on this computer. To go on, put the issue in “Next” and start it: you choose whether to go on from there or to begin again.',
  stoppedOnGitHub: {
    asked:
      'A request had already left for GitHub when you stopped it. I am asking by myself whether it arrived. Until I know, this issue does not start again, so that nothing is made twice. If you throw the work away before, look on GitHub for its pull request.',
    branch: 'Its branch is already on GitHub, without the change. I delete nothing there.',
    commit:
      'Its branch is already on GitHub, with the change and no pull request. I delete nothing there.',
  } satisfies Each<'asked' | Made>,
  stoppedList: 'Stopped, with their work kept',
  readyTitle: 'Read it, then decide',
  /** More than a small issue, for what the person has asked for. */
  large: (files: number, lines: number) =>
    `The work has become big: ${number(files)} ${files === 1 ? 'file' : 'files'} and ${number(lines)} changed ${lines === 1 ? 'line' : 'lines'}. Read all of it before you send it.`,
  readyText:
    'Claude has finished, and I saw all the checks pass. At the end you decide whether to send it to GitHub.',
  toSending: 'Go to sending',
  /** When nothing was in conflict. */
  movedText: (wasRead?: boolean) =>
    `Meanwhile others have changed the repository: the change is now on it as it is today, and the checks passed there.${wasRead ? ' It may have other lines than those you had read, so it waits for your yes.' : ''}`,
  /** When Claude had to solve a conflict. */
  solvedText: (wasRead?: boolean) =>
    `Others had changed the same parts of the repository, and Claude has put the two together.${wasRead ? ' So the change may not be the one that you had read.' : ''}`,

  /** What the person wants changed in a finished work. */
  asked: {
    field: 'Do you want to change something first?',
    hint: 'Write it in your own words. Claude changes it, does the checks and the second reading again, and then you read it again. Nothing goes to GitHub.',
    waits: 'Claude is at another issue: this one goes on by itself when it has finished.',
    act: 'Ask for the change',
    /** Beside `act`, as long as something is written. */
    clear: 'Delete the text',
    sendWaits: 'Below you wrote a change: ask for it, or delete the text.',
    toField: 'Go to ask for a change',
    readyText:
      'Claude has finished, and I saw all the checks pass. At the end you send it to GitHub, or ask for a change.',
    since: (time: string, all: string) =>
      `For ${time}. ${all} in all, with the work that you had read already. How long is left is not known.`,
    checksBefore: (many: number) =>
      many === 1
        ? '1 check, before what you asked for'
        : `${number(many)} checks, before what you asked for`,
    partsText: {
      change:
        'Claude does what you asked for. Then the test and all the checks have to pass again.',
      review: 'It is done again, as the change is not the one that was read any more.',
      text: 'Claude writes it again. Then you read it again: it goes to GitHub only with your yes.',
    },
    held: 'Claude tried twice to do what you asked for. The work that you had read already is still here.',
    resumeTwo: 'If you resume, it makes two more tries from here.',
    back: 'Go back to how it was',
    backText:
      'If you go back to how it was, you find the work that you had read already, without this change, and your words in the field.',
    backWaiting:
      'Claude has not begun what you asked for yet. If you go back to how it was nothing is lost: you find the work that you had read already, and your words in the field.',
    backAsk: 'Go back to how it was…',
    backAskText: 'It takes away only what Claude did for this request.',
    /** When nothing was changed for the last one. */
    backAskEarlier:
      'It takes away what Claude did for the last request that has changed something.',
    backTitle: 'Go back to how it was?',
    backSure:
      'What Claude did for your last request is deleted from this computer, and cannot be brought back. You find the work of before, and your words in the field. On GitHub nothing changes.',
    backSureEarlier:
      'What Claude did for the last request that has changed something is deleted from this computer, and cannot be brought back. You find the work of before, and your words in the field. On GitHub nothing changes.',
    /** After `backText` or `backSure`, when it is known. */
    backMoved:
      'Meanwhile others have changed the repository: I first put it on that as it is now and do all the checks again, so it is not ready at once.',
    /** With the words in the field. */
    wentBack: {
      'as it was':
        'It is as it was before your last request. Your words are in the field at the end: change them and ask again, or delete them to send it as it is.',
      'on the new base':
        'It is as it was before your last request, but on the repository as it is now: it may have other lines than those you had read. There I saw all the checks pass. Your words are in the field at the end: change them and ask again, or delete them to send it as it is.',
    } satisfies Each<Back>,
    goesBack:
      'I go back to the work of before your last request. Meanwhile others have changed the repository, so I put it on that as it is now and do all the checks again. Then you read it again.',
    changedTitle: 'Read what has changed, then decide',
    changedText: 'Claude has answered what you asked for, and I saw all the checks pass.',
    yours: 'You asked',
    answer: 'Claude answers',
    /** As the program saw it. */
    lines: 'What has changed since you read it',
    whole: 'From here down there is all the work again, whole.',
    unchangedTitle: 'Claude has changed nothing',
    unchangedText: 'Below it tells you why. The work is still as you had read it.',
    asIdea: 'Open as a new idea…',
    before: 'What you had asked for before',
  },

  sendTitle: 'Do you send it to GitHub?',
  toKnow: (list: string) => `To know first: ${list}.`,
  leftAsIs: (many: number) =>
    many === 1
      ? '1 thing found and left as it is'
      : `${number(many)} things found and left as they are`,
  somethingNotTried: 'something was not tried',
  sendText:
    'It opens a pull request, which is a proposal: whoever sees the repository can read it. It does not enter the project yet: to merge it I ask you for another yes.',
  send: 'Send it to GitHub',
  sendFrom: (branch: string, account: string) =>
    `It goes with your GitHub account “${account}”, in the branch ${branch}. If others have changed the repository meanwhile, first I put the change on it and run all the checks again.`,
  noAccount:
    'I do not know yet which GitHub account it would go out with. I read it within a minute, and then the button is here.',
  privateText: 'I sent nothing. Whoever sees the repository reads what goes to GitHub. You decide.',
  privateIn: {
    title: 'In the title of the pull request',
    text: 'In the text of the pull request',
    branch: 'In the name of the branch',
    file: 'In a file',
  } satisfies Each<PrivateIn['where']>,
  notPrivate: 'It is not private: send it to GitHub',
  sendingText: 'I look once more that all is as it was when I tried the checks, then I send it.',
  sendingWaits:
    'A request had already left. I keep asking by myself whether it arrived, so that nothing is made twice.',
  openedText: (pull: number) =>
    `It is PR ${String(pull)} on GitHub, which runs its checks. You find it in “Checks” as soon as I read it there, usually within a minute, and once they are green in “Your OK”.`,
  justOpened: 'PRs just opened',
  justOpenedText: 'GitHub has just received it. I read its checks in about a minute.',
  cannotSend: {
    mode: (files: string) =>
      `I cannot send files that are programs or links: ${files}. Nothing went to GitHub. Do this issue by hand, or throw it away.`,
    rewritten: (files: string) =>
      `GitHub has these files otherwise than it gave them to me: ${files}. To send them would undo something, so nothing went. Do this issue by hand, or throw it away.`,
    unfit: (files: string) =>
      `For now I cannot give this pull request to Claude: it changes files of the rules, of the packages or that are not text: ${files}. Nothing went to GitHub. Throw this work away: the pull request stays as it is.`,
  },
  notTaken: {
    branch:
      'GitHub did not take the branch, so nothing went. Below is the name that it has at the next try.',
    commit: 'GitHub did not take the commit. The branch is already there, without the change.',
    pull: 'GitHub did not take the pull request. The branch with the change is already there.',
    update: 'GitHub did not take the update, so the pull request is as it was.',
  } satisfies Each<SendStep>,
  gitHubSays: (words: string) => `It says: “${words}”.`,
  notTakenNext: 'When you have put it right, resume: what is there already is not made twice.',

  steps: 'The steps',
  step: {
    test: 'Claude writes the test',
    fails: 'I see the test fail',
    change: 'Claude writes the change',
    base: 'I put the change on the repository as it is now',
    solve: 'Claude solves the conflict',
    review: 'Another Claude reads the change again',
    asked: 'Claude does what you asked for',
    why: 'Claude says what does not go',
    'fails again': 'I see the tests fail again without the change',
    text: 'Claude writes the text of the pull request',
    branch: 'I create the branch on GitHub',
    commit: 'I put the change in it, as one commit',
    pull: 'I open the pull request',
    update: 'I update the pull request, with one commit more',
  } satisfies Each<Exclude<RunStep['what'], 'copy' | 'packages' | 'before' | 'after' | 'last'>>,
  /** In place of `why`, when nothing came. */
  noWhy: 'Claude did not say what does not go',
  check: (name: string) => `Check “${name}”`,
  /** The program does not keep it when it closes. */
  noPrint: 'It printed nothing, or that is gone because Monster Oven was closed.',
  notPassed: (many: number, names: string) =>
    many === 1 ? `The check “${names}” does not pass` : `These checks do not pass: ${names}`,
  howDone: 'How it was done',
  allWell: 'All the steps went well',
  allWellIn: (all: string) => `All the steps went well, in ${all} of work, without the waits`,

  found: 'What the second reading found',
  foundNothing: 'Nothing to put right.',
  foundBy: 'These are the words of Claude, which read the change without having written it.',
  findingIs: { fixed: 'Put right', left: 'Left as it is' },
  because: (why: string) => `Why: ${why}`,
  seeFixed: (many: number) =>
    many === 1 ? 'See the thing put right' : `See the ${number(many)} things put right`,
  serious: 'Serious',
  notTried: 'What was not tried',
  correct: 'Have it corrected',
  accept: 'Go on all the same',
  pullText: 'What changes',
  pullTextOf:
    'On GitHub it is read like this. Claude has written the first part. The last, on how it was tried, is mine: what I saw, and what the second reading says it did.',

  files: filesOf,
  filesSoFar: 'What it has changed until now',
  filesOld:
    'Claude was at work after I last read its files: what it changed since then is not here.',
  fileIs: { new: 'New', changed: 'Changed', deleted: 'Deleted' },
  odd: 'It is a link, or it became a program or is one no more.',
  lines: 'See the lines',
  linesOf: (path: string) => `The lines of ${path}`,
  readingLines: 'Reading the lines…',
  notText: 'It is not text: it has no lines to show.',
  tooMany: 'Its lines are too many to be shown here.',

  throwAway: 'Throw the work away…',
  throwAwayTitle: 'Throw this work away?',
  throwAwayText:
    'What Claude did is deleted from this computer, and cannot be brought back. On GitHub nothing changes.',
  andToTriage: 'The issue goes back to “To triage”.',
  throwAwayAct: 'Throw away',
  claudeSays: 'In Claude’s words:',
  hint: {
    field: 'A hint for Claude, if you have one',
    text: 'In your own words. You can also leave it empty.',
    /** Where Claude stopped by itself. */
    blocked:
      'In your own words. If you leave it empty Claude just tries again, and it can stop again for the same reason.',
  },

  /** Why it stopped, and what the person can do. */
  trouble: {
    paused: 'You paused it. What was done is kept: resume when you want.',
    interrupted:
      'Monster Oven was closed while it was at work. What was done is kept: resume when you want.',
    'signed out': 'Claude needs you to sign in again. What was done is kept.',
    unreachable:
      'Claude could not be reached. Check the connection, then resume: what was done is kept.',
    'no model':
      'Your Claude plan does not have the model of this step: Sonnet writes, and Opus reads again.',
    'no session':
      'Claude’s session could not be taken up again. Resume: a new one goes on from the files as they are.',
    'too long': 'Claude did not finish in time. What was done is kept: resume to go on.',
    unexpected: 'It stopped, and Monster Oven does not know why. Resume to try again.',
    'no skill':
      'The closed environment does not have the skill that leads this step (execute-plan-tasks, self-review or handover), so nothing was asked of Claude.',
    serious:
      'The second reading found something serious that it could not correct. You find it below. You can have it corrected, go on all the same, or put the issue aside.',
    'not ready': 'Claude is not ready on this computer.',
    'not written':
      'The journal could not be written, so nothing more was done. Resume to try again.',
    'not filled': 'The files could not be put where Claude works. Resume to try again.',
    'not copied': 'The files could not be put in the closed environment. Resume to try again.',
    'no packages':
      'The packages of the repository could not be installed. See what was printed, then resume to try again.',
    'no branch': 'The branch of its profile is no longer on GitHub.',
    'too large': 'The repository is too large to be copied here.',
    'no lockfile':
      'There is no package-lock.json beside its package.json, so it cannot be tried here.',
    'other packages':
      'Some of its packages do not come from npm’s own address. For now I do not download them, so it cannot be tried here.',
    'to confirm':
      'The rules of this repository have changed on GitHub. Confirm them again on the first page, then resume.',
    'not ours':
      'In the branch of this issue, on GitHub, there is something that I did not put there. I do not write over it. Look at it there, then decide whether to do this issue by hand or to throw it away.',
    'branch gone':
      'What I had already put on GitHub for this issue is no longer there as I left it. Resume: I make again what is missing.',
    'issue closed':
      'The issue is closed on GitHub, or is no longer there, so nothing more went. If it is still to be done open it again, then resume.',
    'not listed': 'Its repository is no longer in Monster Oven. Add it again, then resume.',
    'already there':
      'Meanwhile the repository got all that this change did, so there is nothing to send. Throw the work away, and close the issue if it is done.',
    'base moves':
      'Twice I put the change on the repository as it was, and each time others changed it while I ran the checks. Nothing went to GitHub. Resume to try again.',
    'branch moved':
      'Somebody has put something else in this pull request, and I do not write over it. Resume: I begin again from what is there now.',
    'pull closed':
      'The pull request is no longer open on GitHub: it was merged or closed. So nothing went. Throw this work away.',
    'no conflict':
      'The pull request is no longer in conflict, so there is nothing to solve. Throw this work away: on GitHub it stays as it is.',
    'change too large':
      'The change is larger than a small issue: more than 10 files or 400 lines. Read it, then throw it away and make the issue smaller.',
  } satisfies Each<Said>,
  /** For a pull request that is open already, in place of those of an issue. */
  ofPull: {
    /** Its way to the page before the merge, and the press. */
    toSolve: 'Have Claude solve it…',
    solve: 'Have Claude solve it',
    solveText: (account: string) =>
      `Claude puts the two changes together on this computer, and asks you when it cannot know what to keep. Another Claude reads it again, and I run all the checks. Then I update this same PR, with the GitHub account “${account}”: whoever sees the repository reads it. Nothing is merged without you.`,
    uses: 'It uses your Claude plan. You can pause it at any time.',
    cannotSolve:
      'For now I can give Claude only the PRs that I have opened from here, into the base branch of the repository.',
    parts: { before: 'The starting point', change: 'The two changes together' },
    partsText: {
      before:
        'I try the project as it is now, without this pull request. If a check does not pass, it stops there.',
      change: 'Claude puts the two together. Then all the checks have to pass.',
      sending: 'I put one commit more in its branch.',
    },
    atWork: 'Its conflict is in “Work”: you see there how it goes.',
    justUpdated: 'I have just updated it. I read its checks in about a minute.',
    opened: 'Its pull request is updated',
    openedText: (pull: number) =>
      `It is PR ${String(pull)} on GitHub, which runs its checks. You find it in “Checks” as soon as I read it there, usually within a minute, and once they are green in “Your OK”. Before you merge it, its page says what Claude has kept.`,
    readyText:
      'The change is on the repository as it is now, and I saw all the checks pass there. Nothing went to GitHub yet.',
    sendTitle: 'Do you update the pull request?',
    sendText:
      'One commit more goes into its branch, after those that are there: whoever sees the repository can read it. To merge it I ask you for another yes.',
    send: 'Update the pull request',
    notPrivate: 'It is not private: update the pull request',
    sendFrom: (branch: string, account: string) =>
      `It goes with your GitHub account “${account}”, in the branch ${branch}.`,
    pauseOnly:
      'Paused it stays in Work, and an issue can start meanwhile. What is done stays on this computer.',
    thrown: 'The pull request stays open on GitHub, as it is.',
    alreadyThere:
      'Meanwhile the repository got all that this change did, so there is nothing to update. Throw this work away, and close the pull request on GitHub if you do not need it.',
    tooLarge:
      'With the conflict solved, the change is larger than a small issue: more than 10 files or 400 lines. Nothing went to GitHub. Throw this work away: the pull request stays as it is.',
    mode: (files: string) =>
      `I cannot send files that are programs or links: ${files}. Nothing went to GitHub. Throw this work away: the pull request stays as it is.`,
    rewritten: (files: string) =>
      `GitHub has these files otherwise than it gave them to me: ${files}. To send them would undo something, so nothing went. Throw this work away: the pull request stays as it is.`,
    otherNow:
      'What this pull request goes into is no longer as it was when I began, so what was done can be wrong. Nothing went to GitHub. Throw this work away, and begin again if it is still in conflict.',
  },
  /** What Claude did of a conflict, in its words. */
  solved: 'How Claude solved the conflict',
  solvedBy: 'These are the words of Claude, which put the two changes together.',
  /** Under words of Claude, with what was put right after them. */
  beforeReading: 'These words are from before the second reading, which then put this right:',
  solvedIn: (files: string) => `Conflict in: ${files}`,
  /** What the program has seen, and not Claude’s word. */
  solvedApart:
    'In these files I could not put the two versions side by side: see whether they ended as you want.',
  staysThere: 'still there',
  goneNow: 'no longer there',
  solvedChecks: 'No file was in conflict, but the checks were not green with the two together',
  otherAccount: (account: string) =>
    `gh is now signed in with the GitHub account “${account}”, and not with the one that you had read here. So nothing more went. If that is right, resume. If not, change account with gh auth switch.`,
  limit: 'Your Claude plan has reached its limit. What was done is kept: resume later.',
  limitUntil: (until: number) =>
    `Your Claude plan has reached its limit. What was done is kept: you can resume from ${time(until)} of ${day(until)}.`,
  notGreenBefore: (names: string) =>
    `Not green on the repository as it is, without this change: ${names}. Put it right there, then resume.`,
  protectedFiles: (files: string) =>
    `Claude changed files that it must not touch: ${files}. Nobody uses this change. Resume to have them put right, or throw it away.`,
  notTextFiles: (files: string) =>
    `What changed in these files cannot be shown, because they are not text: ${files}. So nobody can read this change. Resume to have them put back, or throw it away.`,
  otherNow: {
    text: 'The text of the issue has changed on GitHub since it began, so what was done can be wrong. Put it aside: the issue goes back to “To triage”, where you read the new text.',
    base: 'The repository has another base branch since it began, so what was done can be wrong. Put it aside, and start it again from the new one.',
    checks:
      'The checks of the repository are others since it began, so what I saw is not enough any more. Put it aside, and start it again with the new ones.',
    history:
      'The history of the base branch was written again on GitHub since it began. My branch would bring back what was taken out of it, so nothing more went. Put it aside, then begin it again from nothing.',
    'base gone':
      'On GitHub I no longer find the base branch, or the commit from which it began, so nothing more went. If the branch has another name now, choose it in the profile of the repository. Then put this issue aside, and start it again.',
  } satisfies Each<WhatItRestsOn | 'base gone'>,
  failedTwice: {
    'nothing changed': 'Claude said that it had finished, twice, and had changed nothing.',
    'not only tests': 'Claude was to write only the test, and twice it changed something else.',
    'test passes':
      'Twice the test that Claude wrote was already green without the change, so it proves nothing.',
    'checks red':
      'Claude tried twice, and with the change not all the checks pass. Below you see the second try.',
    'nothing given':
      'Claude said twice that it had finished, and had not given me what I asked for.',
    'still in conflict': 'Twice Claude has left a part of the conflict as it was.',
    'too large now':
      'Twice, with the conflict solved, the change was larger than a small issue: more than 10 files or 400 lines.',
    'other title': 'Twice Claude wrote a title that does not follow the rule of this repository.',
  } satisfies Each<Missed>,
  failedNext: 'Resume for two more tries, or throw it away.',
  projectSafe:
    'Your project has not changed: the problem is only in the copy that Claude works on.',
  gaveUp: {
    'no test':
      'Claude says that this issue cannot have a test. Without one I cannot see that it is done: throw it away, and do it by hand.',
    larger:
      'Claude says that this is not a small issue. Throw it away, and put it in “Next” with a plan.',
    blocked: 'Claude could not go on. Below it says why. Resume to have it try again.',
  } satisfies Each<GaveUp['why']>,

  /** What is missing before Claude can begin. */
  environment: {
    ...closed,
    title: 'Before you start',
    text: {
      ...closed.text,
      'no containers':
        'Claude works in a closed environment, made with WSL, a part of Windows. Here it is missing or too old. In a terminal run wsl --update, or wsl --install if it is not there. Then check again. On Linux no work starts for now.',
    },
  },
};

export type RunWords = typeof runEnglish;
