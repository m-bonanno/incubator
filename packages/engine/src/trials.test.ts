import { setTimeout as wait } from 'node:timers/promises';
import type { Choices, Closed } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GhFailure } from './gh.ts';
import { id } from './fixtures/entries.ts';
import { HIDDEN, repository, SHA } from './fixtures/made-up-github.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import type { Journal } from './journal.ts';
import type { Repositories } from './repositories.ts';
import type { Held } from './trial-box.ts';
import type { KeptTrial } from './trial-file.ts';
import { createTrials, type Trials } from './trials.ts';
import type { WholeFile } from './whole-file.ts';

const SCRIPTS = { lint: 'made-up-lint', test: 'made-up-test', start: 'made-up-start' };
const SHOP = repository({
  ...{ id: 7, name: 'acme/made-up-shop' },
  branches: { main: { scripts: SCRIPTS } },
});
const BRANCH = 'repositories/7/branches/main';
const archive = Buffer.from('made-up files');
const GREEN = { is: 'green', printed: 'not to be told' } as const;

let gh: ReturnType<typeof pretendGh>;
let box: ReturnType<typeof pretendBox>['box'];
let journal: { state: () => ReturnType<Journal['state']>; onUsable: Journal['onUsable'] };
let usable: () => void;
let environment: Closed;
let own: readonly string[] | undefined;
let change: object;
let confirmChecks: ReturnType<typeof vi.fn<Repositories['confirmChecks']>>;
let trials: Trials;
let atWork: boolean;
let kept: KeptTrial;
let write: ReturnType<typeof vi.fn<WholeFile<KeptTrial>['write']>>;

const trial = () => trials.state().trial;
const steps = () => trial()?.steps.map(({ name, what, is }) => [name ?? what, is]);
const over = () =>
  vi.waitFor(() => {
    expect(trial()?.is).toBe('over');
  });
/** What a step gives once the test says so, or once it is stopped. */
function heldOpen() {
  const end = Promise.withResolvers<Held>();
  box.trials.check.mockImplementationOnce((_, __, signal) => {
    signal.addEventListener('abort', () => {
      end.resolve({ is: 'stopped', printed: 'half' });
    });
    return end.promise;
  });
  return end;
}
const running = () =>
  vi.waitFor(() => {
    expect(steps()?.[2]).toEqual(['lint', 'running']);
  });

beforeEach(() => {
  gh = pretendGh(SHOP);
  gh.fetch.mockResolvedValue(archive);
  ({ box } = pretendBox());
  environment = 'ready';
  own = ['lint', 'test'];
  change = {};
  atWork = false;
  let state: ReturnType<Journal['state']> = 'usable';
  journal = {
    state: () => state,
    onUsable: (listener) => {
      usable = () => {
        state = 'usable';
        listener();
      };
    },
  };
  confirmChecks = vi.fn<Repositories['confirmChecks']>((_, names) => {
    own = names;
    return Promise.resolve();
  });
  kept = { version: 1 };
  write = vi.fn<WholeFile<KeptTrial>['write']>((content) => {
    kept = content;
    return Promise.resolve();
  });
  const choices = { base: 'main' } as Choices;
  trials = createTrials({
    gh,
    journal,
    box: box.trials,
    againMs: 20,
    isAtWork: () => atWork,
    endMs: 200,
    file: { read: () => Promise.resolve({ readable: true, content: kept }), write },
    sessions: { environment: () => environment },
    repositories: {
      confirmChecks,
      idsOf: (one) => ({ id: one, nodeId: `R_${String(one)}` }),
      state: () =>
        ({
          repositories: [
            { id: 7, name: 'acme/made-up-shop', profile: { choices }, ownChecks: own, ...change },
          ],
        }) as never,
    },
  });
});
afterEach(async () => {
  await trials.close();
  vi.restoreAllMocks();
});

