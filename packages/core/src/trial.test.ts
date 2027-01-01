import { describe, expect, it } from 'vitest';
import { ownChecksOf, resultOf, type Trial, type TrialStep } from './trial.ts';

const files = ['README.md', 'package.json', 'package-lock.json'];
const withScripts = (scripts: unknown, more: readonly string[] = files) =>
  ownChecksOf(more, JSON.stringify({ name: 'made-up', scripts }));

describe('the checks that a repository has written', () => {
  it('are its scripts, in its order, with those that are checks by their name', () => {
    expect(
      withScripts({
        start: 'node .',
        format: 'prettier --write .',
        'format:check': 'prettier --check .',
        lint: 'eslint .',
        'test:app': 'made-up',
        test: 'vitest run',
      }),
    ).toEqual({
      is: 'there',
      scripts: [
        { name: 'start', runs: 'node .' },
        { name: 'format', runs: 'prettier --write .' },
        { name: 'format:check', runs: 'prettier --check .' },
        { name: 'lint', runs: 'eslint .' },
        { name: 'test:app', runs: 'made-up' },
        { name: 'test', runs: 'vitest run' },
      ],
      supposed: ['format:check', 'lint', 'test'],
    });
  });

  it('are not what npm runs by itself, nor the test that npm writes when there is none', () => {
    const { scripts = [] } = withScripts({
      prepare: 'husky',
      postinstall: 'made-up',
      prebuild: 'made-up',
      build: 'made-up',
      preview: 'made-up',
      test: 'echo "Error: no test specified" && exit 1',
    }) as { scripts?: readonly { name: string }[] };
    expect(scripts.map(({ name }) => name)).toEqual(['build', 'preview']);
  });

  it('are left out when their name or their command is not one', () => {
    expect(withScripts({ '--made-up': 'x', 'a\nb': 'x', lint: 7, ['x'.repeat(101)]: 'x' })).toEqual(
      { is: 'there', scripts: [], supposed: [] },
    );
    expect(withScripts(undefined)).toEqual({ is: 'there', scripts: [], supposed: [] });
  });

  it('say why there are none', () => {
    expect(ownChecksOf(undefined, undefined)).toEqual({ is: 'no branch' });
    expect(withScripts({}, ['README.md'])).toEqual({ is: 'not node' });
    expect(withScripts({}, ['package.json', 'yarn.lock'])).toEqual({ is: 'no lockfile' });
    expect(ownChecksOf(files, undefined)).toEqual({ is: 'not readable' });
    expect(ownChecksOf(files, '{')).toEqual({ is: 'not readable' });
    expect(ownChecksOf(files, '[]')).toEqual({ is: 'not readable' });
  });
});

describe('the result of a trial', () => {
  const trial = (is: Trial['is'], ...steps: TrialStep['is'][]): Trial => ({
    ...{ at: 1, repository: 7, base: 'main', is },
    steps: steps.map((one) => ({ what: 'check', name: 'made-up', is: one })),
  });

  it('is there only when it is over', () => {
    expect(resultOf(trial('running', 'green', 'running'))).toBeUndefined();
    expect(resultOf(trial('stopping', 'green', 'running'))).toBeUndefined();
  });

  it('is green only when each step is', () => {
    expect(resultOf(trial('over', 'green', 'green'))).toBe('green');
    expect(resultOf(trial('over', 'green', 'red', 'green'))).toBe('red');
    expect(resultOf(trial('over', 'green', 'too long'))).toBe('red');
    expect(resultOf(trial('over', 'green', 'unclear'))).toBe('unclear');
    // What is certain is said first.
    expect(resultOf(trial('over', 'unclear', 'red'))).toBe('red');
    expect(resultOf(trial('over', 'too long', 'unclear'))).toBe('red');
    expect(resultOf(trial('over', 'green', 'stopped', 'not run'))).toBe('stopped');
  });

  it('is not of the checks when they did not begin', () => {
    const { steps, ...rest } = trial('over', 'not run');
    const before = (what: 'copy' | 'packages', is: TrialStep['is']): Trial => ({
      ...rest,
      steps: [{ what, is }, ...steps],
    });
    expect(resultOf(before('copy', 'red'))).toBe('not begun');
    expect(resultOf(before('packages', 'too long'))).toBe('not begun');
    expect(resultOf(before('packages', 'unclear'))).toBe('not begun');
  });
});
