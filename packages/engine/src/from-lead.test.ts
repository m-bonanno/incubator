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
