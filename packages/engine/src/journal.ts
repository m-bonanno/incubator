import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  fsyncSync,
  ftruncateSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  checkEntry,
  createMemory,
  type JournalState,
  type Kinds,
  type Memory,
  type Said,
} from '@monster-oven/core';
import { readJournal, seal, type ReadJournal } from './journal-file.ts';
import { takeLead as takeRealLead, type Lead } from './lead.ts';

/** What the journal asks of the disk, so that a test can make each call fail. */
export interface Files {
  readonly read: (path: string) => Buffer;
  readonly open: (path: string, flags: number) => number;
  readonly size: (file: number) => number;
  readonly truncate: (file: number, length: number) => void;
  readonly write: (
    file: number,
    data: Buffer,
    from: number,
    length: number,
    position: number,
  ) => number;
  readonly flush: (file: number) => void;
  readonly close: (file: number) => void;
  readonly rename: (from: string, to: string) => void;
  readonly remove: (path: string) => void;
  readonly exists: (path: string) => boolean;
}

export const realFiles: Files = {
  read: (path) => readFileSync(path),
  open: (path, flags) => openSync(path, flags, 0o600),
  size: (file) => fstatSync(file).size,
  truncate: ftruncateSync,
  write: writeSync,
  flush: fsyncSync,
  close: closeSync,
  rename: renameSync,
  remove: (path) => {
    rmSync(path, { force: true });
  },
  exists: existsSync,
};

export interface Journal {
  readonly start: () => Promise<void>;
  readonly state: () => JournalState;
  /** What follows from the entries. Empty when the journal has not been read. */
  readonly memory: () => Memory;
  /**
   * Written and flushed, or not written at all. An entry that must not be in a journal is thrown
   * back, with the name of the field only.
   */
  readonly write: (said: Said) => { readonly written: boolean };
  /** Whether a journal that was unavailable can be used again. */
  readonly retry: () => Promise<boolean>;
  /** Keeps a damaged journal under another name, and begins a new one. */
  readonly setAside: () => boolean;
  /** Called at each passage to usable, the first included. */
  readonly onUsable: (listener: () => void) => void;
  readonly stop: () => Promise<void>;
}

const LEAD_MS = 250;
const PROBE_BYTES = 64 * 1024;

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