describe('the checks of a repository', () => {
  it('are proposed as they are written there, and run only once they are confirmed', async () => {
    own = undefined;
    await expect(trials.begin({ id: 7 })).rejects.toMatchObject({ kind: 'no checks' });
    expect(await trials.look(7)).toEqual({
      is: 'there',
      scripts: Object.entries(SCRIPTS).map(([name, runs]) => ({ name, runs })),
      supposed: ['lint', 'test'],
    });
    await trials.confirm({ id: 7, names: ['test', 'lint'] });
    // In the order of the repository.
    expect(confirmChecks.mock.calls).toEqual([[7, ['lint', 'test']]]);
    await trials.begin({ id: 7 });
    await over();
  });

  it.each([[['lint', 'not shown']], [[]], [['--help']]])(
    'are refused when they are not those that were shown: %j',
    async (names) => {
      const refused = { kind: 'other checks' };
      await expect(trials.confirm({ id: 7, names: ['lint'] })).rejects.toMatchObject(refused);
      await trials.look(7);
      await expect(trials.confirm({ id: 7, names })).rejects.toMatchObject(refused);
      expect(confirmChecks).not.toHaveBeenCalled();
    },
  );
});

describe('a trial', () => {
  it('waits for the issue that is being done', async () => {
    atWork = true;
    await expect(trials.begin({ id: 7 })).rejects.toMatchObject({ kind: 'at work' });
    expect(trial()).toBeUndefined();
  });

  it('goes step by step, on one commit, and is all taken away', async () => {
    await trials.begin({ id: 7 });
    expect(trial()?.is).toBe('running');
    await over();
    expect(trial()).toEqual({
      ...{ repository: 7, base: 'main', commit: SHA, is: 'over' },
      at: expect.any(Number) as number,
      steps: [
        { what: 'copy', is: 'green', ms: expect.any(Number) as number },
        { what: 'packages', is: 'green', ms: expect.any(Number) as number },
        { what: 'check', name: 'lint', is: 'green', ms: expect.any(Number) as number },
        { what: 'check', name: 'test', is: 'green', ms: expect.any(Number) as number },
      ],
    });
    expect(gh.fetch.mock.calls[0]?.[0].args.at(-1)).toContain(SHA);
    const [[one, files] = []] = box.trials.copy.mock.calls;
    expect(files).toBe(archive);
    expect(box.trials.check.mock.calls.map(([of, name]) => [of, name])).toEqual([
      [one, 'lint'],
      [one, 'test'],
    ]);
    await vi.waitFor(() => {
      expect(box.trials.takeAway.mock.calls).toEqual([[one]]);
    });
  });

  it('tells what runs now, for how long, and what waits', async () => {
    const end = heldOpen();
    await trials.begin({ id: 7 });
    await running();
    expect(steps()?.[3]).toEqual(['test', 'waiting']);
    const before = trial()?.steps[2]?.ms ?? 0;
    await vi.waitFor(() => {
      expect(trial()?.steps[2]?.ms).toBeGreaterThan(before);
    });
    expect(trial()?.steps[3]).not.toHaveProperty('ms');
    end.resolve(GREEN);
    await over();
  });

  it('runs every check when one is red, and tells what it printed and nothing of it in the log', async () => {
    const logs = (['log', 'info', 'warn', 'error'] as const).map((kind) =>
      vi.spyOn(console, kind).mockImplementation(() => undefined),
    );
    box.trials.check.mockResolvedValueOnce({ is: 'red', printed: 'made-up mistake' });
    await trials.begin({ id: 7 });
    await over();
    expect(trial()?.steps.slice(2)).toMatchObject([
      { name: 'lint', is: 'red', printed: 'made-up mistake' },
      { name: 'test', is: 'green' },
    ]);
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it('runs no check without its packages', async () => {
    box.trials.packages.mockResolvedValueOnce({ is: 'red', printed: 'made-up' });
    await trials.begin({ id: 7 });
    await over();
    expect(steps()?.map(([, is]) => is)).toEqual(['green', 'red', 'not run', 'not run']);
    expect(box.trials.check).not.toHaveBeenCalled();
  });

  it.each([
    [
      'no branch',
      () => {
        gh.says({ ...SHOP, [BRANCH]: HIDDEN });
      },
    ],
    ['too large', () => gh.fetch.mockResolvedValue('too large')],
    ['no lockfile', () => box.trials.copy.mockResolvedValue('no lockfile')],
    ['other packages', () => box.trials.copy.mockResolvedValue('other packages')],
    ['not copied', () => box.trials.copy.mockResolvedValue('not copied')],
    ['not copied', () => box.trials.copy.mockRejectedValue(new Error('made-up'))],
  ])('says why it has no files: %s', async (why, make) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    make();
    await trials.begin({ id: 7 });
    await over();
    expect(trial()?.trouble).toEqual({ why });
    expect(box.trials.packages).not.toHaveBeenCalled();
  });

  it('says why GitHub does not give its files', async () => {
    gh.fetch.mockRejectedValue(new GhFailure('no network'));
    await trials.begin({ id: 7 });
    await over();
    expect(trial()?.trouble).toEqual({ why: 'github', failure: { kind: 'no network' } });
  });

  it('asks for no files of an answer that has no commit', async () => {
    gh.says({ ...SHOP, [BRANCH]: { body: { commit: { sha: '../made-up' } } } });
    await trials.begin({ id: 7 });
    await over();
    expect(trial()?.trouble).toMatchObject({ why: 'github', failure: { kind: 'unexpected' } });
    expect(gh.fetch).not.toHaveBeenCalled();
  });

  it('is not green for a step that failed by itself', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    box.trials.check.mockRejectedValueOnce(new Error('made-up and private'));
    await trials.begin({ id: 7 });
    await over();
    expect(steps()?.slice(2)).toEqual([
      ['lint', 'unclear'],
      ['test', 'green'],
    ]);
    expect(JSON.stringify(log.mock.calls)).not.toContain('private');
  });
});

