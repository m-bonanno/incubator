import { expect, it } from 'vitest';
import { createPrinted } from './printed.ts';

const after = (...parts: (string | Buffer)[]) => {
  const printed = createPrinted();
  for (const part of parts) printed.add(Buffer.from(part));
  return printed.end();
};

it('is what was printed, as it is read without a terminal', () => {
  expect(after('one\r\n', '\u001b[31mtwo\u001b[39m\n\n')).toBe('one\ntwo');
  expect(after('10%\r50%\r100%\ndone\u0007\0')).toBe('100%\ndone');
  expect(after('\tkept')).toBe('\tkept');
  expect(after()).toBe('');
});

it('puts together a letter that came in two parts', () => {
  const letter = Buffer.from('è');
  expect(after(letter.subarray(0, 1), letter.subarray(1))).toBe('è');
});

it('is only the end of a long one, from the beginning of a line', () => {
  const lines = Array.from({ length: 100_000 }, (_, at) => `line ${String(at)}`);
  const end = after(...lines.map((line) => `${line}\n`)).split('\n');
  expect(end.at(-1)).toBe('line 99999');
  expect(end).toHaveLength(200);
  expect(end[0]).toBe('line 99800');
  const wide = after(`${'è'.repeat(50_000)}\n`, `${'x'.repeat(9_000)}\n`, 'y'.repeat(9_000));
  expect(wide).toBe(`${'x'.repeat(9_000)}\n${'y'.repeat(9_000)}`);
});

it('has the end of a line that is too long by itself', () => {
  expect(after('x'.repeat(500_000), 'end')).toBe(`${'x'.repeat(19_997)}end`);
});

it('is without the codes of a terminal, also those of a link', () => {
  const link = (to: string) => `\u001b]8;;${to}\u0007`;
  expect(after(`see ${link('https://made-up.example')}here${link('')}\nend`)).toBe('see here\nend');
  expect(after('100%\r\u001b[K\n')).toBe('100%');
});

const LINK = '\u001b]8;;';
it.each([
  ...['\u001b[', '\u001b[1;', LINK, '\r', 'x\r', ' ', '\n'].map((piece) => [piece, 1] as const),
  // In lines, each as long as one can be.
  [LINK, 3_999] as const,
])('does not hold the engine, also when it is full of %j, %i in a line', (piece, times) => {
  const line = times === 1 ? piece : `${piece.repeat(times)}\n`;
  const from = process.threadCpuUsage();
  after(line.repeat(Math.ceil(1_000_000 / line.length)));
  const { user, system } = process.threadCpuUsage(from);
  expect((user + system) / 1000).toBeLessThan(1_000);
});
