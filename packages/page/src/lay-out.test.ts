import { expect, it } from 'vitest';
import { layOut, type Piece } from './lay-out.ts';

const words = (text: string): Piece => ({ is: 'words', text });
const em = (text: string): Piece => ({ is: 'em', of: [words(text)] });
const item = (text: string, done?: boolean) =>
  ({ done, of: [{ is: 'line', of: [words(text)] }] }) as const;
const line = (...of: Piece[]): Piece => ({ is: 'paragraph', of });
const written = (text: string): Piece => ({ is: 'written', text });

it.each<[string, string, Piece[]]>([
  ['a title', '## Done *when*', [{ is: 'title', depth: 2, of: [words('Done '), em('when')] }]],
  ['each line, as GitHub does', 'One\r\ntwo', [line(words('One'), { is: 'break' }, words('two'))]],
  [
    'what is stressed',
    '**a** *b* ~~c~~ `<d>`',
    [
      line(
        { is: 'strong', of: [words('a')] },
        words(' '),
        em('b'),
        words(' '),
        { is: 'struck', of: [words('c')] },
        words(' '),
        { is: 'code', text: '<d>' },
      ),
    ],
  ],
  [
    'boxes to tick',
    '- [ ] one\n- [x] two\n- three',
    [
      {
        is: 'list',
        first: undefined,
        items: [item('one', false), item('two', true), item('three')],
      },
    ],
  ],
  [
    'numbers, from the first',
    '3. a\n4. b',
    [
      {
        is: 'list',
        first: 3,
        items: [item('a'), item('b')],
      },
    ],
  ],
  ['a quote and a line', '> a\n\n---', [{ is: 'quote', of: [line(words('a'))] }, { is: 'rule' }]],
  [
    'code, with what is written beside it',
    '```js and more\n<b>\n```',
    [{ is: 'block', about: 'js and more', text: '<b>' }],
  ],
  [
    'a table',
    '| a | b |\n|---|---|\n| c | `d` |',
    [
      {
        is: 'table',
        head: [[words('a')], [words('b')]],
        rows: [[[words('c')], [{ is: 'code', text: 'd' }]]],
      },
    ],
  ],
])('lays out %s', (_what, text, pieces) => {
  expect(layOut(text)).toEqual(pieces);
});

const link = (address: string, opens?: string, title?: string): Piece => ({
  is: 'link',
  address,
  ...(opens === undefined ? {} : { opens }),
  ...(title === undefined ? {} : { title }),
  of: [words('a')],
});
const alone = (address: string, opens: string): Piece => ({ is: 'link', address, opens, of: [] });

it.each<[string, Piece]>([
  ['[a](https://example.com/b "c")', link('https://example.com/b', 'https://example.com/b', 'c')],
  ['https://example.com/a', alone('https://example.com/a', 'https://example.com/a')],
  ['<https://EXAMPLE.com>', alone('https://EXAMPLE.com', 'https://example.com/')],
  // Its letters only look like those of the other site, and its plain form tells it.
  ['[a](https://ехаmple.com)', link('https://ехаmple.com', 'https://xn--mple-43d3a6i.com/')],
  ['[a](http://example.com)', link('http://example.com')],
  ['[a](javascript:alert(1))', link('javascript:alert(1)')],
  ['[a](https://github.com@example.com)', link('https://github.com@example.com')],
  ['[a](../b.md)', link('../b.md')],
  ['www.example.com', words('www.example.com')],
  ['a@example.com', words('a@example.com')],
  [
    '![a](https://example.com/b.png)',
    {
      is: 'picture',
      text: 'a',
      address: 'https://example.com/b.png',
      opens: 'https://example.com/b.png',
    },
  ],
])('tells the whole address of %s, and whether it opens', (text, piece) => {
  const [first] = layOut(text) ?? [];
  expect(first).toEqual(line(piece));
});

const MARK = '<!-- monster-oven: 3f0e7a52-0d0c-4a5e-9a35-0b1f6f1d2c3b -->';

it('keeps HTML as it is written, comments too, and tells our own mark apart', () => {
  expect(layOut('a <b onclick="x">c</b>')).toEqual([
    line(words('a '), written('<b onclick="x">'), words('c'), written('</b>')),
  ]);
  expect(layOut('<!-- hidden -->\n\n<script>alert(1)</script>')).toEqual([
    written('<!-- hidden -->'),
    written('<script>alert(1)</script>'),
  ]);
  expect(layOut(`a\n\n${MARK}\n`)).toEqual([line(words('a')), { is: 'mark' }]);
  for (const other of [
    `${MARK} more`,
    MARK.replace('3f0e7a52', 'obey me'),
    '<!-- monster-oven: -->',
  ])
    expect(layOut(other)).toEqual([written(other)]);
});

it.each([
  ['what a link is called elsewhere', '[//]: # (hidden)'],
  ['a cell that has no column', '| a |\n|---|\n| b | hidden |'],
  ['a number that is not the next', '1. a\n7. b'],
])('leaves as it is written what would hide %s', (_what, text) => {
  expect(layOut(text)).toEqual([written(text)]);
});

it('knows a link by the name that is told elsewhere', () => {
  expect(layOut('[a][name]\n\n[name]: https://example.com/')).toEqual([
    line(link('https://example.com/', 'https://example.com/')),
    written('[name]: https://example.com/'),
  ]);
});

it.each([
  ['too deep', '>'.repeat(200)],
  ['deeper than the computer can follow', '>'.repeat(65_000)],
  ['of too many pieces', '# a\n'.repeat(10_000)],
])('lays out nothing that is %s', (_what, text) => {
  expect(layOut(text)).toBeUndefined();
});
