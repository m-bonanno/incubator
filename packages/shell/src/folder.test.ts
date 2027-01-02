import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answer, waitForFolder } from './folder.ts';

let folder: string;
let question: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'monster-oven-folder-'));
  question = join(folder, 'question');
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

const { signal } = new AbortController();

it('takes the folder once the app that has ended leaves it', async () => {
  let asked = 0;
  const take = () => ++asked === 4;
  expect(await waitForFolder({ question, take, signal, everyMs: 1 })).toBe('taken');
  expect(asked).toBe(4);
  expect(existsSync(question)).toBe(false);
});

it('does not wait for an app that is open', async () => {
  let asked = 0;
  const take = () => {
    asked += 1;
    answer(question);
    return false;
  };
  expect(await waitForFolder({ question, take, signal, everyMs: 1 })).toBe('open');
  expect(asked).toBe(1);
});

it('ends when the person does not want to wait, and leaves nothing', async () => {
  const person = new AbortController();
  const take = () => {
    person.abort();
    return false;
  };
  expect(await waitForFolder({ question, take, signal: person.signal, everyMs: 1 })).toBe(
    'given up',
  );
  expect(existsSync(question)).toBe(false);
});

it('ends, as for an app that is open, when it cannot ask', async () => {
  const nowhere = join(folder, 'not there', 'question');
  const take = () => false;
  expect(await waitForFolder({ question: nowhere, take, signal, everyMs: 1 })).toBe('open');
});

it('breaks nothing when the question cannot be removed yet', () => {
  mkdirSync(question);
  expect(() => {
    answer(question);
  }).not.toThrow();
});
