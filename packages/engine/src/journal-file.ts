import { crc32 } from 'node:zlib';
import { checkEntry, createMemory, type Kinds, type Memory } from '@monster-oven/core';

const sumOf = (text: string) => crc32(text).toString(16).padStart(8, '0');

/**
 * The line of an entry. Its sum tells a changed byte that JSON alone would take as good, and tells
 * a damaged entry from one written by a newer version.
 */
export function seal(entry: object): string {
  const text = JSON.stringify(entry);
  return `${text.slice(0, -1)},"crc":"${sumOf(text)}"}`;
}

/** What the line holds, or undefined when it is not whole. */
export function readLine(line: string): unknown {
  const [, body, sum] = /^(\{.*),"crc":"([0-9a-f]{8})"\}$/.exec(line) ?? [];
  if (body === undefined || sumOf(`${body}}`) !== sum) return undefined;
  try {
    return JSON.parse(`${body}}`);
  } catch {
    return undefined;
  }
}

const START = '{"v":';

/** What a writing that stopped half way leaves, and nothing else. */
function isCut(tail: string): boolean {
  return (
    /^[\x20-\x7e]*$/.test(tail) &&
    (tail.startsWith(START) || START.startsWith(tail)) &&
    // The end of a whole entry: another is joined to it, or its bytes have changed.
    !/,"crc":"[0-9a-f]{8}"\}/.test(tail)
  );
}

export interface ReadJournal {
  readonly state: 'usable' | 'damaged' | 'newer';
  /** The length up to which the file is good. */
  readonly keep: number;
  /** Whether the next writing has to put a line end first. */
  readonly lineEnd: boolean;
  readonly memory: Memory;
}

export function readJournal(bytes: Buffer, kinds: Kinds): ReadJournal {
  // The entries are ASCII, and any other byte stays one character.
  const text = bytes.toString('latin1');
  const lastLine = text.lastIndexOf('\n') + 1;
  const lines = text.slice(0, lastLine).split('\n').slice(0, -1);
  const tail = text.slice(lastLine).replace(/\0+$/, '');
  const memory = createMemory();
  const damaged: ReadJournal = { state: 'damaged', keep: 0, lineEnd: false, memory };

  const lineEnd = readLine(tail) !== undefined;
  if (lineEnd) lines.push(tail);
  else if (!isCut(tail)) return damaged;

  let newer = false;
  let sense = true;
  for (const line of lines) {
    const value = readLine(line);
    if (value === undefined) return damaged;
    // The end of an act whose beginning is not known here would look like damage, and is not.
    if (newer) continue;
    const entry = checkEntry(value, kinds);
    if ('refused' in entry) newer = true;
    else sense &&= memory.take(entry);
  }
  if (!sense) return damaged;
  const keep = lineEnd ? lastLine + tail.length : lastLine;
  return { state: newer ? 'newer' : 'usable', keep, lineEnd, memory };
}
