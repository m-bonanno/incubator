import { createActs, type ActKind, type Acts } from './acts.ts';
import type { Box } from './box.ts';
import type { Gh } from './gh.ts';
import { createDrafts, type Drafts } from './ideas.ts';
import { CREATE_ISSUE, issueKind } from './issues.ts';
import { createJournal, type Journal } from './journal.ts';
import { START_ISSUE } from './runs.ts';
import type { IssueBox, TrialBox } from './trial-box.ts';
import { createSessions, sessionKinds, type Sessions } from './sessions.ts';

/** What the engine does in the world, and the journal that it writes it in. */
export interface Work {
  readonly journal: Journal;
  readonly acts: Acts;
  readonly sessions: Sessions;
  readonly drafts: Drafts;
  readonly trialBox: TrialBox;
  readonly issueBox: IssueBox;
}

/** All the kinds of act of the program, known to the journal before it is read. */
export function createWork(options: {
  readonly dataDir: string;
  readonly gh: Gh;
  readonly box: Box;
  readonly quietMs?: number;
  readonly log?: (line: string) => void;
}): Work {
  const { dataDir, gh, box, ...more } = options;
  const drafts = createDrafts();
  const kinds = sessionKinds(box);
  const issue = issueKind({
    gh,
    draftOf: (draft) => drafts.of(draft),
    onFailure: (draft, failure) => drafts.failures.set(draft, failure),
  });
  const all = [kinds.start, kinds.stop, issue] as readonly ActKind<unknown>[];
  const journal = createJournal({
    dataDir,
    ...(more.log ? { log: more.log } : {}),
    kinds: {
      acts: new Set(all.map(({ name }) => name)),
      decisions: new Map([
        [CREATE_ISSUE, ['text']],
        [START_ISSUE, ['size', 'text']],
      ]),
    },
  });
  const acts = createActs({ journal, kinds: all, ...more });
  const sessions = createSessions({ box, kinds, acts });
  return { journal, acts, sessions, drafts, trialBox: box.trials, issueBox: box.issues };
}
