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

it('names the limit of a small issue only where there is one', () => {
  expect(ticketOf({ ...OF, isLimited: true }).text).toMatch(/400 lines\. Never take a test away/);
  expect(ticketOf(OF).text).not.toContain('400 lines');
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
  // What is asked is what is checked.
  expect(textCommand(12, 'conventional')).not.toContain('subject in lower case');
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
  ['```js\nwith no end', '```js\nwith no end\n```'],
  ['```js\nx\n```', '```js\nx\n```'],
  ['~~~~\n```\nx', '~~~~\n```\nx\n~~~~'],
  ['Words\n\n🤖 Generated with Claude Code', 'Words'],
  ['Fixes fixes #9', '#9'],
  ['Closes GH-9 and resolves: gh-8', 'GH-9 and gh-8'],
  ['Fixes https://github.com/acme/shop/pull/9', 'https://github.com/acme/shop/pull/9'],
  ['**Fixes** #9 and closes\n#8', '**** #9 and #8'],
])('closes no other issue, and says by whom it was written to nobody: %j', (body, left) => {
  const review = { findings: [], notTried: '' };
  expect(pullOf(written({ body }), { ...OF, review }).body.split('\n\n##')[0]).toBe(left);
});

it('says what was left in the language of the repository, when the review gives it', () => {
  const review = {
    findings: [{ ...left, what: 'Troppo lento', inPull: 'Too slow' }],
    ...{ notTried: 'La pagina', notTriedInPull: 'The page' },
  };
  const { body } = pullOf(written(), { ...OF, review });
  expect(body).toContain('- Left as it is, src/a.ts:1: Too slow\n- The page\n');
  expect(body).not.toMatch(/Troppo|La pagina/);
});

const NONE = { findings: [], notTried: '' };
const bodyOf = (body: string) =>
  pullOf(written({ body }), { ...OF, review: NONE }).body.split('\n\n## How')[0];

it.each([
  ['a comment', 'Words\n<!-- with no end', 'Words\n< !-- with no end'],
  ['one made of two', '<!-<!-- x -->- text', '< !-< !-- x -->- text'],
  ['one in a word that closes', 'closes<!-- x --> #9', 'closes< !-- x --> #9'],
  ['a fold', '<details><summary>More</summary>', '< details>< summary>More< /summary>'],
  ['an instruction', '<?x\nhidden', '< ?x\nhidden'],
  ['a sign for it', 'fixes &#35;9', 'fixes & #35;9'],
  ['a person', 'Ask _@name_, or (@org/team)', 'Ask _@ name_, or (@ org/team)'],
  ['a code that ends before', '`a` <b> `c`', '`a` < b> `c`'],
  ['a code of two lines', '`a\n` <b> `', '`a\n` < b> `'],
  ['a code cut by a table', '| ` | <b> ` |', '| ` | < b> ` |'],
  ['a code cut by a link', '[x](/a`b) <b> `', '[x](/a`b) < b> `'],
  ['a code cut by a sign', '\\`<b>`', '\\`< b>`'],
  ['a code of a list that has ended', '- ```\n  x\n\n<b>', '- ```\n  x\n\n< b>'],
  ['a hidden sign', 'a\u202eb\u200bc\r\nd', 'abc\nd'],
])('lets nothing in the words of Claude act on GitHub: %s', (_, body, is) => {
  expect(bodyOf(body)).toBe(is);
});

it.each([
  'The `<!--` of a page is kept.\n\nImportant words',
  'Uses `@acme/shop` and ``a ` <b>``, if a < b and c@d.example',
  '```npm test``` is run by CI.\n\nMore words.',
  '```tsx\n<Door name="@a" /> `x\n```\n\nWords',
])('leaves code as it is, and plain words too: %j', (body) => {
  expect(bodyOf(body)).toBe(body);
});

it.each([
  ['  ```js\n  x', '```js\n  x\n```'],
  ['``` a`b\n\nx\n\n```', '``` a`b\n\nx\n\n```\n```'],
  ['```\nx\n```\u00a0\ny', '```\nx\n```\u00a0\ny\n```'],
])('closes a block of code that GitHub would leave open: %j', (body, is) => {
  // With words before it, so that it does not begin the text.
  expect(bodyOf(`Words\n\n${body}`)).toBe(`Words\n\n${is}`);
});

it('lets nothing in the words of the review act on GitHub either', () => {
  const what = '<details> fixes fixes #9, says @name';
  const review = { findings: [{ ...left, what }], notTried: '<!-- hidden' };
  const { body } = pullOf(written(), { ...OF, review });
  expect(body).toContain(
    '- Left as it is, src/a.ts:1: < details> #9, says @ name\n- < !-- hidden\n',
  );
  expect(body).toMatch(/\n\nCloses #12\n$/);
});

it.each([
  ['fix: GH-9', 'fix: GH 9'],
  ['fix: https://github.com/acme/shop/issues/9', 'fix: issues 9'],
  ['fix: acme/shop#9', 'fix: acme/shop 9'],
  ['fix: ask @acme/team', 'fix: ask @ acme/team'],
  ['fix:\u200b\n \u202ethe #\u200b9', 'fix: the 9'],
  ['fix: keep Array<string> in `<Door>`', 'fix: keep Array<string> in `<Door>`'],
])('has a title that only names the change: %j', (title, is) => {
  expect(pullOf(written({ title }), { ...OF, review: NONE }).title).toBe(is);
});
