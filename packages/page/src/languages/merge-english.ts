import { formatsOf } from './formats.ts';

const { number, time, day, isToday } = formatsOf('en-GB', { day: 'numeric', month: 'short' });
const when = (at: number) => (isToday(at) ? `at ${time(at)}` : `on ${day(at)} at ${time(at)}`);
const checks = (many: number) =>
  many === 1 ? '1 required check' : `${number(many)} required checks`;

/** The version for everybody, short, or `not known`. Undefined when there is none. */
type ForAll = string | undefined;

/** The words of a pull request from the person's yes to the version that holds it. */
export const mergeEnglish = {
  yours: 'yours',
  seeGitHub: 'Open on GitHub',

  card: {
    read: 'Read it, then merge',
    withoutApproval: 'It is merged without the approval of somebody else',
    noApproval: 'Approval missing',
    thenMerge: 'Then you merge it from here',
    approve: 'Approve it on GitHub',
    rulesChanged: (repository: string) =>
      `The rules of ${repository} have changed on GitHub: confirm them again, then merge it`,
    seeRules: 'See the rules',
    merging: 'Being merged',
    yesAt: (at: number) => `You said yes ${when(at)}`,
    yes: 'You said yes',
    notKnown: 'Merge: not known',
    askedAgain:
      'I ask GitHub again every minute. Meanwhile I do not try again, so that it is not merged twice.',
    merged: 'Merged',
    notMerged: (why: string) => `I did not merge it. ${why}`,
  },

  before: {
    reading: 'I am reading it from GitHub…',
    contains: 'What is in it',
    hadRead: 'What you had read',
    closes: (issue: number, title: string) => `Closes the issue #${String(issue)} “${title}”`,
    closesNone: 'Closes no issue',
    files: (many: number) => `${number(many)} ${many === 1 ? 'file' : 'files'} changed`,
    lastChange: (at: number) =>
      isToday(at) ? `Last change today at ${time(at)}` : `Last change ${when(at)}`,
    git: (commit: string, branch: string, way: string | undefined) =>
      `For who uses git: commit ${commit}, into the branch “${branch}”${way === undefined ? '' : `, with “${way}”`}`,
    updated: 'Updated after you opened it',
    updatedText: (at: number, branch: string) =>
      `I put it on “${branch}” again ${when(at)}, because it was in conflict. So it may have other lines than those you had read.`,
    noneSolved:
      'In the end the two went together without changing either of them, and no Claude touched it. The checks passed again.',
    left: 'What the second reading left as it is',
    text: 'The text of who wrote the change',
    noText: 'Who wrote the change did not leave a text.',
    seeChanges: 'See what it changes, on GitHub',
    checks: 'Checks',
    allPassed: (many: number) => `${checks(many)}, ${many === 1 ? 'passed' : 'all passed'}`,
    somePassed: (many: number, skipped: number) =>
      `${checks(many)}: ${number(many - skipped)} passed, ${number(skipped)} skipped`,
    required: (many: number) => checks(many),
    someFailed: (many: number, names: string) => `${checks(many)}. Not passed: ${names}`,
    noCheck: 'This repository requires none: nobody has tried this change.',
    seeChecks: (many: number) => (many === 1 ? 'See the check' : `See the ${number(many)} checks`),
    passed: 'Passed',
    skipped: 'Skipped',
    notPassed: 'Not passed',
    notTried: 'What was not tried',
    wereSkipped: (many: number, names: string) =>
      many === 1
        ? `Skipped: ${names}. It was not tried, but GitHub counts it as passed.`
        : `Skipped: ${names}. They were not tried, but GitHub counts them as passed.`,
    toKnow: 'Good to know',
    onlyChecks:
      'The checks only look at what they are made for. If somebody tried the change by hand, GitHub does not tell: they may have written it in their text.',
  },

  out: {
    beta: 'If you merge it, a beta usually comes out',
    betaFor: (all: ForAll) => {
      if (all === 'not known') {
        return 'A beta is for those who want to try it. To give it to everybody, another yes of yours is needed, later.';
      }
      return all === undefined
        ? 'A beta is for those who want to try it. No version for everybody has come out yet: to make one, another yes of yours is needed, later.'
        : `A beta is for those who want to try it. Everybody else stays on ${all}. To give it to everybody, another yes of yours is needed, later.`;
    },
    byGitHub: (last: string | undefined) =>
      `GitHub makes it, by itself. Its number is known when it is out${last === undefined ? '.' : `: the last one is ${last}.`}`,
    usually: (repository: string) => `“Usually”, because ${repository} may have rules of its own.`,
    version: 'If you merge it, a version for everybody usually comes out',
    versionFor: (repository: string, all: string | undefined) =>
      `In ${repository} no beta comes out of this branch to try it first. If the release succeeds it gets to everybody${all === undefined ? '.' : `, in place of ${all}.`}`,
    nothing: 'If you merge it, usually nothing comes out',
    nothingFor: (last: string | undefined) =>
      `By the title that it will have, it is a kind of change that usually brings out no version.${last === undefined ? '' : ` The last one stays ${last}.`}`,
    notKnown: 'If you merge it, a version may come out',
    notKnownFor: (repository: string, file: string) =>
      `The release of ${repository} starts (${file}), but what it will bring out is not known before.`,
    byHand: 'If you merge it, nothing comes out yet',
    byHandFor: (repository: string) =>
      `In ${repository} you release the version, when you want. This change waits for the next one.`,
    never: 'If you merge it, nothing comes out',
    neverFor: (repository: string) => `No versions come out in ${repository}.`,
    lastFailed: (repository: string, pull: number) =>
      `The last release of ${repository} failed, and PR ${String(pull)} is in no version yet. If this one succeeds, it brings that one too. If what broke is still broken, this one can fail too.`,
    lastHalf: (repository: string) =>
      `The last release of ${repository} failed half way. If what broke is still broken, this one can fail too.`,
    seeFailed: 'See the release that failed',
    yourYes: 'Your yes is enough',
    yourYesText:
      'GitHub would like the approval of another person. The PR is yours, and your account can go past that rule: it does when you press. The checks are still required.',
    missing: 'The approval of somebody else is missing',
    missingText: (repository: string) =>
      `A rule of ${repository} on GitHub asks for it. If you work alone it is normal that it is missing: your account can go past it, and it does if you press. GitHub can still say no, and then nothing is merged.`,
    noUndo: 'Once merged, it cannot be undone from here.',
    merge: 'Merge',
    mergeWithout: 'Merge without the approval',
    mergeForAll: 'Merge and release to everybody',
    by: (account: string) => `The GitHub account “${account}” merges it.`,
    onlyThis:
      'Your yes is only for what you see here. If something changes meanwhile, I stop and tell you.',
  },

  stop: {
    nothing: 'I did not merge anything.',
    readAgain: 'Read it again here',
    checksAgain: 'Read the checks again',
    again: 'Try again',
    changed: 'It has changed since you read it',
    changedText:
      'A change was added to it. Your yes was for the one before: read it again, then decide.',
    account: 'The GitHub account is not the same any more',
    accountText:
      'gh is now signed in with another GitHub account, and not with the one that you had read here. It would have merged it. Read it again: you find the name of who merges it. If you want the one of before, change account with gh auth switch.',
    seeDifferences: 'See the changes on GitHub',
    red: 'A check is not green any more',
    redText: (names: string) =>
      `Not passed: ${names}. It cannot be merged until it is green again: you find it in “Checks”.`,
    repair:
      'On GitHub you see what the check printed, and can run it again. For now I cannot have Claude repair it from here.',
    seeWhy: 'See why on GitHub',
    waiting: 'The checks are not over',
    waitingText: (why: string) => `${why}. When they are green it comes back in “Your OK”.`,
    notKnown: 'The checks are not known',
    notKnownText: (why: string) => `${why}. Without knowing it I do not merge it.`,
    otherState: 'It was not ready any more',
    otherStateText: 'Its checks are not green any more, or it cannot be merged like this.',
    conflict: 'It is in conflict with another change',
    conflictText: (branch: string) =>
      `They touch the same parts. The other one is already in “${branch}”, and GitHub does not know which to keep. Until it is solved no check starts on it.`,
    update: 'It has to be updated first',
    updateText: (branch: string) =>
      `Another change went into ${branch} meanwhile, and GitHub wants them tried together. Open the PR and press “Update branch”: the checks start again, then come back here for your OK.`,
    doUpdate: 'Update it on GitHub',
    oneAtATime: 'I merge one at a time',
    oneText: (pull: string) =>
      `I am merging ${pull} now. When it is over I check this one again, and the button comes back.`,
    closed: 'It was closed',
    closedText:
      'Somebody closed it on GitHub, without merging it. If you still want it, open it again there.',
    mergedAlready: 'It is merged already',
    mergedText:
      'Somebody merged it on GitHub. If a release started from it, you find it in “Merged and released”.',
    rules: 'Confirm the rules again first',
    rulesText: (repository: string) =>
      `The rules of ${repository} have changed on GitHub: confirm them again, then merge it.`,
    notTold: 'An approval is missing, and I had not told you',
    notToldText: (repository: string) =>
      `The rule of ${repository} holds from now, or I did not know it before. You can go past it, but decide knowing it.`,
    draft: 'It is a draft',
    draftText:
      'Who writes it has not finished yet: it can be merged when they say on GitHub that it is ready.',
    change: 'Somebody has asked for a change',
    changeText: 'They asked for it on GitHub. It can be merged when that is settled there.',
    yourApproval: 'Your approval is missing',
    yourApprovalText: 'GitHub asks for it, and you can give it. Then come back here and merge it.',
    otherApproval: 'It needs the approval of somebody else',
    otherApprovalText: (repository: string) =>
      `A rule of ${repository} asks for it, and you cannot go past it. When it is there, the PR is back in “Your OK”.`,
    otherRules: 'This one is merged on GitHub',
    otherRulesText: (repository: string) =>
      `The approval of another person is missing, and ${repository} has other rules that Monster Oven cannot check. Going past the approval would skip them too, so I do not merge it from here.`,
    blocked: 'For now GitHub does not let it be merged',
    blockedText:
      'It does not tell why. Open it on GitHub: what is missing is at the bottom of its page.',
    noAnswer: 'GitHub does not say yet whether it can be merged',
    noAnswerText: 'It is working it out. Usually a few seconds are enough.',
    cannotWrite: 'Your account cannot merge it',
    cannotWriteText: (repository: string) =>
      `It waits for somebody who can write in ${repository}.`,
    refused: 'GitHub did not merge it',
    refusedSaid: (said: string) => `GitHub answers: “${said}”.`,
    refusedThen:
      'Open it on GitHub: if it can be merged there, the button is at the bottom of its page.',
    unreachable: 'GitHub cannot be reached',
    unreachableText:
      'I could not check the PR again before merging it. Check the connection, then try again.',
    github: 'I could not ask GitHub',
    cut: 'I stopped half way',
    cutText:
      'Monster Oven was closed, or GitHub did not answer, after your yes. I checked again on GitHub: it is not merged. If you still want it, read it again and press again.',
    unexpected: 'Something went wrong',
    unexpectedText: 'Monster Oven does not know why. Try again.',
  },

  merged: {
    title: 'Merged PRs',
    none: 'No merged PR',
    waiting: 'Release waiting',
    waitingText: (at: number) => `Merged ${when(at)}. The release has not started yet`,
    late: 'Release not started',
    lateText: (at: number) =>
      `Merged ${when(at)}, but GitHub shows no release that started from it`,
    atWork: 'Release at work',
    startedAt: (at: number) => `Started ${when(at)}`,
    comesOut: {
      beta: 'Usually a beta comes out of it',
      version: 'Usually a version comes out of it',
      nothing: 'Usually nothing comes out of this kind of change',
      'not known': 'What comes out is known at the end',
    },
    seeAtWork: 'How far it is',
    replaced: 'Release replaced',
    replacedText: (pull: number) =>
      `A newer one has started, that of PR ${String(pull)}: if it succeeds it brings this one too`,
    replacedFailed: (pull: number) => `It was in the release of PR ${String(pull)}, which failed`,
    cancelled: 'Release cancelled',
    cancelledText: 'It was cancelled on GitHub: the next release that succeeds brings it too',
    beta: 'Beta out',
    version: 'Version out',
    isIn: (version: string, at: number | undefined) =>
      `It is in ${version}${at === undefined ? '' : `, out ${when(at)}`}`,
    hadFailed: 'Its own release had failed',
    merged: 'Merged',
    nothing: 'Over: no version came out of it',
    never: 'Over: no versions come out here',
    betaFailed: 'Beta not out',
    versionFailed: 'Version not out',
    half: 'Release failed half way',
    failedText: (at: number) => `It is merged, but the release failed ${when(at)}`,
    seeFailed: 'See what to do',
    toRelease: 'To release',
    toReleaseText: 'It is merged, but it is in no version: you release it, on GitHub',
    releases: 'Open the releases on GitHub',
    notKnown: 'Release: not known',
    notKnownText: 'GitHub has not told all that it takes to know. I ask again every minute',
  },

  release: {
    merging: 'It is being merged',
    freeIt: (repository: string) =>
      `Until it is known, no other PR of ${repository} can be merged from here. Those of the other repositories can. If it stays like this, for example because ${repository} is gone or your account cannot open it any more, take ${repository} off Monster Oven: nothing changes on GitHub.`,
    steps: 'The steps',
    merged: 'Merged',
    into: (branch: string) => `Into “${branch}”`,
    release: 'Release',
    releaseOf: (pull: number) => `Release of PR ${String(pull)}`,
    beta: 'Beta out',
    version: 'Version out',
    done: 'Done',
    atWork: 'At work',
    notYet: 'Not yet',
    failed: 'Failed',
    replaced: 'Replaced',
    cancelled: 'Cancelled',
    notOut: 'Not out',
    isHalf: 'Half done',
    notStarted: 'Not started',
    notKnown: 'Not known',
    at: when,
    since: (at: number) => (isToday(at) ? `since ${time(at)}` : `since ${day(at)} at ${time(at)}`),
    isAtWork: 'The release is at work',
    untilOut: 'Until it is out, it is not known.',
    isWaiting: 'The release has not started yet',
    waitingText: 'GitHub starts it by itself, often after it has tried the merge once more.',
    isLate: 'The release has not started',
    lateText:
      'The change is merged, but after an hour GitHub shows no release that started from it. A check that failed after the merge can be the reason: on GitHub you see it.',
    isReplaced: 'A newer release has taken its place',
    replacedText: (pull: number) =>
      `That of PR ${String(pull)} has started, and GitHub has cancelled this one. It is normal. If that one succeeds, it brings this change too.`,
    isCancelled: 'Its release was cancelled',
    cancelledText:
      'The change is merged, and is not lost: the next release that succeeds brings it.',
    betaIsOut: 'The beta is out',
    versionIsOut: 'The version is out',
    betaText: (version: string, all: ForAll) =>
      `It is ${version}, for those who want to try it. ${all === 'not known' ? '' : all === undefined ? 'No version for everybody has come out yet. ' : `Everybody else stays on ${all}. `}To give it to everybody, another yes of yours is needed, later.`,
    versionText: (version: string) => `It is ${version}, and it is for everybody.`,
    hadFailed: (version: string) =>
      `Its own release had failed, but the change came out with a later one: it is in ${version}. There is nothing else to do.`,
    betaNotOut: 'The beta is not out',
    versionNotOut: 'The version is not out',
    stays: (all: string | undefined, beta: string | undefined) =>
      [
        ...(all === undefined ? [] : [`For everybody it stays ${all}.`]),
        ...(beta === undefined ? [] : [`To try, it stays ${beta}.`]),
      ].join(' '),
    half: 'Its release failed half way',
    halfText: (version: string) =>
      `${version} is on GitHub already, but something can be missing, as the files to download.`,
    notLost: 'The change is merged and is not lost: you can take your time.',
    over: 'It is merged, and there is nothing else to wait for',
    nothingText: 'The release is over, and no version came out of this change.',
    neverText: 'No versions come out in this repository.',
    toRelease: 'It is merged, and you release it',
    toReleaseText: 'It is in no version yet: you make the release on GitHub, when you want.',
    isNotKnown: 'What became of its release is not known',
    noNeed: 'No need to wait here',
    noNeedText:
      'GitHub makes the release, not this computer: it goes on even if you close Monster Oven. When it is out, or if it goes wrong, you read it at the top of the first page.',
    lastTook: (minutes: number) =>
      `The last time it took ${minutes === 0 ? 'less than a minute' : minutes === 1 ? 'about a minute' : `about ${number(minutes)} minutes`}.`,
    updates: 'This page updates by itself.',
    youCan: 'What you can do',
    runAgain:
      'First try to start it again, once. You do it on GitHub: “Re-run jobs”, then “Re-run failed jobs”.',
    openRun: 'Open the release on GitHub',
    thenIdea:
      'If it fails again a repair is needed. “New idea” opens with the link to the release that failed: it becomes an issue for Claude.',
    afterHalf:
      'See on GitHub what was left out. To start it again may not be enough, since the version is there already. “New idea” opens with the link to the release that failed: it becomes an issue for Claude.',
    idea: 'New idea',
    ideaText: (pull: number, url: string) => `The release of PR ${String(pull)} failed: ${url}`,
    whatIsOut: 'What came out',
    onGitHub: (repository: string) =>
      `On GitHub you find what is in it, and the files to download if ${repository} has any.`,
    openBeta: 'Open the beta on GitHub',
    openVersion: 'Open the version on GitHub',
  },

  news: {
    yourOk: (many: number) => `${number(many)} ${many === 1 ? 'PR waits' : 'PRs wait'} for your OK`,
    atWork: (repository: string) => `The release of ${repository} is at work`,
    brings: (pull: number, title: string) => `It brings PR ${String(pull)}, “${title}”`,
    betaOut: (version: string, repository: string) => `The beta ${version} of ${repository} is out`,
    versionOut: (version: string, repository: string) =>
      `Version ${version} of ${repository} is out`,
    toTry: (pull: number, title: string) =>
      `It is to be tried, and brings PR ${String(pull)}, “${title}”.`,
    forAll: (pull: number, title: string) =>
      `It is for everybody, and brings PR ${String(pull)}, “${title}”.`,
    stays: (all: string) => `For everybody it stays ${all}.`,
    seeOut: 'See what came out',
    betaNotOut: (repository: string) => `The beta of ${repository} is not out`,
    versionNotOut: (repository: string) => `The version of ${repository} is not out`,
    half: (repository: string) => `The release of ${repository} failed half way`,
    isInHalf: (pull: number, title: string, version: string) =>
      `PR ${String(pull)}, “${title}”, is in ${version}, but something can be missing.`,
    notIn: (pull: number, title: string) =>
      `PR ${String(pull)}, “${title}”, is merged but is in no version yet.`,
  },
};

export type MergeWords = typeof mergeEnglish;
