import type { FromLead } from '@monster-oven/core';
import { expect, it } from 'vitest';
import { fromLead } from './from-lead.ts';

function heard(...parts: (string | Buffer)[]): FromLead[] {
  const said: FromLead[] = [];
  const hear = fromLead((one) => said.push(one));
  for (const part of parts) hear(Buffer.from(part));
  return said;
}

it('hears whole lines, however they are cut', () => {
  expect(heard('{"is":"re', 'ady"}\n{"is":"ended","how":"limit","until":5}\n{"is"')).toEqual([
    { is: 'ready' },
    { is: 'ended', how: 'limit', until: 5 },
  ]);
});

const asked = { title: 'T', question: 'Q', why: 'W', options: [{ label: 'L', description: '' }] };
const issue = { title: 'T', body: 'B', after: [] as number[] };
const proposed = { title: 'T', issues: [issue], existing: [{ number: 4, why: 'W' }], none: '' };

it('hears the questions and the issues of the interview', () => {
  const said = [
    { is: 'asked', asked },
    { is: 'proposed', proposed },
  ];
  expect(heard(said.map((one) => `${JSON.stringify(one)}\n`).join(''))).toEqual(said);
});

it.each([
  { is: 'asked', asked: { ...asked, question: ' ' } },
  { is: 'asked', asked: { ...asked, question: 'x'.repeat(601) } },
  { is: 'asked', asked: { ...asked, options: Array(7).fill(asked.options[0]) } },
  { is: 'asked', asked: { ...asked, more: 1 } },
  { is: 'proposed', proposed: { ...proposed, issues: [{ ...issue, after: [1] }] } },
  { is: 'proposed', proposed: { ...proposed, issues: Array(11).fill(issue) } },
  { is: 'proposed', proposed: { ...proposed, existing: [{ number: -1, why: 'W' }] } },
])('drops a question or an issue that is not as agreed (%#)', (said) => {
  expect(heard(`${JSON.stringify(said)}\n`)).toEqual([]);
});

it.each([
  'not JSON',
  '{"is":"other"}',
  '{"is":"ready","more":1}',
  '{"is":"ended","how":"made-up"}',
  '{"is":"ended","how":"limit","until":"tomorrow"}',
  'null',
  `{"is":"ready"}${' '.repeat(1024 * 1024)}`,
])('drops what cannot be said: %.40s', (line) => {
  expect(heard(`${line}\n{"is":"ready"}\n`)).toEqual([{ is: 'ready' }]);
});

it('hears why Claude gives an issue up, with few words', () => {
  const said = { is: 'gave up', gaveUp: { why: 'no test', words: 'Made up' } };
  const long = { ...said, gaveUp: { ...said.gaveUp, words: 'x'.repeat(10_000) } };
  const other = { ...said, gaveUp: { ...said.gaveUp, why: 'made up' } };
  expect(heard([said, long, other].map((one) => `${JSON.stringify(one)}\n`).join(''))).toEqual([
    said,
  ]);
});

it('hears what Claude kept of a conflict, with few words', () => {
  const said = { is: 'solved', words: 'Made up' };
  const others = [
    { ...said, words: 'x'.repeat(10_000) },
    { ...said, words: ' ' },
    { ...said, more: 1 },
  ];
  expect(heard([said, ...others].map((one) => `${JSON.stringify(one)}\n`).join(''))).toEqual([
    said,
  ]);
});

const finding = { where: 'a.ts:1', what: 'Made up', serious: true, is: 'left', why: 'Made up' };
const reviewed = (...findings: object[]) => ({
  is: 'reviewed',
  review: { findings, notTried: '' },
});
const wrote = (more: object = {}) => ({
  is: 'wrote',
  written: { title: 'Made up', body: 'Made up', language: 'it', ...more },
});

it('hears what a review found and the text of a pull request', () => {
  const both = reviewed({ ...finding, inPull: 'Made up' });
  const all = { ...both, review: { ...both.review, notTriedInPull: '' } };
  const good = [reviewed(), reviewed(finding), all, wrote()];
  const bad = [
    reviewed({ ...finding, is: 'made up' }),
    reviewed({ ...finding, serious: 'no' }),
    reviewed({ ...finding, what: 'x'.repeat(10_000) }),
    reviewed({ ...finding, inPull: 'x'.repeat(10_000) }),
    reviewed(...Array<object>(31).fill(finding)),
    wrote({ title: '' }),
    wrote({ title: 'x'.repeat(201) }),
    wrote({ body: 'x'.repeat(20_001) }),
    wrote({ language: 'made up' }),
  ];
  expect(heard([...good, ...bad].map((one) => `${JSON.stringify(one)}\n`).join(''))).toEqual(good);
});
