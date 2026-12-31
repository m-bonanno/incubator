import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { reasonIn, Stopped } from './stopped.tsx';

describe('the page for an engine that is not there', () => {
  it.each([
    [
      'failed' as const,
      'Il motore non è partito',
      'Senza il motore Monster Oven non può mostrare nulla. Prova ad avviarlo di nuovo. Se non basta, chiudi la finestra e riapri l&#x27;app: il motivo è scritto nel terminale.',
    ],
    [
      'lost' as const,
      'Il motore si è fermato',
      'Quello che vedevi non è più aggiornato. Avvialo di nuovo per continuare.',
    ],
  ])('says what happened when it %s, with one button', (why, title, words) => {
    const html = renderToStaticMarkup(<Stopped why={why} onStart={() => undefined} />);
    expect(html).toMatch(new RegExp(`<h1[^>]*>${title}</h1>`));
    expect(html).toContain(words);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('Avvia di nuovo');
  });

  it('reads what happened from its address', () => {
    expect(reasonIn('?why=lost')).toBe('lost');
    expect(reasonIn('?why=failed')).toBe('failed');
    expect(reasonIn('')).toBe('failed');
  });
});
