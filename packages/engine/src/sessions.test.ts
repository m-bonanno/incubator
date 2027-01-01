import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Ended } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createActs, type Acts } from './acts.ts';
import { id } from './fixtures/entries.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { createJournal, type Journal } from './journal.ts';
import { createSessions, LIMITS, sessionKinds, type Sessions, type Turn } from './sessions.ts';

let dataDir: string;
let made: ReturnType<typeof pretendBox>;
let journal: Journal;
let acts: Acts;
let sessions: Sessions;

const files = () => Promise.resolve(Buffer.from('made-up'));
const turn = (n: number, more: Partial<Turn> = {}): Turn => ({
  repository: 7,
  session: id(n),
  model: 'made-up',
  skill: 'grill-me',
  text: 'made-up words',
  ...more,
});

async function open(limits: Partial<typeof LIMITS> = {}): Promise<void> {
  const all = { ...LIMITS, againMs: 5, ...limits };
  const kinds = sessionKinds(made.box, all);
  journal = createJournal({
    dataDir,
    kinds: { acts: new Set([kinds.start.name, kinds.stop.name]), decisions: new Map() },
    log: () => undefined,
  });
  acts = createActs({
    journal,
    kinds: [kinds.start, kinds.stop],
    quietMs: 20,
    log: () => undefined,
  });
  sessions = createSessions({ box: made.box, kinds, acts, limits: all });
  await journal.start();
}

