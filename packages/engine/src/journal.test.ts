import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Said } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { at, begin, end, kinds, thing, yes } from './fixtures/entries.ts';
import { readJournal, seal } from './journal-file.ts';
import { createJournal, realFiles, type Files, type Journal } from './journal.ts';
import type { Lead } from './lead.ts';

let dataDir: string;
let journals: Journal[];
let log: string[];

const path = () => join(dataDir, 'journal.jsonl');
const bytes = () => readFileSync(path(), 'latin1');
const names = () => readdirSync(dataDir).sort();

// The lead has its own tests, with real processes. Here one start follows another at once.
const lead: Lead = { release: () => Promise.resolve() };

type Options = Partial<Parameters<typeof createJournal>[0]>;

async function start(options: Options = {}): Promise<Journal> {
  const journal = createJournal({
    dataDir,
    kinds,
    takeLead: () => Promise.resolve(lead),
    log: (line) => log.push(line),
    ...options,
  });
  journals.push(journal);
  await journal.start();
  return journal;
}

function add(journal: Journal, ...entries: readonly Said[]): void {
  for (const entry of entries) expect(journal.write(entry)).toEqual({ written: true });
}

beforeEach(() => {
  journals = [];
  log = [];
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-journal-'));
});

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(journals.map((journal) => journal.stop()));
  rmSync(dataDir, { recursive: true, force: true });
});

describe('a journal', () => {
  it('makes no file before the first entry', async () => {
    const journal = await start();
    expect(journal.state()).toBe('usable');
    await journal.stop();
    expect(names()).toEqual([]);
    expect(log).toEqual([]);
  });

  it('is read again at the next start', async () => {
    const first = await start();
    add(first, yes(1), begin(2), end(2), begin(3));
    await first.stop();
    const { memory } = await start();
    expect(memory().open()).toMatchObject([begin(3)]);
    expect(memory().decisions()).toMatchObject([yes(1)]);
    expect(
      bytes()
        .trimEnd()
        .split('\n')
        .map((line): unknown => JSON.parse(line)),
    ).toMatchObject([yes(1), begin(2), end(2), begin(3)]);
  });

  it('has flushed an entry before it says that it is written', async () => {
    const seen: string[] = [];
    const files: Files = {
      ...realFiles,
      write: (...args) => {
        seen.push('write');
        return realFiles.write(...args);
      },
      flush: (file) => {
        expect(journal.memory().open()).toEqual([]);
        realFiles.flush(file);
        seen.push('flush');
      },
    };
    const journal = await start({ files });
    add(journal, begin(1));
    // On Linux the folder is flushed first, or a loss of power could take the file's name away.
    expect(seen).toEqual([...(process.platform === 'win32' ? [] : ['flush']), 'write', 'flush']);
    expect(journal.memory().open()).toHaveLength(1);
  });

  it.skipIf(process.platform === 'win32')('can be read by its owner only', async () => {
    add(await start(), begin(1));
    expect(statSync(path()).mode & 0o777).toBe(0o600);
  });

  it('writes the whole of an entry that the system takes in parts', async () => {
    const files: Files = {
      ...realFiles,
      write: (file, data, from, length, position) =>
        realFiles.write(file, data, from, Math.min(length, 50), position),
    };
    add(await start({ files }), begin(1), end(1));
    expect(readJournal(readFileSync(path()), kinds)).toMatchObject({ state: 'usable' });
  });

  it('refuses an entry that holds a text, and tells only the name of the field', async () => {
    const journal = await start();
    add(journal, begin(1));
    const was = bytes();
    const wrong = { ...begin(2), title: 'A made-up title' };
    expect(() => journal.write(wrong)).toThrow(/^entry refused: another field$/);
    expect(() => journal.write({ ...begin(2), kind: 'a/path' })).toThrow(/^entry refused: kind$/);
    expect(bytes()).toBe(was);
    expect(journal.state()).toBe('usable');
  });

  it('refuses an entry that the next start would take for damage', async () => {
    const journal = await start();
    add(journal, begin(1), end(1));
    const was = bytes();
    expect(() => journal.write(end(1))).toThrow(/^entry refused: out of order$/);
    expect(bytes()).toBe(was);
    await journal.stop();
    expect((await start()).state()).toBe('usable');
  });

  it('writes nothing once stopped', async () => {
    const journal = await start();
    await journal.stop();
    expect(journal.write(begin(1))).toEqual({ written: false });
    expect(names()).toEqual([]);
  });

  it('reads 50 MB in less than 5 seconds of the processor, and leaves them as they are', async () => {
    const some: string[] = [];
    for (let n = 1, length = 0; length < 50e6; n++) {
      const two = `${seal(at(begin(n, thing(n))))}\n${seal(at(end(n)))}\n`;
      some.push(two);
      length += two.length;
    }
    writeFileSync(path(), some.join(''));
    const { size, mtimeMs } = statSync(path());
    // By the clock the same reading took from 2 to 9 seconds, by what else the computer was doing.
    const before = process.threadCpuUsage();
    const journal = await start();
    const { user, system } = process.threadCpuUsage(before);
    expect((user + system) / 1000).toBeLessThan(5000);
    expect(journal.state()).toBe('usable');
    expect(statSync(path())).toMatchObject({ size, mtimeMs });
    expect(names()).toEqual(['journal.jsonl']);
  }, 60_000);
});