describe('a trial that cannot begin', () => {
  it.each<[string, () => void]>([
    ['no checks', () => (own = [])],
    ['no environment', () => (environment = 'not prepared')],
    ['to confirm', () => (change = { changes: [{}] })],
    ['no journal', () => (journal.state = () => 'led elsewhere')],
  ])('is refused: %s', async (kind, make) => {
    make();
    await expect(trials.begin({ id: 7 })).rejects.toMatchObject({ kind });
    expect(trial()).toBeUndefined();
  });

  it('is refused for a repository that is not there, and while another runs', async () => {
    await expect(trials.begin({ id: 8 })).rejects.toMatchObject({ kind: 'not listed' });
    const end = heldOpen();
    await trials.begin({ id: 7 });
    await expect(trials.begin({ id: 7 })).rejects.toMatchObject({ kind: 'already trying' });
    await running();
    end.resolve(GREEN);
    await over();
    await trials.begin({ id: 7 });
    await over();
  });

  it('needs no sign-in to Claude', async () => {
    environment = 'signed out';
    await trials.begin({ id: 7 });
    await over();
  });
});

describe('the stop', () => {
  it('ends what runs, runs nothing more, and is over only once nothing is left', async () => {
    const gone = Promise.withResolvers<undefined>();
    box.trials.takeAway.mockReturnValueOnce(gone.promise);
    heldOpen();
    await trials.begin({ id: 7 });
    await running();
    await trials.stop();
    expect(trial()?.is).toBe('stopping');
    await vi.waitFor(() => {
      expect(steps()?.slice(2)).toEqual([
        ['lint', 'stopped'],
        ['test', 'not run'],
      ]);
    });
    expect(trial()?.is).toBe('stopping');
    gone.resolve(undefined);
    await over();
    expect(box.trials.check).toHaveBeenCalledOnce();
  });

  it('ends a copy half way, and blames nothing for it', async () => {
    gh.fetch.mockImplementationOnce(
      (_, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new GhFailure('unexpected'));
          });
        }),
    );
    await trials.begin({ id: 7 });
    await vi.waitFor(() => {
      expect(gh.fetch).toHaveBeenCalled();
    });
    await trials.stop();
    await over();
    expect(steps()?.[0]).toEqual(['copy', 'stopped']);
    expect(trial()).not.toHaveProperty('trouble');
  });

  it('is nothing when nothing runs', async () => {
    await trials.stop();
    expect(trial()).toBeUndefined();
    await trials.begin({ id: 7 });
    await over();
    await trials.stop();
    expect(trial()?.is).toBe('over');
  });
});

