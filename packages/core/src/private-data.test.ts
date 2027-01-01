import { expect, it } from 'vitest';
import { findPrivate } from './private-data.ts';

const kinds = (text: string, own: readonly string[] = []) =>
  findPrivate(text, own).map(({ kind }) => kind);

it.each([
  [
    'Il primo invito va a anna.verdi+orto@posta.it, per provare.',
    'email',
    'anna.verdi+orto@posta.it',
  ],
  ['Call +39 333 123 4567 first', 'phone', '+39 333 123 4567'],
  ['Il numero: 333-1234567.', 'phone', '333-1234567'],
  [`use ghp_${'a1'.repeat(18)}`, 'secret', `ghp_${'a1'.repeat(18)}`],
  [`github_pat_${'a1'.repeat(20)}`, 'secret', `github_pat_${'a1'.repeat(20)}`],
  [`sk-ant-${'a1'.repeat(20)}`, 'secret', `sk-ant-${'a1'.repeat(20)}`],
  ['-----BEGIN RSA PRIVATE KEY-----', 'secret', '-----BEGIN RSA PRIVATE KEY-----'],
  ['password: tulipani-rossi', 'secret', 'password: tulipani-rossi'],
  ['see https://made:up-words@host.it/x', 'secret', '://made:up-words@host.it'],
  ['in C:\\Users\\Anna Verdi\\orto', 'path', 'C:\\Users\\Anna'],
  ['in C:/Users/anna/orto', 'path', 'C:/Users/anna'],
  ['in /home/anna/orto', 'path', '/home/anna'],
])('finds in "%s" the %s', (text, kind, found) => {
  expect(findPrivate(text, [])).toEqual([{ kind, text: found }]);
});

it('finds the names of the computer and of its person, as words', () => {
  expect(findPrivate('On ANNA-PC, and for hannah', ['anna-pc', 'hanna'])).toEqual([
    { kind: 'computer', text: 'ANNA-PC' },
  ]);
  expect(kinds('a b.c (x)', ['', 'pc', 'b.c'])).toEqual(['computer']);
});

it.each([
  'Write to someone@example.com, NoReply@Mail.Example.org or a@made-up.test',
  'git@github.com:made/up.git and 1+made-up@users.noreply.github.com',
  'Raise @viraui/react@1.2.3 and node@24',
  'The issue #3331234567 of 2026-12-31, 300000 rows, version 1.333.123',
  'A token: see the docs. The password: field is empty.',
  'C:\\Program Files and /home and /usr/home',
])('leaves alone what is not private: %s', (text) => {
  expect(kinds(text)).toEqual([]);
});

it('finds one that only looks made up', () => {
  expect(kinds('a@notexample.com and noreplyanna@posta.it')).toEqual(['email', 'email']);
});

it('says each once, and takes little time on a long text', () => {
  expect(kinds('a@posta.it, a@posta.it and b@posta.it')).toEqual(['email', 'email']);
  const start = Date.now();
  for (const one of ['a', 'a.', '@a', 'a@a.', '3', '+1 ', 'password=']) kinds(one.repeat(30_000));
  expect(Date.now() - start).toBeLessThan(2_000);
});
