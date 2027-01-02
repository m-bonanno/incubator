import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Ended, Language } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createActs, type Acts } from './acts.ts';
import { id } from './fixtures/entries.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { createJournal, type Journal } from './journal.ts';
import { createSessions, LIMITS, sessionKinds, type Sessions, type Turn } from './sessions.ts';

let dataDir: string;
let made: ReturnType<typeof pretendBox>;
let journal: Journal;
let acts: Acts;
let sessions: Sessions;
let language: Language;

const files = () => Promise.resolve(Buffer.from('made-up'));
const turn = (n: number, more: Partial<Turn> = {}): Turn => ({
  repository: 7,
  session: id(n),
  model: 'made-up',
  skill: 'grill-me',
  text: 'made-up words',
  material: () => Promise.resolve('made-up issues'),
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
  sessions = createSessions({ box: made.box, kinds, acts, limits: all, language: () => language });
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
  language = 'en';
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
    [
      'made for another',
      () => Object.assign(made.settings, { prepared: false, wasPrepared: true }),
    ],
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
    await waitFor(() => {
      expect(sessions.environment()).toBe('signed out');
    });
    expect(made.box.prepare).toHaveBeenCalledOnce();
  });

  it('says that it could not be made', async () => {
    made.box.prepare.mockRejectedValue(new Error('made-up'));
    sessions.prepare();
    await waitFor(() => {
      expect(sessions.environment()).toBe('preparing failed');
    });
  });

  it('is ready after the sign-in, and signed out when its window was only closed', async () => {
    made.settings.signedIn = false;
    made.box.signIn.mockResolvedValueOnce();
    sessions.signIn();
    expect(sessions.environment()).toBe('signing in');
    await waitFor(() => {
      expect(sessions.environment()).toBe('signed out');
    });
    sessions.signIn();
    await waitFor(() => {
      expect(sessions.environment()).toBe('ready');
    });
  });
});

describe('the one sign-in that the sessions share', () => {
  it('is not looked at while a session uses it', async () => {
    await sessions.turn(turn(1, { files }));
    made.box.isSignedIn.mockClear();
    await sessions.look();
    expect(made.box.isSignedIn).not.toHaveBeenCalled();
    expect(sessions.environment()).toBe('ready');
  });

  it('is given to the person once the session that waits has ended', async () => {
    await sessions.turn(turn(1, { files }));
    const left = vi.fn();
    made.box.signIn.mockImplementation(() => {
      left(made.there.size);
      return Promise.resolve();
    });
    sessions.signIn();
    await waitFor(() => {
      expect(left).toHaveBeenCalledWith(0);
    });
  });

  it('is given to a session once the one before has ended', async () => {
    await sessions.turn(turn(1, { files }));
    const start = made.box.start.getMockImplementation();
    const left = vi.fn();
    made.box.start.mockImplementation((...all) => {
      left(made.there.size);
      if (!start) throw new Error('made-up');
      return start(...all);
    });
    await sessions.turn(turn(2, { files }));
    expect(left).toHaveBeenCalledWith(0);
  });
});