describe('a trial that was cut', () => {
  const cut = { repository: 7, at: 1_000 };

  it('by the end of the program is told at the next start, until another begins', async () => {
    kept = { version: 1, running: cut };
    expect(trials.state()).toEqual({});
    usable();
    await vi.waitFor(() => {
      expect(trials.state()).toEqual({ cutTrial: cut });
    });
    await trials.begin({ id: 7 });
    expect(trials.state()).not.toHaveProperty('cutTrial');
    await over();
  });

  it('is known by what was written as it began, and not by one that came to its end', async () => {
    const end = heldOpen();
    await trials.begin({ id: 7 });
    await running();
    expect(kept).toEqual({ version: 1, running: { repository: 7, at: trial()?.at } });
    end.resolve(GREEN);
    await over();
    expect(kept).toEqual({ version: 1 });
  });

  it('is known whenever it is cut: nothing of it begins before that is on the disk', async () => {
    const written = Promise.withResolvers<undefined>();
    write.mockReturnValueOnce(written.promise);
    await trials.begin({ id: 7 });
    await wait(50);
    expect(steps()?.[0]).toEqual(['copy', 'running']);
    expect(gh.ask).not.toHaveBeenCalled();
    expect(box.trials.copy).not.toHaveBeenCalled();
    written.resolve(undefined);
    await over();
    expect(steps()?.[3]).toEqual(['test', 'green']);
  });

  it('is not one that the person stopped', async () => {
    heldOpen();
    await trials.begin({ id: 7 });
    await running();
    await trials.stop();
    await over();
    expect(kept).toEqual({ version: 1 });
  });

  it('is forgotten with its repository', async () => {
    kept = { version: 1, running: cut };
    usable();
    await vi.waitFor(() => {
      expect(trials.state()).toEqual({ cutTrial: cut });
    });
    trials.drop(8);
    expect(trials.state()).toEqual({ cutTrial: cut });
    trials.drop(7);
    expect(trials.state()).toEqual({});
    expect(kept).toEqual({ version: 1 });
  });

  it('does not take the place of one that runs, nor is lost for one that was dropped', async () => {
    kept = { version: 1, running: cut };
    heldOpen();
    await trials.begin({ id: 7 });
    usable();
    await running();
    expect(trials.state()).not.toHaveProperty('cutTrial');
    // Another begins while the one that was dropped is still being taken away.
    const gone = Promise.withResolvers<undefined>();
    box.trials.takeAway.mockReturnValueOnce(gone.promise);
    trials.drop(7);
    heldOpen();
    await trials.begin({ id: 7 });
    await running();
    gone.resolve(undefined);
    expect(kept.running?.at).toBe(trial()?.at);
  });

  it('runs all the same when that cannot be written', async () => {
    write.mockRejectedValue(new Error('made-up'));
    await trials.begin({ id: 7 });
    await over();
    expect(steps()?.[3]).toEqual(['test', 'green']);
  });
});

