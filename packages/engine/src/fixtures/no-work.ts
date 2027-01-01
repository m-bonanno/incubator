import { createActs } from '../acts.ts';
import { createBox } from '../box.ts';
import { createDrafts } from '../ideas.ts';
import type { Journal } from '../journal.ts';
import { createMerging } from '../merging.ts';
import { createSessions, sessionKinds } from '../sessions.ts';
import type { Work } from '../work.ts';

/** For a journal of a test, whose kinds are made up: on this computer no session can run. */
export function noWork(journal: Journal, dataDir: string): Omit<Work, 'journal'> {
  const box = createBox({ env: {}, cwd: dataDir, program: 'made-up-and-not-there' });
  const acts = createActs({ journal, kinds: [] });
  const sessions = createSessions({ box, kinds: sessionKinds(box), acts });
  return {
    ...{ acts, sessions, drafts: createDrafts(), merging: createMerging() },
    ...{ trialBox: box.trials, issueBox: box.issues },
  };
}