describe('a last entry cut half way', () => {
  it.each([
    ['a beginning', yes(1), begin(2)],
    ['an end', begin(2), end(2)],
  ])(
    'is left out at each byte, and what comes after can be read: %s',
    async (_, before, last) => {
      const good = `${seal(at(before))}\n`;
      const line = `${seal(at(last))}\n`;
      // Some 800 cuts: the flush is proven above, and takes most of the time.
      const files: Files = { ...realFiles, flush: () => undefined };
      for (let cut = 0; cut < line.length - 1; cut++) {
        for (const tail of ['', '\0'.repeat(512)]) {
          writeFileSync(path(), good + line.slice(0, cut) + tail, 'latin1');
          const journal = await start({ files });
          expect(journal.state()).toBe('usable');
          expect(journal.memory().open()).toHaveLength(before.entry === 'begin' ? 1 : 0);
          add(journal, begin(3, thing(3)));
          await journal.stop();
          for (const again of [await start(), await start()]) {
            expect(again.state()).toBe('usable');
            expect(again.memory().open().at(-1)).toMatchObject(begin(3, thing(3)));
            await again.stop();
          }
          expect(bytes().startsWith(good)).toBe(true);
          expect(bytes().split('\n')).toHaveLength(3);
        }
      }
      expect(log).toEqual([]);
    },
    60_000,
  );

  it('counts when it lacks only its line end, and the next begins on its own line', async () => {
    writeFileSync(path(), `${seal(at(begin(1)))}\n${seal(at(end(1)))}\0\0`, 'latin1');
    const journal = await start();
    expect(journal.memory().open()).toEqual([]);
    add(journal, begin(2));
    expect(bytes().split('\n')).toHaveLength(4);
    await journal.stop();
    expect((await start()).memory().open()).toMatchObject([begin(2)]);
  });
});

const whole = () => `${seal(at(yes(1)))}\n${seal(at(begin(2)))}\n`;
const damagedText = () => whole().replace('1234567', '1234568');
const newerText = () =>
  `${whole()}${seal(at({ ...begin(3), kind: 'third' }))}\n${seal(at(end(3)))}\n`;

