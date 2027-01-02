import type { Language } from '@monster-oven/core';
import { createActs, type ActKind, type Acts } from './acts.ts';
import type { Box } from './box.ts';
import type { Gh } from './gh.ts';
import { createDrafts, type Drafts } from './ideas.ts';
import { CREATE_ISSUE, issueKind } from './issues.ts';
import { createJournal, type Journal } from './journal.ts';
import { SOLVE_PULL, START_ISSUE } from './runs.ts';
import { createMerging, MERGE_PULL, mergeKind, type Merging } from './merging.ts';
import { createSendings, SEND_CHANGE, sendKinds, UPDATE_PULL, type Sendings } from './sending.ts';
import type { IssueBox, TrialBox } from './trial-box.ts';
import { createSessions, sessionKinds, type Sessions } from './sessions.ts';

/** What the engine does in the world, and the journal that it writes it in. */
export interface Work {
  readonly journal: Journal;
  readonly acts: Acts;
  readonly sessions: Sessions;
  readonly drafts: Drafts;
  readonly merging: Merging;
  readonly sendings: Sendings;
  readonly trialBox: TrialBox;
  readonly issueBox: IssueBox;
}

/** All the kinds of act of the program, known to the journal before it is read. */
export function createWork(options: {
  readonly dataDir: string;
  readonly gh: Gh;
  readonly box: Box;
  readonly language: () => Language;
  readonly quietMs?: number;
  readonly log?: (line: string) => void;
}): Work {
  const { dataDir, gh, box, language, ...more } = options;
  const drafts = createDrafts();
  const kinds = sessionKinds(box);
  const issue = issueKind({ gh, drafts });
  const sendings = createSendings();
  const sending = sendKinds({ gh, box: box.issues, sendings });
  const merging = createMerging();
  const merge = mergeKind({ gh, merging });
  const all = [kinds.start, kinds.stop, issue, ...sending, merge] as readonly ActKind<unknown>[];
  const journal = createJournal({
    dataDir,
    ...(more.log ? { log: more.log } : {}),
    kinds: {
      acts: new Set(all.map(({ name }) => name)),
      decisions: new Map([
        [CREATE_ISSUE, ['text']],
        [START_ISSUE, ['size', 'text']],
        [MERGE_PULL, ['commit']],
        [SEND_CHANGE, ['text']],
        [SOLVE_PULL, ['commit']],
        [UPDATE_PULL, ['text']],
      ]),
    },
  });
  const acts = createActs({ journal, kinds: all, ...more });
  const sessions = createSessions({ box, kinds, acts, language });
  return {
    journal,
    acts,
    sessions,
    drafts,
    sendings,
    merging,
    trialBox: box.trials,
    issueBox: box.issues,
  };
}
