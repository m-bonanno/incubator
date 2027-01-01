import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

export type Folder = 'taken' | 'open' | 'given up';

/**
 * On Windows an app that has ended can hold its folder for minutes more, and Electron says the same
 * of it as of an app that is open. An open one answers by removing `question`, and is not waited for.
 */
export async function waitForFolder(options: {
  readonly question: string;
  readonly take: () => boolean;
  readonly signal: AbortSignal;
  readonly everyMs?: number;
}): Promise<Folder> {
  const { question, take, signal, everyMs = 500 } = options;
  while (!signal.aborted) {
    ask(question);
    if (take()) {
      answer(question);
      return 'taken';
    }
    await wait(everyMs);
    if (!existsSync(question)) return 'open';
  }
  answer(question);
  return 'given up';
}

function ask(question: string): void {
  try {
    writeFileSync(question, '');
  } catch {
    // As on a full disk. It is then not there, as if an open app had answered.
  }
}

export function answer(question: string): void {
  try {
    rmSync(question, { force: true });
  } catch {
    // On Windows another program can be reading it. Who waits asks again.
  }
}