describe('a journal that cannot be used', () => {
  it.each([
    ['damaged', damagedText()],
    ['newer', newerText()],
  ])('is %s, and no byte of it changes', async (state, text) => {
    writeFileSync(path(), text, 'latin1');
    const journal = await start();
    expect(journal.state()).toBe(state);
    expect(journal.write(begin(4, thing(4)))).toEqual({ written: false });
    expect(await journal.retry()).toBe(false);
    expect(journal.memory().open()).toEqual([]);
    expect(journal.memory().decisions()).toEqual([]);
    await journal.stop();
    expect(bytes()).toBe(text);
    expect(names()).toEqual(['journal.jsonl']);
    expect(log).toEqual([`journal: ${state}`]);
  });

  it('is unavailable when it is too long to be read', async () => {
    const tooLong = Object.assign(Buffer.alloc(0), {
      toString: () => {
        throw Object.assign(new Error('made up'), { code: 'ERR_STRING_TOO_LONG' });
      },
    });
    const journal = await start({ files: { ...realFiles, read: () => tooLong } });
    expect(journal.state()).toBe('unavailable');
  });

  it('is unavailable with a folder in its place, until the folder is gone', async () => {
    mkdirSync(path());
    const journal = await start();
    expect(journal.state()).toBe('unavailable');
    expect(journal.write(begin(1))).toEqual({ written: false });
    expect(journal.setAside()).toBe(false);
    expect(await journal.retry()).toBe(false);
    expect(names()).toEqual(['journal.jsonl']);
    rmSync(path(), { recursive: true });
    expect(await journal.retry()).toBe(true);
    expect(journal.state()).toBe('usable');
    expect(names()).toEqual([]);
    expect(log).toEqual(['journal: unavailable', 'journal: usable']);
  });

  it('tells each passage to usable, the first included', async () => {
    let times = 0;
    const journal = createJournal({
      dataDir,
      kinds,
      takeLead: () => Promise.resolve(lead),
      log: () => undefined,
    });
    journals.push(journal);
    journal.onUsable(() => times++);
    writeFileSync(path(), damagedText(), 'latin1');
    await journal.start();
    expect(times).toBe(0);
    expect(journal.setAside()).toBe(true);
    expect(times).toBe(1);
  });
});

/** Files whose calls can be made to fail, one at a time. */
function breakable(): { files: Files; break: (name?: keyof Files, half?: boolean) => void } {
  const broken = new Set<keyof Files>();
  let halfWritten = false;
  const full = () => Object.assign(new Error('a made-up message'), { code: 'ENOSPC' });
  const guard =
    <A extends unknown[], R>(name: keyof Files, real: (...args: A) => R) =>
    (...args: A): R => {
      if (broken.has(name)) throw full();
      return real(...args);
    };
  return {
    files: {
      read: guard('read', realFiles.read),
      open: guard('open', realFiles.open),
      size: guard('size', realFiles.size),
      truncate: guard('truncate', realFiles.truncate),
      flush: guard('flush', realFiles.flush),
      close: realFiles.close,
      rename: guard('rename', realFiles.rename),
      remove: realFiles.remove,
      exists: realFiles.exists,
      write: (file, data, from, length, position) => {
        if (!broken.has('write')) return realFiles.write(file, data, from, length, position);
        if (!halfWritten || from > 0) throw full();
        return realFiles.write(file, data, from, Math.floor(length / 2), position);
      },
    },
    break: (name, half = false) => {
      if (name === undefined) broken.clear();
      else broken.add(name);
      halfWritten = half;
    },
  };
}

