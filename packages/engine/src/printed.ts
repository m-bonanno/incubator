import { stripVTControlCharacters } from 'node:util';

const MOST_BYTES = 128 * 1024;
const MOST_LINES = 200;
const MOST_LETTERS = 20_000;

/** The end of what a program prints, however much it is. */
export function createPrinted() {
  let parts: Buffer[] = [];
  let length = 0;
  return {
    add: (part: Buffer): void => {
      parts.push(part);
      length += part.length;
      if (length < 2 * MOST_BYTES) return;
      parts = [Buffer.concat(parts).subarray(-MOST_BYTES)];
      length = MOST_BYTES;
    },
    end: (): string => {
      const text = Buffer.concat(parts)
        .toString()
        .split('\n')
        // Each line is cut first: for a code that does not end, what strips them looks for its end
        // up to the end of the text, once for each of them.
        .map((line) => stripVTControlCharacters(line.slice(-MOST_LETTERS)).trimEnd())
        // Without what a program writes over, as a percentage.
        .map((line) => line.slice(line.lastIndexOf('\r') + 1))
        .join('\n')
        .replaceAll(/[^\P{Cc}\n\t]/gu, '')
        .trimEnd();
      const all = text.split('\n').slice(-MOST_LINES).join('\n');
      if (all.length <= MOST_LETTERS) return all;
      const end = all.slice(-MOST_LETTERS);
      const first = end.indexOf('\n');
      return first === -1 ? end : end.slice(first + 1);
    },
  };
}