export function createJournal(options: {
  readonly dataDir: string;
  readonly kinds: Kinds;
  readonly files?: Files;
  readonly takeLead?: (dataDir: string) => Promise<Lead | undefined>;
  readonly now?: () => Date;
  readonly retryMs?: number;
  readonly log?: (line: string) => void;
}): Journal {
  const {
    dataDir,
    kinds,
    files = realFiles,
    takeLead = takeRealLead,
    now = () => new Date(),
    retryMs = 30_000,
    log = console.warn,
  } = options;
  const path = join(dataDir, 'journal.jsonl');
  const probe = join(dataDir, 'journal.probe');
  const listeners: (() => void)[] = [];

  let state: JournalState = 'led elsewhere';
  let started = false;
  let stopped = false;
  let lead: Lead | undefined;
  let timer: NodeJS.Timeout | undefined;
  let retrying: Promise<boolean> | undefined;

  let memory = createMemory();
  let file: number | undefined;
  /** The length up to which the file is good. */
  let keep = 0;
  let lineEnd = false;
  /** The bytes of a failed writing are still there: nothing is read before they are cut. */
  let cutOwed = false;

  function become(next: JournalState, code?: string): void {
    if (stopped) return;
    clearTimeout(timer);
    if (next === 'unavailable') timer = setTimeout(() => void retry(), retryMs);
    if (next === 'led elsewhere') timer = setTimeout(() => void askLead(), LEAD_MS);
    const changed = started ? next !== state : next !== 'usable';
    started = true;
    state = next;
    // The state's name only: an entry, a path or the system's words never reach the log.
    if (changed) log(`journal: ${next}${code === undefined ? '' : ` (${code})`}`);
    if (next === 'usable') for (const listener of listeners) listener();
  }

  /** Whether this engine leads. If not, the state says why. */
  async function hasLead(): Promise<boolean> {
    if (lead) return true;
    let given: Lead | undefined;
    try {
      given = await takeLead(dataDir);
    } catch (error) {
      become('unavailable', codeOf(error));
      return false;
    }
    if (stopped) {
      await given?.release();
      return false;
    }
    if (!given) {
      become('led elsewhere');
      return false;
    }
    lead = given;
    return true;
  }

  async function askLead(): Promise<void> {
    if (await hasLead()) open();
  }

  function open(): void {
    memory = createMemory();
    keep = 0;
    lineEnd = false;
    let found: ReadJournal;
    try {
      files.remove(probe);
      found = readJournal(files.read(path), kinds);
    } catch (error) {
      become(codeOf(error) === 'ENOENT' ? 'usable' : 'unavailable');
      return;
    }
    if (found.state === 'usable') ({ memory, keep, lineEnd } = found);
    become(found.state);
  }

  function openToWrite(): number {
    const opened = files.open(path, constants.O_RDWR | constants.O_CREAT);
    file = opened;
    if (process.platform !== 'win32') {
      // Or a loss of power could take away the name of a new file.
      const folder = files.open(dataDir, constants.O_RDONLY);
      try {
        files.flush(folder);
      } finally {
        files.close(folder);
      }
    }
    return opened;
  }

  function append(line: Buffer): void {
    const to = file ?? openToWrite();
    const size = files.size(to);
    if (size < keep) throw new Error('the journal is shorter than it was');
    if (size > keep) files.truncate(to, keep);
    writeAll(to, line, keep);
    files.flush(to);
  }

  function writeAll(to: number, data: Buffer, position: number): void {
    let done = 0;
    while (done < data.length) {
      const now = files.write(to, data, done, data.length - done, position + done);
      if (now === 0) throw new Error('nothing was written');
      done += now;
    }
  }

  function closeFile(): void {
    const open = file;
    file = undefined;
    if (open === undefined) return;
    try {
      files.close(open);
    } catch {
      // It is not used again.
    }
  }

  function cut(): void {
    if (!cutOwed) return;
    let left: number;
    try {
      left = files.open(path, constants.O_RDWR);
    } catch (error) {
      if (codeOf(error) !== 'ENOENT') throw error;
      cutOwed = false;
      return;
    }
    try {
      if (files.size(left) > keep) files.truncate(left, keep);
      files.flush(left);
    } finally {
      files.close(left);
    }
    cutOwed = false;
  }

  /** Opening a file says nothing of a full disk. */
  function tryDisk(): void {
    const trial = files.open(probe, constants.O_RDWR | constants.O_CREAT);
    try {
      writeAll(trial, Buffer.alloc(PROBE_BYTES, 'x'), 0);
      files.flush(trial);
    } finally {
      files.close(trial);
      files.remove(probe);
    }
  }

  function write(said: Said): { readonly written: boolean } {
    if (stopped || state !== 'usable') return { written: false };
    const entry = checkEntry({ v: 1, at: now().toISOString(), ...said }, kinds);
    if ('refused' in entry) throw new Error(`entry refused: ${entry.refused}`);
    if (!memory.canTake(entry)) throw new Error('entry refused: out of order');
    const line = Buffer.from(`${lineEnd ? '\n' : ''}${seal(entry)}\n`, 'latin1');
    try {
      append(line);
    } catch {
      closeFile();
      cutOwed = true;
      try {
        cut();
      } catch {
        // It stays owed.
      }
      become('unavailable');
      return { written: false };
    }
    keep += line.length;
    lineEnd = false;
    memory.take(entry);
    return { written: true };
  }

  async function tryAgain(): Promise<boolean> {
    if (!(await hasLead()) || stopped) return false;
    try {
      cut();
      tryDisk();
    } catch {
      become('unavailable');
      return false;
    }
    open();
    return state === 'usable';
  }

  function retry(): Promise<boolean> {
    if (stopped || state !== 'unavailable') return Promise.resolve(false);
    retrying ??= tryAgain().finally(() => {
      retrying = undefined;
    });
    return retrying;
  }

  function setAside(): boolean {
    if (stopped || state !== 'damaged') return false;
    const time = now().toISOString().replace(/\D/g, '');
    const nameOf = (n: number) =>
      join(dataDir, `journal-damaged-${time}${n === 1 ? '' : `-${String(n)}`}.jsonl`);
    // Changing a name writes over what has it, on every system.
    let n = 1;
    while (files.exists(nameOf(n))) n++;
    try {
      files.rename(path, nameOf(n));
    } catch (error) {
      // Taken away by hand: nothing is left to keep.
      if (codeOf(error) !== 'ENOENT') return false;
    }
    become('usable');
    return true;
  }

  return {
    start: askLead,
    state: () => state,
    memory: () => memory,
    write,
    retry,
    setAside,
    onUsable: (listener) => {
      listeners.push(listener);
    },
    stop: async () => {
      stopped = true;
      clearTimeout(timer);
      closeFile();
      await lead?.release();
      lead = undefined;
    },
  };
}