describe('a writing that fails', () => {
  it.each<[string, readonly (keyof Files)[], boolean]>([
    ['at once', ['write'], false],
    ['half way', ['write'], true],
    ['at the flush', ['flush'], false],
    ['at the flush, and what it left cannot be cut', ['flush', 'truncate'], false],
    ['half way, and what it left cannot be cut', ['write', 'truncate'], true],
    ['at the opening', ['open'], false],
  ])('never counts, %s', async (_, calls, half) => {
    for (const earlier of [0, 1]) {
      if (earlier) {
        const before = await start();
        add(before, yes(1));
        await before.stop();
      }
      const disk = breakable();
      const journal = await start({ files: disk.files });
      const was = earlier ? bytes() : '';
      for (const call of calls) disk.break(call, half);

      expect(journal.write(begin(2))).toEqual({ written: false });
      expect(journal.state()).toBe('unavailable');
      expect(journal.write(yes(3))).toEqual({ written: false });
      expect(journal.memory().open()).toEqual([]);
      expect(await journal.retry()).toBe(false);
      expect(journal.state()).toBe('unavailable');

      disk.break();
      expect(await journal.retry()).toBe(true);
      expect(journal.memory().open()).toEqual([]);
      expect(existsSync(path()) ? bytes() : '').toBe(was);
      add(journal, begin(4));
      await journal.stop();

      const again = await start();
      expect(again.memory().open()).toMatchObject([begin(4)]);
      expect(again.memory().decisions()).toHaveLength(earlier);
      expect(bytes().startsWith(was)).toBe(true);
      await again.stop();
      rmSync(path());
    }
    expect(log.join()).not.toContain('made-up');
  });

  it('is tried again by itself', async () => {
    vi.useFakeTimers();
    const disk = breakable();
    const journal = await start({ files: disk.files });
    disk.break('write');
    expect(journal.write(begin(1))).toEqual({ written: false });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(journal.state()).toBe('unavailable');
    disk.break();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(journal.state()).toBe('unavailable');
    await vi.advanceTimersByTimeAsync(1);
    expect(journal.state()).toBe('usable');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not over while the disk is full, though the file can be opened', async () => {
    const disk = breakable();
    const journal = await start({ files: disk.files });
    add(journal, begin(1));
    disk.break('write');
    expect(journal.write(end(1))).toEqual({ written: false });
    expect(await journal.retry()).toBe(false);
    disk.break();
    expect(await journal.retry()).toBe(true);
    expect(names()).toEqual(['journal.jsonl']);
  });

  it('answers two that try again at once with one trial', async () => {
    const disk = breakable();
    const journal = await start({ files: disk.files });
    disk.break('write');
    journal.write(begin(1));
    disk.break();
    let times = 0;
    journal.onUsable(() => times++);
    expect(await Promise.all([journal.retry(), journal.retry()])).toEqual([true, true]);
    expect(times).toBe(1);
  });

  it('leaves each copy of the file as the beginning of the next', async () => {
    const disk = breakable();
    let copy = '';
    const compare = () => {
      const now = bytes();
      expect(now.startsWith(copy)).toBe(true);
      copy = now;
    };
    for (let n = 1; n < 40; n++) {
      const journal = await start({ files: disk.files });
      add(journal, begin(n, thing(n)));
      compare();
      disk.break(n % 2 ? 'write' : 'flush', n % 3 === 0);
      expect(journal.write(end(n)).written).toBe(false);
      disk.break();
      expect(await journal.retry()).toBe(true);
      compare();
      add(journal, end(n));
      compare();
      await journal.stop();
    }
    expect(copy.trimEnd().split('\n')).toHaveLength(78);
    // It opens 39 journals, and each writes through to the disk, which can be slow.
  }, 30_000);

  it('removes the trial of the disk that a kill left', async () => {
    writeFileSync(join(dataDir, 'journal.probe'), 'x');
    await start();
    expect(names()).toEqual([]);
  });
});

describe('a journal set aside', () => {
  const now = () => new Date('2026-12-31T14:00:00.000Z');

  it('is kept whole under another name, also twice in the same instant', async () => {
    writeFileSync(path(), damagedText(), 'latin1');
    const journal = await start({ now });
    expect(journal.setAside()).toBe(true);
    expect(journal.state()).toBe('usable');
    expect(journal.memory().decisions()).toEqual([]);
    expect(names()).toEqual(['journal-damaged-20261231140000000.jsonl']);
    expect(journal.setAside()).toBe(false);
    add(journal, begin(5));
    await journal.stop();

    appendFileSync(path(), 'made up');
    const second = bytes();
    const again = await start({ now });
    expect(again.state()).toBe('damaged');
    expect(again.setAside()).toBe(true);
    expect(again.memory().open()).toEqual([]);
    const aside = names();
    expect(aside).toEqual([
      'journal-damaged-20261231140000000-2.jsonl',
      'journal-damaged-20261231140000000.jsonl',
    ]);
    const texts = aside.map((name) => readFileSync(join(dataDir, name), 'latin1'));
    expect(texts).toEqual([second, damagedText()]);
  });

  it.each([
    ['whole', whole(), 'usable'],
    ['of a newer version', newerText(), 'newer'],
  ])('is not one that is %s', async (_, text, state) => {
    writeFileSync(path(), text, 'latin1');
    const journal = await start();
    expect(journal.setAside()).toBe(false);
    expect(journal.state()).toBe(state);
    expect(names()).toEqual(['journal.jsonl']);
    expect(bytes()).toBe(text);
  });

  it('is usable again when the damaged file was taken away by hand', async () => {
    writeFileSync(path(), 'made up\n');
    const journal = await start();
    rmSync(path());
    expect(journal.setAside()).toBe(true);
    expect([journal.state(), names()]).toEqual(['usable', []]);
  });

  it('stays damaged when its name cannot be changed', async () => {
    writeFileSync(path(), damagedText(), 'latin1');
    const disk = breakable();
    const journal = await start({ files: disk.files });
    disk.break('rename');
    expect(journal.setAside()).toBe(false);
    expect(journal.state()).toBe('damaged');
    expect(bytes()).toBe(damagedText());
  });
});

