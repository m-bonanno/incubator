import type {
  Facts,
  FailureKind,
  JournalState,
  Names,
  NotYet,
  Origin,
  Refused,
  Release,
  WaitsFor,
  Way,
  WhyNot,
  WhyUnknown,
} from '@monster-oven/core';
import type { StationName } from '../stations.ts';
import { formatsOf, upperFirst } from './formats.ts';
import { glanceEnglish } from './glance-english.ts';
import { ideaEnglish } from './idea-english.ts';
import { mergeEnglish } from './merge-english.ts';
import { nextEnglish } from './next-english.ts';
import { runEnglish } from './run-english.ts';
import { trialEnglish } from './trial-english.ts';

type Each<T extends string> = Readonly<Record<T, string>>;

// The month in letters: 01/12 is not the same day everywhere.
const { number, time, day } = formatsOf('en-GB', { day: 'numeric', month: 'short' });
const none = (many: number, one: string) =>
  many === 0 ? `no open ${one}s` : `${number(many)} open ${one}${many === 1 ? '' : 's'}`;

/** What a person reads. Its shape is that of every other language: see `italian.ts`. */
export const english = {
  /** As those who speak it call it. */
  name: 'English',
  language: 'Language',

  page: {
    all: 'All',
    allTitle: 'All repositories',
    repository: 'Repository',
    stations: 'Stations',
    add: 'Add a repository',
    first: 'Add your first repository',
    firstText:
      'Its issues (what there is to do) and its pull requests (PRs: the proposed changes) show up here. From here you can also turn an idea into issues. Nothing changes on GitHub until you press the button.',
    version: (version: string) => `Version ${version}`,
    /** Of a station that does not work yet. */
    notThere: 'This part is not there yet',
    notRead: 'Not read yet',
    notReadOf: (names: string) => `Not read yet: ${names}`,
    notReadable: 'cannot be read',
    rulesNotRead: 'The rules on GitHub could not be read again: a change may not show here yet.',
    noState: 'The state cannot be read',
    noProfiles:
      'The saved profiles cannot be read, so you do not see your repositories and you cannot add any. I left the file where it is. If you have a copy of it, put it back in its place: this page goes on by itself. Otherwise take the file away and add the repositories again: the order of “Next” starts again from nothing too.',
    fileIs: (path: string) => `The file is ${path}`,
    open: (issues: number, pulls: number) =>
      upperFirst(`${none(issues, 'issue')}, ${none(pulls, 'PR')}`),
    readToday: (at: number) => `Updated at ${time(at)}`,
    readOn: (at: number) => `Updated on ${day(at)} at ${time(at)}`,
    actionsFor: (name: string) => `Actions for ${name}`,
    profile: 'See the profile',
    takeOff: 'Remove',
    takeOffTitle: (name: string) => `Remove ${name}?`,
    takeOffText: 'Monster Oven forgets its profile. Nothing changes on GitHub.',
    cancel: 'Cancel',
    close: 'Close',
    back: 'Back',
    again: 'Try again',
  },

  station: {
    issues: 'Issues',
    preparation: 'Preparation',
    work: 'Work',
    checks: 'Checks',
    'your ok': 'Your OK',
    merged: 'Merged and released',
  } satisfies Each<StationName>,
  does: {
    issues: 'What there is to do',
    preparation: 'Claude writes what to do and how',
    work: 'One step at a time, always tested',
    checks: 'Proposed changes (PRs), tested by GitHub',
    'your ok': 'Nothing is merged without you',
    merged: 'Each repository releases in its own way',
  } satisfies Each<StationName>,
  /** What the last station does in one repository. */
  releasesHere: {
    'by itself': 'The version comes out by itself',
    'by hand': 'You release the version',
    never: 'No versions come out here',
  } satisfies Each<Release['how']>,
  empty: {
    issues: 'No open issues',
    preparation: 'This part is not there yet.',
    work: 'Nothing here',
    checks: 'No open PRs',
    'your ok': 'No PR waits for you',
    merged: mergeEnglish.merged.none,
  } satisfies Each<StationName>,
  wayBack: {
    red: 'if it is red',
    sentBack: 'if you ask for a change',
    broken: 'if it breaks',
  },
  cards: {
    pulls: 'Open PRs',
    forYou: 'PRs that wait for you',
    allForYou: (station: string) => `The open PRs are all in “${station}”`,
    closedBy: (many: number, names: string) =>
      `${many === 1 ? 'There is already an open PR that closes it' : 'There are already open PRs that close it'}: ${names}`,
    rest: (many: number) => `Show the other ${many === 1 ? 'one' : number(many)}`,
    newest: (here: number, total: number, repository?: string) => {
      const words =
        here === 0
          ? `open but not read: ${number(total)}`
          : here === 1
            ? `here is the newest of ${number(total)}`
            : `here are the newest ${number(here)} of ${number(total)}`;
      return repository === undefined ? upperFirst(words) : `${repository}: ${words}`;
    },
  },

  pull: {
    draft: 'Draft',
    by: (author: string) => `by ${author}`,
    noAuthor: 'deleted account',
    closes: (issues: string) => `closes ${issues}`,
    rules:
      'By the rules you confirmed and those that GitHub has now, read again about every five minutes.',
    onGitHub: 'Open on GitHub',
    whenRed:
      'When one is red, open it on GitHub: there you see what the check printed, and can run it again, put it right or close it. For now Monster Oven does not put it right by itself.',
    whenConflict:
      'No check starts on a PR in conflict, so there is nothing to wait for. If I opened it from here, Claude can solve it: the button is in “Your turn”.',
    whenNotStarted:
      'When a check has not started after a few minutes, look at why on GitHub: it may never start by itself.',
    /** What is still missing when its checks are over. */
    waits: {
      'its author': 'It is a draft: it waits for its author',
      'a change': 'Somebody has asked for a change on GitHub',
      'another approval': 'It waits for the approval of another person',
      'an update': 'First it has to be updated with the base branch',
      'other rules':
        'The approval of another person is missing, and there are other rules that are not checked here: it is merged on GitHub',
      GitHub: 'For now GitHub does not let it be merged, and does not say why',
      'an answer of GitHub': 'GitHub does not say yet whether it can be merged',
      'who can write': 'Your account cannot merge it: it waits for somebody who can write here',
      'your approval': 'An approval is missing on GitHub: you can give it',
      'your ok, with no approval':
        'The approval of another person is missing on GitHub. If the rules allow it, you can merge it all the same',
    } satisfies Each<Exclude<WaitsFor, 'your ok' | 'its state'>>,
    green: 'Checks passed',
    red: (many: number): string => (many > 1 ? `${number(many)} checks failed` : 'A check failed'),
    running: 'Checks going on',
    waiting: 'Waiting',
    noCheck: 'No required check',
    unknown: 'Not known',
    unknownYet: 'Not known yet',
    otherBranch: 'Other branch',
    conflict: 'In conflict',
    cannotMerge: 'It cannot be merged like this',
    conflictUnknown: 'Whether it is in conflict is not known yet',
    goesInto: (branch: string) => `It goes into the branch ${branch}: its checks are not looked at`,
    skipped: (names: string) => `Skipped: ${names}`,
    notFinished: (names: string) => `Not finished: ${names}`,
    notStarted: (names: string) => `Not started: ${names}`,
    checksPassed: 'The checks passed',
    checksRed: (why: string) => `Red checks: ${why}`,
    checksWaiting: (why: string) => `Checks waiting. ${why}`,
    checksUnknown: (why: string) => `The checks are not known: ${why}`,
    appNotTold: (names: string) => `GitHub does not say which app answered ${names}`,
    notCounted: (names: string) => `GitHub may not count the answer of ${names}`,
    whyUnknown: {
      'not read': 'GitHub did not give the checks of this PR',
      'not whole': 'There are too many checks, and not all of them were read',
      'merge has checks': 'GitHub has checks on the test merge too',
      'merge not ready': 'GitHub is preparing the test merge',
      'required not told': 'GitHub does not tell all the checks it requires',
    } satisfies Each<Exclude<WhyUnknown, 'app not told' | 'not counted'>>,
    /** GitHub's words that say why a check did not pass. */
    failed: {
      FAILURE: 'failed',
      ERROR: 'error',
      CANCELLED: 'cancelled',
      TIMED_OUT: 'timed out',
      ACTION_REQUIRED: 'waits for someone to act',
      STALE: 'abandoned',
      STARTUP_FAILURE: 'could not start',
    },
  },

  /** No button goes with these: Monster Oven tries again by itself. */
  notReading: {
    missing:
      'gh, the program with which Monster Oven reads GitHub, was not found. Install it from cli.github.com, then close and reopen Monster Oven.',
    'signed out': 'gh is not signed in to your GitHub account. Run gh auth login in a terminal.',
    refused: 'GitHub does not accept the sign-in of gh. Run gh auth login in a terminal.',
    'bad configuration':
      'gh cannot read its own configuration. Try gh auth status in a terminal: it tells you which file is wrong.',
    'no network': 'GitHub cannot be reached. Monster Oven tries again by itself every minute.',
    'no answer': 'GitHub did not answer in time. Monster Oven tries again by itself every minute.',
    unexpected:
      'The last read of issues and PRs failed, and Monster Oven does not know why. It tries again by itself every minute.',
    'not found':
      'GitHub cannot find this repository any more: it may have been deleted, or your account can no longer see it.',
  } satisfies Each<Exclude<FailureKind, 'limit'>>,
  limitOver: (until?: number) =>
    `The reads that GitHub allows are used up. Monster Oven starts again by itself ${until === undefined ? 'later' : `from ${time(until)}`}.`,
  resting: (until: number) =>
    `Few reads of GitHub are left for this hour. Monster Oven starts again by itself from ${time(until)}.`,

  /** Why the engine gave no answer, or not the one that was asked for. */
  problem: {
    missing:
      'gh, the program with which Monster Oven reads GitHub, was not found. Install it from cli.github.com. If “Try again” is then not enough, close and reopen Monster Oven.',
    'signed out':
      'gh is not signed in to your GitHub account. Run gh auth login in a terminal, then try again.',
    refused:
      'GitHub does not accept the sign-in of gh. Run gh auth login in a terminal, then try again.',
    'bad configuration':
      'gh cannot read its own configuration. Try gh auth status in a terminal: it tells you which file is wrong.',
    'no network': 'GitHub cannot be reached. Check the connection, then try again.',
    'no answer': 'GitHub did not answer in time. Check the connection, then try again.',
    unexpected:
      'The read from GitHub failed, and Monster Oven does not know why. Try again in a while.',
    'not found':
      'GitHub cannot find this repository any more: it may have been deleted, or your account can no longer see it.',
    'not listed': 'This repository is no longer in the list. Go back and choose it again.',
    'look again': 'The rules were read again from GitHub: check them and confirm again.',
    unreadable:
      'The saved profiles cannot be read: until they can, none can be added, changed or removed.',
    'not written':
      'The profiles could not be written to the disk, and nothing has changed. Try again.',
    'to confirm':
      'The rules of this repository have changed on GitHub: confirm them again, then come back.',
    'no journal':
      'The journal cannot be used: to be safe, nothing starts. The first page says why.',
    'not ready': 'Claude is not ready on this computer yet.',
    'moved on': 'It has moved on meanwhile: here it is as it is now.',
    private: 'There is private data: decide about it first.',
    'not saved': 'It could not be written to the disk, and nothing has changed. Try again.',
    'not open': 'This issue is no longer open on GitHub: it was closed, deleted or moved.',
    'has pull':
      'Meanwhile a PR that closes it was opened, so nothing was done. Read it again: there you see which one, and you can put it in “Next” all the same.',
    'read again': 'This text has to be read again before you choose. Go back and open it again.',
    'other order': 'The order has changed in the meantime: see how it is now, then try again.',
    'too many': 'There are already a hundred of this repository: take some out first.',
    'unreadable next': 'The saved order cannot be read: until it can, it cannot be changed.',
    'no environment': 'The closed environment is not ready: make it first, on this page.',
    'already trying':
      'The checks of a repository are already running: wait for them to end, or stop them.',
    'no names':
      'The profile of this repository does not say how branches and PRs are called. You choose it once.',
    'no checks':
      'Nobody has confirmed yet which checks of this repository run here. Without them I could not see that the work is good.',
    'no test':
      'None of the confirmed checks is called “test”. Without one I could not see that the work is good.',
    full: 'Only short issues start for now. One with a plan waits for Preparation, which is not there yet.',
    'at work':
      'Claude does one issue at a time, and is at another now. Wait for it, or pause it in Work.',
    'has work': 'There is work already for this issue: say whether to go on from there.',
    'text changed':
      'Its text has changed on GitHub since you read it, so nothing started. Read it again, then choose again.',
    merging: 'Another pull request is being merged: one at a time. Wait for it to end.',
    'other checks':
      'The checks of the repository have to be read again. Go back and come here again.',
    broken: 'The engine did not answer as it should. Try again.',
  } satisfies Each<Exclude<FailureKind, 'limit'> | Refused | 'broken'>,
  problemLimit: (until?: number) =>
    `The reads that GitHub allows are used up. ${until === undefined ? 'Try again later.' : `You can try again from ${time(until)}.`}`,

  choose: {
    sentence: 'Choose one from your GitHub account.',
    how: 'Type part of the name, then choose.',
    search: 'Search by name',
    noMatch: 'No repository with this name.',
    reading: 'Reading your repositories…',
    notWhole:
      'This list is not complete: an organisation asks you to sign in with its single sign-on, and until you do GitHub does not show its repositories.',
    none: 'This account has no repositories.',
    whyNot: {
      added: 'already added',
      archived: 'archived',
      'no issues': 'issues are turned off',
      'no pull requests': 'pull requests are turned off',
      empty: 'empty',
      'cannot write': 'your account cannot write to it',
    } satisfies Each<WhyNot>,
  },

  form: {
    titleNew: (name: string) => `Add ${name}`,
    titleAdded: (name: string) => `The profile of ${name}`,
    sentence: 'Check how it works, then confirm it all together.',
    readingRepository: 'Reading the rules of this repository…',
    readingBranch: 'Reading the rules of this branch',
    sentenceAdded: 'This is as you confirmed it. If you change something, confirm it again.',
    toCheck: 'To check',
    yourChoices: 'Your choices',
    toldByGitHub: 'Told by GitHub',
    origin: {
      'to choose': 'You choose',
      supposed: 'Suggested',
      chosen: 'Chosen by you',
      confirmed: 'Confirmed',
    } satisfies Each<Origin>,
    pick: 'Choose',
    base: 'Base branch',
    baseDefault: 'It is the default one on GitHub.',
    baseGone: (name: string) => `The branch “${name}” is no longer on GitHub.`,
    baseRenamed: (from: string, to: string) => `On GitHub “${from}” is now called “${to}”.`,
    searchBranch: 'Search for a branch',
    noBranch: 'No branch with this name.',
    way: 'How it is merged',
    ways: {
      squash: 'One commit per PR',
      merge: 'Merge commit',
      rebase: 'All the commits, in a row',
    } satisfies Each<Way>,
    wayDoes: (way: string, does: string) => `“${way}”: ${does}`,
    waysDo: {
      squash: 'the whole change becomes one commit.',
      merge: 'all its commits stay, and one more joins them.',
      rebase: 'all its commits stay, one after the other, with none that joins them.',
    } satisfies Each<Way>,
    waysAllowed: (many: number) => `GitHub allows ${String(many)} ways.`,
    waysPerhaps: (many: number) =>
      `The repository allows ${String(many)} ways, but this branch may forbid some.`,
    wayPerhaps: 'This branch may forbid it: it is not known.',
    release: 'When a version comes out',
    releases: {
      'by itself': 'By itself, after a merge',
      'by hand': 'By hand',
      never: 'Never',
    } satisfies Each<Release['how']>,
    workflow: 'Workflow that releases',
    pickWorkflow: 'Choose the workflow',
    workflowOff: (file: string) => `${file}, off`,
    signs: {
      notTold: 'Which workflows there are is not known.',
      byItself: (file: string) => `There is a release workflow: ${file}.`,
      notByMerge: (file: string) =>
        `There is a release workflow that a merge does not start: ${file}.`,
      off: (file: string) => `There is a release workflow, but it is off: ${file}.`,
      noWorkflow: 'No workflow on this branch.',
      tool: (file: string) => `There is the file of a release tool: ${file}.`,
      released: 'There are tags or releases already.',
      none: 'No sign of a release.',
    },
    names: 'How branches and PRs are called',
    namesAre: {
      conventional: 'With the type in front',
      free: 'With no rule',
    } satisfies Each<Names>,
    namesLike: {
      conventional: 'A PR is “fix: round the total”, and its branch “fix/12-round-the-total”.',
      free: 'A PR is “Round the total”, and its branch “12-round-the-total”.',
    } satisfies Each<Names>,
    otherChecks: 'Other checks',
    checksThatCount: 'Checks that count',
    checksCount: 'They count like those of GitHub.',
    checksNone: 'GitHub requires none. These were seen on the latest PRs.',
    checksPerhaps: 'GitHub may require others: for now it is not known.',
    addCheck: 'Add a check',
    requiredChecks: 'Required checks',
    seeChecks: (many: number) => (many === 1 ? 'See the check' : `See the ${String(many)} checks`),
    app: (id: number) => `App number ${String(id)}`,
    neverGreen: 'No check is required, so no PR of this repository turns green.',
    approvals: 'Required approvals',
    upToDate: 'To be updated before a merge',
    account: 'What you can do',
    accounts: {
      administrator: 'Administrator',
      write: 'Write',
      none: 'You cannot write',
    } satisfies Each<Facts['account']>,
    yes: 'Yes',
    no: 'No',
    noWay: 'None',
    noChecks: 'None',
    noApprovals: 'None',
    unknown: 'Not known',
    atLeast: (many: number) => `At least ${String(many)}`,
    protection: {
      none: 'The branch has no protections.',
      'not offered':
        'GitHub offers no protections for this repository: it is private, on a free plan.',
      'partly hidden':
        'Your account cannot see all the protections: what is missing below is not known.',
      unknown:
        'GitHub gave an answer that Monster Oven does not know: not all the protections are known. Until they are, no PR turns green.',
    } satisfies Each<Exclude<Facts['protection'], 'some'>>,
    notHandled: 'Other limits of GitHub, which Monster Oven does not check',
    unknownRule: 'A rule that Monster Oven does not know',
    mayRefuse: 'GitHub may refuse the merge.',
    /** GitHub's names of rules and settings. */
    rules: {
      branch_name_pattern: 'Branches must have a certain name',
      code_scanning: 'The security scan of the code must pass',
      commit_author_email_pattern: 'The email of who writes a commit must have a certain form',
      commit_message_pattern: 'The message of a commit must have a certain form',
      committer_email_pattern: 'The email of who saves a commit must have a certain form',
      copilot_code_review: 'Copilot reviews the PRs',
      creation: 'Only some people can create this branch',
      deletion: 'Only some people can delete this branch',
      file_extension_restriction: 'Some types of files are forbidden',
      file_path_restriction: 'Some files cannot be changed',
      max_file_path_length: 'The path of a file has a maximum length',
      max_file_size: 'A file has a maximum size',
      merge_queue: 'PRs are merged through a queue of GitHub',
      non_fast_forward: 'The history of this branch cannot be rewritten',
      required_deployments: 'Before it is merged, a PR must be deployed to certain environments',
      required_signatures: 'Commits must be signed',
      update: 'Only some people can change this branch',
      workflows: 'Certain workflows must pass',
      enforce_admins: 'The rules hold for administrators too',
      lock_branch: 'This branch can only be read',
      required_conversation_resolution:
        'Every conversation of a PR must be resolved before it is merged',
      restrictions: 'Only some people can write to this branch',
      bypass_pull_request_allowances: 'Some people can change this branch without a PR',
      dismiss_stale_reviews: 'A new commit cancels the approvals',
      dismiss_stale_reviews_on_push: 'A new commit cancels the approvals',
      dismissal_restrictions: 'Only some people can cancel the approvals',
      require_code_owner_review: 'Those responsible for the files must approve',
      require_code_owner_reviews: 'Those responsible for the files must approve',
      require_last_push_approval: 'Another person must approve the last change',
      required_review_thread_resolution:
        'Every conversation of a PR must be resolved before it is merged',
      required_reviewers: 'Certain people must approve',
    },
    confirm: 'Confirm',
    confirmNew: 'Confirm and add',
    notYet: {
      'no base': 'First choose a branch that exists',
      'cannot write': 'Your account cannot write to this repository',
      'no way left': 'GitHub allows no way of merging on this branch',
      'no way chosen': 'First choose how it is merged',
      'no release': 'First choose when a version comes out',
      'no workflow': 'First choose the workflow that releases',
      // The last two are never held by the form, which offers only what is allowed.
      'way not allowed': 'First choose how it is merged',
      'check not offered': 'First choose the checks again',
    } satisfies Each<NotYet>,
    next: 'What happens next',
    nextText:
      'You see its issues and PRs, and you can turn an idea into issues. Claude can do a short one on this computer: it goes to GitHub only if you say so. A green PR is read and merged from here, and only with your yes.',
    leave: 'If you leave now',
    leaveAdded: 'The profile you confirmed stays.',
    leaveNew: 'Nothing is added. Nothing changes on GitHub.',
  },

  /** The rules that are no longer as they were confirmed. */
  changed: {
    chip: 'To confirm again',
    mark: 'rules to confirm again',
    toConfirm: 'Rules to confirm again',
    held: (many: number) =>
      `${many === 1 ? '1 rule has' : `${String(many)} rules have`} changed on GitHub. Until you confirm, nothing new starts here and nothing is merged.`,
    see: 'See what changed',
    title: (name: string) => `The rules of ${name} have changed`,
    sentence: 'On GitHub they are no longer as you confirmed them.',
    asBefore:
      'On GitHub everything is again as you confirmed it: you have nothing to confirm again.',
    count: (many: number) => (many === 1 ? '1 rule changed' : `${String(many)} rules changed`),
    before: 'Before',
    now: 'Now',
    until:
      'Until you confirm, nothing new starts in this repository and nothing is merged. Its issues and PRs are still read.',
    goesAway: 'If everything on GitHub goes back as it was, this notice goes away by itself.',
    confirm: 'Confirm the new rules',
    open: 'Open on GitHub',
    defaultBranch: 'Default branch on GitHub',
    baseGone: 'It is no longer on GitHub: choose another branch',
    baseRenamed: (to: string) => `It is now called “${to}”`,
    added: (names: string) => `New: ${names}`,
    gone: (names: string) => `No longer there: ${names}`,
    otherValue: (names: string) => `With another value: ${names}`,
    workflowGone: 'The workflow is no longer on this branch',
    workflowOff: 'The workflow is turned off',
    canRelease: (files: string) => `There is something new that can release: ${files}`,
  },

  /** Why nothing starts, when the journal cannot be used. */
  journal: {
    damaged:
      'The journal is damaged and cannot be read. To be safe, nothing starts. You can set it aside and begin again from what GitHub says: the file stays on the computer, but you will have to give your approvals again.',
    newer:
      'The journal was written by a newer version of Monster Oven. To be safe, nothing starts. Open that version.',
    unavailable:
      "The journal cannot be opened or written. To be safe, nothing starts. Check that the disk is not full and that the app's folder can be written to.",
    'led elsewhere':
      'Another Monster Oven engine is still using the journal. To be safe, nothing starts. When it has finished, this one will go on by itself.',
    setAside: 'Set aside',
  } satisfies Each<Exclude<JournalState, 'usable'> | 'setAside'>,

  glance: glanceEnglish,
  idea: ideaEnglish,
  merge: mergeEnglish,
  next: nextEnglish,
  run: runEnglish,
  trial: trialEnglish,
  /** In the text of an issue. */
  written: {
    done: 'Done',
    toDo: 'To do',
    picture: 'Picture, not loaded',
    mark: 'Here is the mark by which Monster Oven finds the issues that it creates.',
  },

  /** The page shown in place of the others when there is no engine. */
  stopped: {
    failed: {
      title: 'The engine did not start',
      text: 'Without the engine Monster Oven cannot show anything. Try to start it again. If that is not enough, close the window and reopen the app: the reason is written in the terminal.',
    },
    lost: {
      title: 'The engine has stopped',
      text: 'What you were seeing is no longer up to date. Start it again to go on.',
    },
    start: 'Start again',
  },
};

export type Words = typeof english;