describe('a turn of a session', () => {
  it('goes on when its answer comes while it is being ended for waiting too long', async () => {
    await close();
    await open({ idleMs: 10 });
    const isEnded = Promise.withResolvers<undefined>();
    await sessions.turn(turn(1, { files }));
    const end = made.box.end.getMockImplementation();
    made.box.end.mockClear();
    made.box.end.mockImplementationOnce(async (session) => {
      await isEnded.promise;
      await end?.(session);
    });
    await waitFor(() => {
      expect(made.box.end).toHaveBeenCalled();
    });
    const answered = sessions.turn(turn(1));
    isEnded.resolve(undefined);
    expect(await answered).toEqual({ how: 'done' });
  });

  it('is told at once, also when its container does not end', async () => {
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') {
        made.box.end.mockReturnValue(new Promise(() => undefined));
        run.says({ is: 'ready' });
      } else run.says({ is: 'ended', how: 'limit' });
    };
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'limit' });
  });

  it('does not wait for ever for the one before to end', async () => {
    await close();
    await open({ readyMs: 20 });
    await sessions.turn(turn(1, { files }));
    made.box.end.mockReturnValue(new Promise(() => undefined));
    expect(await sessions.turn(turn(2, { files }))).toEqual({ how: 'unexpected' });
    expect(made.runs).toHaveLength(1);
  });

  it('begins with the files of the repository, then goes on in the same container', async () => {
    expect(await sessions.turn(turn(1, { files }))).toEqual({ how: 'done' });
    expect(await sessions.turn(turn(1, { text: 'more' }))).toEqual({ how: 'done' });
    expect(made.box.fill).toHaveBeenCalledOnce();
    expect(made.runs).toHaveLength(1);
    expect(made.runs[0]?.told).toEqual([
      {
        ...{
          do: 'begin',
          does: 'interview',
          session: id(1),
          resume: false,
          model: 'made-up',
          skill: 'grill-me',
        },
        material: 'made-up issues',
      },
      { do: 'say', text: 'made-up words', language: 'en' },
      { do: 'say', text: 'more', language: 'en' },
    ]);
  });

  it('says the language that is chosen when Claude is ready, and none for what goes to GitHub', async () => {
    const onReady = () => {
      language = 'it';
      return Promise.resolve();
    };
    await sessions.turn(turn(1, { files, onReady }));
    language = 'en';
    await sessions.turn(turn(1, { text: 'more' }));
    await sessions.turn(turn(2, { files, does: 'review' }));
    await sessions.turn(turn(3, { files, does: 'text' }));
    const said = made.runs.flatMap(({ told }) => told.filter((one) => one.do === 'say'));
    expect(said.map((one) => one.language)).toEqual(['it', 'en', 'en', undefined]);
  });

  it('tells each passage, so that none is done twice', async () => {
    const order: string[] = [];
    const note = (what: string) => () => {
      order.push(`${what} ${String(made.runs[0]?.told.length ?? 0)}`);
      return Promise.resolve();
    };
    const passages = { onFilled: note('filled'), onReady: note('ready') };
    await sessions.turn(turn(1, { does: 'issue', files, ...passages }));
    // Before its container is there, and before anything is said.
    expect(order).toEqual(['filled 0', 'ready 1']);
    expect(made.runs[0]?.told[0]).toMatchObject({ does: 'issue', resume: false });
  });

  it('begins in the files that are there when nothing was said yet', async () => {
    await sessions.turn(turn(1, { isNew: true }));
    expect(made.box.fill).not.toHaveBeenCalled();
    expect(made.runs[0]?.told[0]).toMatchObject({ resume: false });
  });

  it('says nothing when it was stopped while it got ready', async () => {
    let isMeant = true;
    const onReady = () => {
      isMeant = false;
      return Promise.resolve();
    };
    const turned = await sessions.turn(turn(1, { files, onReady, isMeant: () => isMeant }));
    expect(turned).toEqual({ how: 'stopped' });
    expect(made.runs[0]?.told).toHaveLength(1);
  });

  it('has a time of its own', async () => {
    made.settings.answer = ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
    };
    expect(await sessions.turn(turn(1, { files, limitMs: 20 }))).toEqual({ how: 'too long' });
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
    expect(sessions.environment()).toBe(environment);
    await waitFor(() => {
      expect(made.there.size).toBe(0);
    });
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
    await waitFor(() => {
      expect(answers).toHaveLength(1);
    });
    expect(made.runs.map((run) => run.runs())).toEqual([false, true]);
    expect(onWork).not.toHaveBeenCalled();
    answers[0]?.();
    await second;
    await waitFor(() => {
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
    await waitFor(() => {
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
    await waitFor(() => {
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

  it('does not start once its files are there', async () => {
    const isFilled = Promise.withResolvers<boolean>();
    made.box.fill.mockReturnValueOnce(isFilled.promise);
    let isMeant = true;
    const turned = sessions.turn(turn(1, { files, isMeant: () => isMeant }));
    await waitFor(() => {
      expect(made.box.fill).toHaveBeenCalled();
    });
    isMeant = false;
    const forgotten = sessions.forget({ repository: 7, session: id(1) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(made.box.forget).not.toHaveBeenCalled();
    isFilled.resolve(true);
    expect(await turned).toEqual({ how: 'stopped' });
    await forgotten;
    expect(made.box.forget).toHaveBeenCalledWith(id(1));
    expect(made.runs).toEqual([]);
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

  /** Killed after the journal had its start, and before there was a container. */
  async function killedAtItsStart(): Promise<void> {
    made.box.end.mockReturnValueOnce(new Promise(() => undefined));
    void sessions.turn(turn(1));
    await waitFor(() => {
      expect(journal.memory().open()).toHaveLength(1);
    });
    await close();
  }

  it('goes on with one whose start was cut, once it is known that it did not happen', async () => {
    await killedAtItsStart();
    await open();
    expect(await sessions.turn(turn(1))).toEqual({ how: 'done' });
    expect(made.runs).toHaveLength(1);
  });

  it('does not wait for ever to know it, nor for what is not wanted any more', async () => {
    await killedAtItsStart();
    made.box.list.mockRejectedValue(new Error('made up'));
    await open({ readyMs: 20 });
    expect(await sessions.turn(turn(1))).toEqual({ how: 'unexpected' });
    await close();
    await open();
    let asked = 0;
    const isMeant = () => (asked += 1) < 3;
    expect(await sessions.turn(turn(1, { isMeant }))).toEqual({ how: 'stopped' });
    expect(made.runs).toEqual([]);
  });
});