describe('a journal that another engine leads', () => {
  it('is not read nor written until the other has ended', async () => {
    writeFileSync(path(), whole(), 'latin1');
    vi.useFakeTimers();
    let held = true;
    const takeLead = vi.fn(() => Promise.resolve(held ? undefined : lead));
    const read = vi.fn(realFiles.read);
    const journal = await start({ takeLead, files: { ...realFiles, read } });
    expect(journal.state()).toBe('led elsewhere');
    expect(journal.write(begin(3))).toEqual({ written: false });
    expect(journal.setAside()).toBe(false);
    expect(await journal.retry()).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read).not.toHaveBeenCalled();
    held = false;
    await vi.advanceTimersByTimeAsync(250);
    expect(journal.state()).toBe('usable');
    expect(journal.memory().open()).toHaveLength(1);
    expect(log).toEqual(['journal: led elsewhere', 'journal: usable']);
  });

  it('begins nothing again when it is stopped while it tries', async () => {
    vi.useFakeTimers();
    const disk = breakable();
    const journal = await start({ files: disk.files });
    disk.break('write');
    journal.write(begin(1));
    const tried = journal.retry();
    await journal.stop();
    expect(await tried).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases a lead that comes after the stop', async () => {
    const later = Promise.withResolvers<Lead>();
    const release = vi.fn(() => Promise.resolve());
    const journal = createJournal({ dataDir, kinds, takeLead: () => later.promise });
    const started = journal.start();
    await journal.stop();
    later.resolve({ release });
    await started;
    expect(release).toHaveBeenCalledOnce();
  });
});

describe('a lead that cannot be asked for', () => {
  const refused = () => {
    const error = Object.assign(new Error('a made-up message'), { code: 'EACCES' });
    return Promise.reject(error);
  };

  it('makes the journal unavailable, and is asked for again', async () => {
    writeFileSync(path(), whole(), 'latin1');
    const read = vi.fn(realFiles.read);
    let answer: () => Promise<Lead | undefined> = refused;
    const journal = await start({ takeLead: () => answer(), files: { ...realFiles, read } });
    expect(journal.state()).toBe('unavailable');
    expect(await journal.retry()).toBe(false);
    expect(read).not.toHaveBeenCalled();
    expect(names()).toEqual(['journal.jsonl']);
    expect(log).toEqual(['journal: unavailable (EACCES)']);
    answer = () => Promise.resolve(lead);
    expect(await journal.retry()).toBe(true);
    expect(journal.memory().open()).toHaveLength(1);
  });

  it('can turn out to be held by another engine', async () => {
    vi.useFakeTimers();
    let answer: () => Promise<Lead | undefined> = refused;
    const journal = await start({ takeLead: () => answer() });
    answer = () => Promise.resolve(undefined);
    expect(await journal.retry()).toBe(false);
    expect(journal.state()).toBe('led elsewhere');
    answer = refused;
    await vi.advanceTimersByTimeAsync(250);
    expect(journal.state()).toBe('unavailable');
    answer = () => Promise.resolve(lead);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(journal.state()).toBe('usable');
  });
});
