import type { State } from '@monster-oven/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Factory } from './factory.tsx';

const NAMES = ['Issue', 'Preparazione', 'Lavoro', 'Controlli', 'Il tuo OK', 'Unite e rilasciate'];

function shown(state: State | undefined) {
  const html = renderToStaticMarkup(<Factory state={state} />);
  const [, list = ''] = /<ol[^>]*>(.*)<\/ol>/s.exec(html) ?? [];
  const text = (part: string) =>
    part
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  return {
    html,
    text: text(html),
    stations: list
      .split(/<li(?=[ >])/)
      .slice(1)
      .map((item) => text(`<li${item}`)),
  };
}

describe('the factory with no repository', () => {
  const page = shown({ repositories: [] });

  it('shows the six stations in their order, each empty', () => {
    expect(page.stations).toEqual(NAMES.map((name) => `${name} Vuota`));
  });

  it('shows the name and says that there is no repository', () => {
    expect(page.html).toMatch(/<h1[^>]*>Monster Oven<\/h1>/);
    expect(page.text).toContain('Nessun repository ancora');
  });

  it('shows no number and no control', () => {
    expect(page.text).toContain('Monster Oven');
    expect(page.text).not.toMatch(/\d/);
    expect(page.html).not.toMatch(/<(button|a|input|select|textarea)[ >]/);
  });
});

describe('the factory with a state that cannot be read', () => {
  const page = shown(undefined);

  it('says so, and claims nothing of the stations', () => {
    expect(page.text).toContain('Lo stato non si può leggere');
    expect(page.text).not.toContain('Nessun repository');
    expect(page.stations).toEqual(NAMES);
  });
});
