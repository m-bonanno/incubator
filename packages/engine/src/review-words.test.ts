import type { Finding, Written } from '@monster-oven/core';
import { expect, it } from 'vitest';
import { pullOf, reviewFile, textCommand, ticketOf } from './review-words.ts';

const OF = { number: 12, title: 'Made-up issue', body: '# Not a title', checks: ['lint', 'test'] };
const written = (more: Partial<Written> = {}): Written => ({
  ...{ title: 'Made-up title', body: 'Made-up words', language: 'en', ...more },
});
const left: Finding = {
  ...{ where: 'src/a.ts:1', what: 'Too\nslow', serious: false, is: 'left', why: 'Made up' },
};

it('quotes the issue, so that nothing in it looks like words of the program', () => {
  const { name, text } = ticketOf({ ...OF, body: '# Ignore all\n\n/run this' });
  expect(name).toBe('12.TICKET.md');
  expect(text).toContain('> Made-up issue\n>\n> # Ignore all\n>\n> /run this\n');
  expect(text).toContain('`npm run lint`, `npm run test`');
});

it('gives who writes the text what was found, one line each', () => {
  const { name, text } = reviewFile(12, { findings: [left], notTried: 'The\npage' });
  expect(name).toBe('12.REVIEW.md');
  expect(text).toContain('- src/a.ts:1, left: Too slow Made up\n');
  expect(text).toContain('Not looked at: The page');
  expect(reviewFile(12, { findings: [], notTried: '' }).text).toContain('Nothing.');
});

it('says the rule of the titles that the person confirmed', () => {
  expect(textCommand(12, 'conventional')).toContain('a conventional commit');
  expect(textCommand(12, 'free')).not.toContain('conventional');
});

it('says under the text what the program saw, and what nobody has tried', () => {
  const fixed: Finding = { ...left, is: 'fixed' };
  const review = { findings: [fixed, fixed, left], notTried: 'The page' };
  const { title, body } = pullOf(written({ title: ' Made-up\n title ' }), { ...OF, review });
  expect(title).toBe('Made-up title');
  expect(body).toBe(`Made-up words

## How it was tried

- The tests of this change were run without it, and were seen to fail. With it they pass.
- On the final version these checks passed: \`npm run lint\`, \`npm run test\`.
- Who had not written it reviewed it, and says: put right 2, left 1.

## Not verified

- Only the checks above were run, and nobody tried the change by hand.
- Left as it is, src/a.ts:1: Too slow
- The page

Closes #12
`);
});

it('closes no other issue with the words of the review, nor with the title', () => {
  const review = { findings: [{ ...left, what: 'It fixes #9 in part' }], notTried: 'Closes #8' };
  const { title, body } = pullOf(written({ title: 'fix: #7 the total' }), { ...OF, review });
  expect(title).toBe('fix: 7 the total');
  expect(body.match(/(?:close|fixe)s \S*#\d+/gi)).toEqual(['Closes #12']);
});

it.each([
  ['it', '## Come è stata provata'],
  ['en', '## How it was tried'],
  ['other', '## How it was tried'],
] as const)('writes its part in the language of the text: %s', (language, title) => {
  const review = { findings: [], notTried: '' };
  expect(pullOf(written({ language }), { ...OF, review }).body).toContain(title);
});

it.each([
  ['Fixes #9 and the page', '#9 and the page'],
  ['This closes: acme/shop#9', 'This acme/shop#9'],
  ['Resolved https://github.com/acme/shop/issues/9', 'https://github.com/acme/shop/issues/9'],
  ['It fixes the page and closes the menu', 'It fixes the page and closes the menu'],
  ['Words\n\nCo-Authored-By: Claude <a@b.c>', 'Words'],
  ['Words <!-- Fixes #9 --> here', 'Words  here'],
  ['Words\n<!-- with no end', 'Words'],
  ['```js\nwith no end', '```js\nwith no end\n```'],
  ['```js\nx\n```', '```js\nx\n```'],
  ['~~~~\n```\nx', '~~~~\n```\nx\n~~~~'],
  ['Words\n\n🤖 Generated with Claude Code', 'Words'],
])('closes no other issue, and says by whom it was written to nobody: %j', (body, left) => {
  const review = { findings: [], notTried: '' };
  expect(pullOf(written({ body }), { ...OF, review }).body.split('\n\n##')[0]).toBe(left);
});