async function close(): Promise<void> {
  sessions.stop();
  acts.stop();
  await journal.stop();
}

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-sessions-'));
  made = pretendBox();
  await open();
});
afterEach(async () => {
  await close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('the closed environment', () => {
  it.each([
    ['no containers', () => made.box.canRun.mockResolvedValue(false)],
    ['not prepared', () => (made.settings.prepared = false)],
    ['signed out', () => (made.settings.signedIn = false)],
    ['ready', () => undefined],
    ['unexpected', () => made.box.isPrepared.mockRejectedValue(new Error('made-up'))],
  ])('is "%s"', async (is, when) => {
    expect(sessions.environment()).toBe('not known');
    when();
    await sessions.look();
    expect(sessions.environment()).toBe(is);
  });

  it('is made when the person asks for it, once', async () => {
    made.settings.prepared = false;
    made.settings.signedIn = false;
    const isMade = Promise.withResolvers<boolean>();
    made.box.prepare.mockImplementation(() => {
      made.settings.prepared = true;
      return isMade.promise;
    });
    sessions.prepare();
    sessions.prepare();
    await sessions.look();
    expect(sessions.environment()).toBe('preparing');
    isMade.resolve(true);
    await vi.waitFor(() => {
      expect(sessions.environment()).toBe('signed out');
    });
    expect(made.box.prepare).toHaveBeenCalledOnce();
  });

  it('says that it could not be made', async () => {
    made.box.prepare.mockRejectedValue(new Error('made-up'));
    sessions.prepare();
    await vi.waitFor(() => {
      expect(sessions.environment()).toBe('preparing failed');
    });
  });

  it('is ready after the sign-in, and signed out when its window was only closed', async () => {
    made.settings.signedIn = false;
    made.box.signIn.mockResolvedValueOnce();
    sessions.signIn();
    expect(sessions.environment()).toBe('signing in');
    await vi.waitFor(() => {
      expect(sessions.environment()).toBe('signed out');
    });
    sessions.signIn();
    await vi.waitFor(() => {
      expect(sessions.environment()).toBe('ready');
    });
  });
});

describe('a turn of a session', () => {
  it('begins with the files of the repository, then goes on in the same container', async () => {
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'done' });
    expect(await sessions.turn(turn(1, { text: 'more' }))).toEqual({ how: 'done' });
    expect(made.box.fill).toHaveBeenCalledOnce();
    expect(made.runs).toHaveLength(1);
    expect(made.runs[0]?.told).toEqual([
      { do: 'begin', session: id(1), resume: false, model: 'made-up', skill: 'grill-me' },
      { do: 'say', text: 'made-up words' },
      { do: 'say', text: 'more' },
    ]);
  });

  it('takes up again a session whose container has ended', async () => {
    await sessions.turn(turn(1, { files }));
    made.runs[0]?.ends();
    await sessions.turn(turn(1));
    expect(made.runs).toHaveLength(2);
    expect(made.runs[1]?.told[0]).toMatchObject({ do: 'begin', resume: true });
  });

  it('starts nothing when the environment is not ready', async () => {
    made.settings.signedIn = false;
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'not ready' });
    expect(made.runs).toEqual([]);
    made.settings.signedIn = true;
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'done' });
  });

  it('starts nothing when the files cannot be put there, or the journal cannot be used', async () => {
    made.box.fill.mockResolvedValueOnce(false);
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'not filled' });
    await journal.stop();
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'not written' });
    expect(made.runs).toEqual([]);
  });

  it('says when its skill is not there, and leaves no container', async () => {
    made.settings.answer = (_told, run) => {
      run.says({ is: 'refused', why: 'no skill' });
    };
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'no skill' });
    expect(made.runs[0]?.runs()).toBe(false);
  });

  it('says that there is no session to take up', async () => {
    made.settings.answer = (_told, run) => {
      run.says({ is: 'ended', how: 'no session' });
      run.says({ is: 'refused', why: 'unexpected' });
    };
    expect(await sessions.turn(turn(1))).toEqual({ how: 'no session' });
  });

  it('is over when Claude Code does not get ready, or does not end, in time', async () => {
    await close();
    await open({ readyMs: 20, turnMs: 20 });
    made.settings.answer = () => undefined;
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'unexpected' });
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
    };
    expect(await sessions.turn(turn(2, { files }))).toEqual({ how: 'too long' });
    expect(made.runs.map((run) => run.runs())).toEqual([false, false]);
  });

  it.each<[Ended, string]>([
    ['limit', 'ready'],
    ['signed out', 'signed out'],
    ['unreachable', 'ready'],
  ])('ends its container when it ended with "%s"', async (how, environment) => {
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
      else run.says({ is: 'ended', how, until: 5 });
    };
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how, until: 5 });
    expect(made.there.size).toBe(0);
    expect(sessions.environment()).toBe(environment);
  });

  it('is over when its container ends by itself', async () => {
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
      else run.ends();
    };
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'unexpected' });
  });

  it('waits for its place, and the one that waited for the person gives it up', async () => {
    await sessions.turn(turn(1, { files }));
    const answers: (() => void)[] = [];
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
      else
        answers.push(() => {
          run.says({ is: 'ended', how: 'done' });
        });
    };
    const onWork = vi.fn();
    const second = sessions.turn(turn(2, { files }));
    const third = sessions.turn(turn(3, { files, onWork }));
    const notMeant = sessions.turn(turn(4, { files, isMeant: () => false }));
    await vi.waitFor(() => {
      expect(answers).toHaveLength(1);
    });
    expect(made.runs.map((run) => run.runs())).toEqual([false, true]);
    expect(onWork).not.toHaveBeenCalled();
    answers[0]?.();
    await second;
    await vi.waitFor(() => {
      expect(answers).toHaveLength(2);
    });
    answers[1]?.();
    expect(await third).toEqual({ how: 'done' });
    expect(await notMeant).toEqual({ how: 'stopped' });
    expect(made.runs).toHaveLength(3);
  });

  it('gives up its container after a while of waiting for the person', async () => {
    await close();
    await open({ idleMs: 10 });
    await sessions.turn(turn(1, { files }));
    await vi.waitFor(() => {
      expect(made.there.size).toBe(0);
    });
    expect(await sessions.turn(turn(1))).toEqual({ how: 'done' });
    expect(made.runs).toHaveLength(2);
  });

  it('is told as stopped when the program closes', async () => {
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
    };
    const last = sessions.turn(turn(1, { files }));
    await vi.waitFor(() => {
      expect(made.runs[0]?.told).toHaveLength(2);
    });
    sessions.stop();
    expect(await last).toEqual({ how: 'stopped' });
    expect(await sessions.turn(turn(1))).toEqual({ how: 'stopped' });
  });
});

describe('a session that is not wanted any more', () => {
  it('has no process and nothing kept', async () => {
    await sessions.turn(turn(1, { files }));
    await sessions.forget({ repository: 7, session: id(1) });
    expect(made.there.size).toBe(0);
    expect(made.box.forget).toHaveBeenCalledWith(id(1));
  });
});

describe('at a new start', () => {
  it('looks no further where there are no containers', async () => {
    made.box.canRun.mockResolvedValue(false);
    await sessions.sweep();
    expect(made.box.list).not.toHaveBeenCalled();
  });

  it('ends what a program that was killed has left', async () => {
    await close();
    made.there.set(id(1), { repository: 7, session: id(1), act: id(9) });
    await open();
    await sessions.sweep();
    expect(made.there.size).toBe(0);
    expect(made.box.end).toHaveBeenCalledWith(id(1));
  });
});
