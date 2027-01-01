import type { ChangedFile } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { LinesOf, type Lines } from './changed-files.tsx';
import { shown } from './fixtures/shown.tsx';

const FILE: ChangedFile = { path: 'src/a.ts', is: 'changed', added: 1, removed: 1 };
const lines = (told: Lines['told']) =>
  shown(<LinesOf path="src/a.ts" told={told} onLines={vi.fn()} />);

describe('the lines of a file', () => {
  it('are text, with their signs and with what would not be seen', () => {
    const written = '@@ -1 +1 @@\n-<b>old</b>\n+new\u202e';
    const { html, text } = lines({ value: [{ ...FILE, lines: written }] });
    expect(text).toBe('@@ -1 +1 @@ -<b>old</b> +new⟨U+202E⟩');
    expect(html).not.toContain('<b>');
  });

  it('are said to be read, too many, or not to be had', () => {
    expect(lines(undefined).text).toBe('Leggo le righe…');
    expect(lines({ value: [FILE] }).text).toContain('troppe');
    expect(lines({ problem: { kind: 'broken' } }).text).toMatch(/Il motore.*Riprova$/);
  });
});
