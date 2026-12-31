import { existsSync } from 'node:fs';
import type { Thing } from '@monster-oven/core';
import { createActs, type ActKind, type Acts, type Asked, type Did } from '../acts.ts';
import { createJournal, realFiles, type Journal } from '../journal.ts';
import { kinds } from './entries.ts';

/** Where it stops for good, to be killed there. */
export type Stop = 'begin' | 'do' | 'end' | 'none';

export interface Acting {
  readonly dataDir: string;
  /** Of the made-up world. */
  readonly url: string;
  readonly quietMs: number;
  readonly stop?: Stop;
  /** The act ends with an error that says these words, and so does each writing while the file is there. */
  readonly broken?: { readonly words: string; readonly while: string };
}

/** A journal, and a made-up act that follows each made-up decision in it. */
export function createActing(
  { dataDir, url, quietMs, stop = 'none', broken }: Acting,
  say: (line: string) => void,
): { readonly journal: Journal; readonly acts: Acts } {
  function stopHere(): void {
    say('stopped');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
  }

  function fail(words: string): never {
    say(`failed with ${String(words.length)} characters`);
    throw new Error(words);
  }

  async function askWorld<Answer>(path: string, values: Record<string, string>): Promise<Answer> {
    const query = new URLSearchParams(values).toString();
    const answer = await fetch(`${url}/${path}?${query}`, { signal: AbortSignal.timeout(20_000) });
    return (await answer.json()) as Answer;
  }

  const kind: ActKind<{ on: Thing; decision: string }> = {
    name: 'first',
    after: 'yes',
    on: ({ on }) => on,
    inputOf: ({ on, decision }) => ({ on, decision }),
    stillMeant: () => Promise.resolve(true),
    do: async ({ decision }, act) => {
      if (stop === 'do') stopHere();
      const did = await askWorld<Did>('do', { act, decision });
      return broken ? fail(broken.words) : did;
    },
    ask: ({ act }) => askWorld<Asked>('ask', { act }),
  };

  const journal = createJournal({
    dataDir,
    kinds,
    log: say,
    files: {
      ...realFiles,
      write: (file, data, ...where) => {
        if (data.includes(`"entry":"${stop}"`)) stopHere();
        if (broken && existsSync(broken.while)) fail(broken.words);
        const written = realFiles.write(file, data, ...where);
        const [, entry] = /"entry":"(\w+)"/.exec(data.toString('latin1')) ?? [];
        if (entry !== undefined) say(entry);
        return written;
      },
    },
  });
  const acts = createActs({ journal, kinds: [kind], quietMs, log: say });
  journal.onUsable(() => {
    say('usable');
  });
  return { journal, acts };
}