describe('the end of the program', () => {
  it('waits until nothing is left of what runs, and keeps that it was cut', async () => {
    const gone = Promise.withResolvers<undefined>();
    box.trials.takeAway.mockReturnValueOnce(gone.promise);
    heldOpen();
    await trials.begin({ id: 7 });
    await running();
    let isClosed = false;
    const closing = trials.close().then(() => {
      isClosed = true;
    });
    await vi.waitFor(() => {
      expect(box.trials.takeAway).toHaveBeenCalledOnce();
    });
    expect(isClosed).toBe(false);
    gone.resolve(undefined);
    await closing;
    expect(kept.running).toMatchObject({ repository: 7 });
    expect(box.trials.check).toHaveBeenCalledOnce();
  });

  it('does not wait for ever for what cannot be taken away', async () => {
    box.trials.takeAway.mockReturnValue(new Promise(() => undefined));
    heldOpen();
    await trials.begin({ id: 7 });
    await running();
    await trials.close();
  });

  it('waits for nothing when nothing runs, and lets nothing begin', async () => {
    await trials.close();
    expect(box.trials.takeAway).not.toHaveBeenCalled();
    await expect(trials.begin({ id: 7 })).rejects.toMatchObject({ kind: 'no environment' });
  });
});

describe('what is left', () => {
  it('by a program that was killed is taken away once the journal is usable', async () => {
    box.trials.left.mockResolvedValue([id(1), id(2)]);
    expect(box.trials.takeAway).not.toHaveBeenCalled();
    usable();
    await vi.waitFor(() => {
      expect(box.trials.takeAway.mock.calls).toEqual([[id(1)], [id(2)]]);
    });
  });

  it('is taken away before a new trial, which is not', async () => {
    box.trials.left.mockImplementation(() =>
      Promise.resolve([id(1), ...box.trials.copy.mock.calls.map(([one]) => one)]),
    );
    const end = heldOpen();
    await trials.begin({ id: 7 });
    await running();
    expect(box.trials.takeAway.mock.calls).toEqual([[id(1)]]);
    usable();
    await vi.waitFor(() => {
      expect(box.trials.takeAway.mock.calls).toEqual([[id(1)], [id(1)]]);
    });
    end.resolve(GREEN);
    await over();
  });

  it('is taken away at the start however often that fails, and one does not stop the others', async () => {
    box.trials.left.mockRejectedValueOnce(new Error('made-up')).mockResolvedValue([id(1), id(2)]);
    box.trials.takeAway.mockRejectedValueOnce(new Error('made-up'));
    usable();
    await vi.waitFor(() => {
      expect(box.trials.takeAway.mock.calls.toSorted()).toEqual([[id(1)], [id(1)], [id(2)]]);
    });
  });

  it('does not stop a new trial, and is not taken away twice at once', async () => {
    const gone = Promise.withResolvers<undefined>();
    box.trials.left.mockResolvedValue([id(1)]);
    box.trials.takeAway.mockReturnValueOnce(gone.promise);
    usable();
    await vi.waitFor(() => {
      expect(box.trials.takeAway).toHaveBeenCalledOnce();
    });
    await trials.begin({ id: 7 });
    await over();
    expect(steps()?.map(([, is]) => is)).toEqual(['green', 'green', 'green', 'green']);
    expect(box.trials.takeAway.mock.calls.filter(([one]) => one === id(1))).toHaveLength(1);
    gone.resolve(undefined);
  });

  it('is tried again until it is gone', async () => {
    box.trials.takeAway.mockRejectedValueOnce(new Error('made-up'));
    await trials.begin({ id: 7 });
    await over();
    await vi.waitFor(() => {
      expect(box.trials.takeAway).toHaveBeenCalledTimes(2);
    });
  });

  it('of a repository that is taken off is stopped and forgotten', async () => {
    heldOpen();
    await trials.begin({ id: 7 });
    await running();
    trials.drop(8);
    expect(trial()).toBeDefined();
    trials.drop(7);
    expect(trial()).toBeUndefined();
    await vi.waitFor(() => {
      expect(box.trials.takeAway).toHaveBeenCalledOnce();
    });
  });
});
