import type { RunNow, RunState, RunStep, RunTrouble } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { NOT_ASKED, runIn } from './fixtures/run.ts';
import { shown } from './fixtures/shown.tsx';
import { createKeeper, hintPlace } from './keeper.ts';
import { RunPage, type RunPageProps } from './run-page.tsx';

const page = (now: RunNow, more: Partial<RunState> = {}, props: Partial<RunPageProps> = {}) =>
  shown(
    <RunPage
      {...{ run: runIn(now, more), name: 'shop', environment: 'ready', told: undefined }}
      {...{ onEnvironment: vi.fn(), onAct: vi.fn(), onLines: vi.fn(), onBack: vi.fn() }}
      {...{ ...NOT_ASKED, ...props }}
    />,
  );
const held = (trouble: RunTrouble): RunNow => ({ is: 'held', trouble });
const TWICE = { why: 'failed twice', of: 'checks red' } as const;
const steps = (is: RunStep['is']): RunStep[] => [
  { what: 'change', is: 'green' },
  { what: 'after', name: 'lint', is: 'red' },
  { what: 'review', is: 'waiting' },
  { what: 'why', is },
];

describe('a work that has stopped after two tries', () => {
  it('says what does not go in the words of Claude, and takes a hint above "Resume"', () => {
    const { text, html } = page(held({ ...TWICE, words: 'THE <b>COLOUR</b>' }), {
      steps: steps('green'),
    });
    expect(text).toMatch(
      /Con le parole di Claude: THE <b>COLOUR<\/b> Un suggerimento per Claude, se ne hai uno Con parole tue\. Puoi anche lasciarlo vuoto\. Riprendi/,
    );
    expect(html).not.toContain('<b>COLOUR');
    expect(text).toMatch(/La modifica .*Claude dice che cosa non va/);
  });

  it('leaves the box out when Claude did not say it', () => {
    const { text } = page(held(TWICE), { steps: steps('stopped') });
    expect(text).not.toMatch(/Con le parole di Claude|Claude dice/);
    expect(text).toContain('Claude non ha detto che cosa non va');
    expect(text).toContain('Un suggerimento per Claude');
  });

  it('has the hint that was being written', () => {
    expect(page(held(TWICE), {}, { hint: 'THE SEMICOLON' }).text).toContain('THE SEMICOLON');
  });

  it('is not for the person yet while Claude says it', () => {
    const { text } = page({ is: 'at work' }, { steps: steps('running'), again: true });
    expect(text).toMatch(/Claude dice che cosa non va/);
    expect(text).not.toMatch(/Un suggerimento|Riprendi|primo tentativo/);
  });
});

it('takes a hint where Claude stopped by itself, and says what an empty one does', () => {
  const gaveUp = { why: 'blocked', words: 'TWO DOORS' } as const;
  const { text } = page(held({ why: 'gave up', gaveUp }));
  expect(text).toMatch(/TWO DOORS Un suggerimento per Claude.*Se lo lasci vuoto Claude riprova/);
});

it('takes none where no words can help', () => {
  for (const trouble of [{ why: 'paused' }, { why: 'serious' }] as const) {
    expect(page(held(trouble)).text).not.toContain('Un suggerimento');
  }
  const gaveUp = { why: 'larger', words: 'TOO MUCH' } as const;
  expect(page(held({ why: 'gave up', gaveUp })).text).not.toContain('Un suggerimento');
});

it('keeps a hint apart from a change that is being asked for', () => {
  const keeper = createKeeper();
  const run = runIn(held(TWICE), { hint: 'FROM BEFORE' });
  expect(keeper.hintOf(run)).toBe('FROM BEFORE');
  keeper.keep(hintPlace(run.id), 'NEWER', () => Promise.resolve());
  expect(keeper.hintOf(run)).toBe('NEWER');
  expect(keeper.writtenOf(run)).toBe('');
});
