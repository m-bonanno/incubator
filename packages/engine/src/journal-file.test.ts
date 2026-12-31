import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { at, begin, end, id, kinds, thing, yes } from './fixtures/entries.ts';
import { readJournal, readLine, seal } from './journal-file.ts';

const read = (text: string) => readJournal(Buffer.from(text, 'latin1'), kinds);
const first = seal(at(begin(1)));
const last = seal(at(end(1)));
const swapped = (line: string) => line.replace('1234567', '1234568');
/** Written by a program that knew more, so its sum is right. */
const unknown = (entry: object) => seal({ v: 1, at: '2026-12-31T14:00:00.000Z', ...entry });

describe('a line of the journal', () => {
  it('begins with its version, ends with its sum, and is JSON by itself', () => {
    expect(first).toMatch(/^\{"v":1,"at":"2026-12-31T14:00:00\.000Z",.*,"crc":"[0-9a-f]{8}"\}$/);
    expect(JSON.parse(first)).toMatchObject({ v: 1, ...begin(1) });
  });

  it('is read back as it was', () => {
    expect(readLine(first)).toEqual(at(begin(1)));
  });

  it.each([
    ['a changed digit', swapped(first)],
    ['no sum', JSON.stringify(at(begin(1)))],
    ['another line joined to it', first + last],
    ['nothing in it', ''],
  ])('is not read with %s', (_, line) => {
    expect(readLine(line)).toBeUndefined();
  });

  it('is not read when its sum is right and it is no JSON', () => {
    expect(readLine(`{no,"crc":"${crc32('{no}').toString(16).padStart(8, '0')}"}`)).toBeUndefined();
  });
});

describe('a journal that can be used', () => {
  it('is empty at first', () => {
    const found = read('');
    expect(found).toMatchObject({ state: 'usable', keep: 0, lineEnd: false });
    expect(found.memory.open()).toEqual([]);
  });

  it('tells what follows from its entries', () => {
    const text = `${first}\n${seal(at(begin(2, thing(8))))}\n${last}\n`;
    const found = read(text);
    expect(found).toMatchObject({ state: 'usable', keep: text.length, lineEnd: false });
    expect(found.memory.open()).toEqual([at(begin(2, thing(8)))]);
  });

  it.each(['', '\0'.repeat(512)])('counts a last entry that lacks only its line end', (tail) => {
    const found = read(`${first}\n${last}${tail}`);
    const keep = first.length + 1 + last.length;
    expect(found).toMatchObject({ state: 'usable', keep, lineEnd: true });
    expect(found.memory.open()).toEqual([]);
  });

  it.each(['', '\0'.repeat(512)])('leaves out a last entry cut at any byte', (tail) => {
    for (let cut = 0; cut < last.length; cut++) {
      const found = read(`${first}\n${last.slice(0, cut)}${tail}`);
      expect(found).toMatchObject({ state: 'usable', keep: first.length + 1, lineEnd: false });
      expect(found.memory.open()).toEqual([at(begin(1))]);
    }
  });
});

describe('a damaged journal', () => {
  it.each([
    ['bytes changed in the middle', `${swapped(first)}\n${last}\n`],
    ['two entries joined on a line', `${first}${last}\n${seal(at(yes(3)))}\n`],
    ['two entries joined on the last line', `${first}${last}`],
    ['a whole entry with a cut one joined to it', `${first}\n${last}${first.slice(0, 60)}`],
    ['a last entry with a changed byte', `${first}\n${swapped(first)}`],
    ['a last entry with a changed byte, and its line end', `${swapped(first)}\n`],
    ['letters after the last entry', `${first}\nmade up`],
    ['other bytes after the last entry', `${first}\n\xff\xfe\x01`],
    ['zeros with a byte after them', `${first}\n\0\0\0x`],
    ['zeros in the middle', `${first}\n\0\0\0\n${last}\n`],
    ['an empty line', `${first}\n\n${last}\n`],
    ['an end with no beginning', `${last}\n`],
    ['two ends of one act', `${first}\n${last}\n${last}\n`],
    ['a changed line, and an entry to come', `${unknown({ entry: 'new' })}\n${swapped(first)}\n`],
  ])('has %s', (_, text) => {
    expect(read(text).state).toBe('damaged');
  });
});

describe('the journal of a newer version', () => {
  const later = { ...begin(1), kind: 'third' };
  it.each([
    ['an act of a kind not known', [later]],
    ['such an act and its end', [later, end(1)]],
    [
      'a reason not known, and what the world said after',
      [
        begin(1),
        { ...end(1), outcome: 'failed', reason: 'new' },
        { entry: 'world', act: id(1), happened: true },
      ],
    ],
    ['an entry not known', [{ entry: 'new' }]],
    ['a field more', [{ ...begin(1), more: 1 }]],
    ['another version', [{ ...begin(1), v: 2 }]],
  ])('has %s', (_, entries) => {
    expect(read(entries.map((entry) => `${unknown(entry)}\n`).join('')).state).toBe('newer');
  });
});
