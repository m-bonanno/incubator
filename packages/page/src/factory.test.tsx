import type { State } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { facts } from '../../core/src/fixtures/facts.ts';
import { Factory } from './factory.tsx';
import { shown, textOf } from './fixtures/shown.ts';

const NAMES = ['Issue', 'Preparazione', 'Lavoro', 'Controlli', 'Il tuo OK', 'Unite e rilasciate'];
const CONTROLS = /<(button|a|input|select|textarea)[ >]/g;

function factory(state: State | undefined) {
  const { html, text } = shown(
    <Factory state={state} onAdd={vi.fn()} onProfile={vi.fn()} onRemove={vi.fn()} />,
  );
  const [, list = ''] = /<ol[^>]*>(.*)<\/ol>/s.exec(html) ?? [];
  return {
    html,
    text,
    controls: html.match(CONTROLS)?.length ?? 0,
    stations: list
      .split(/<li(?=[ >])/)
      .slice(1)
      .map((item) => textOf(`<li${item}`)),
  };
}

describe('the factory with no repository', () => {
  const page = factory({ repositories: [] });

  it('shows the six stations in their order, each empty', () => {
    expect(page.stations).toEqual(NAMES.map((name) => `${name} Vuota`));
  });

  it('shows the name and says that there is no repository', () => {
    expect(page.html).toMatch(/<h1[^>]*>Monster Oven<\/h1>/);
    expect(page.text).toContain('Nessun repository ancora');
  });

  it('shows no number, and one control: the one that adds', () => {
    expect(page.text).toContain('Aggiungi un repository');
    expect(page.text).not.toMatch(/\d/);
    expect(page.controls).toBe(1);
    expect(page.html).not.toMatch(/aria-disabled="true"| disabled/);
  });
});

describe('the factory with repositories', () => {
  const choices = { base: 'main', way: 'squash', checks: [], release: { how: 'never' } } as const;
  const profile = { facts: facts(), choices };
  const page = factory({
    repositories: [
      { id: 1, name: 'acme/shop', profile },
      { id: 2, name: 'acme/<b>site</b>', profile },
    ],
  });

  it('lists each with its profile and the way to take it off, then the way to add', () => {
    expect(page.text).toContain(
      'acme/shop Vedi il profilo Togli acme/<b>site</b> Vedi il profilo Togli Aggiungi un repository',
    );
    expect(page.text).not.toContain('Nessun repository');
    expect(page.controls).toBe(5);
  });

  it('claims nothing of issues and checks, which are not read yet', () => {
    expect(page.stations).toEqual(
      NAMES.map((name) =>
        ['Issue', 'Controlli'].includes(name) ? `${name} Non ancora letti` : `${name} Vuota`,
      ),
    );
  });
});

describe('the factory with profiles that cannot be read', () => {
  const page = factory({ repositories: [], unreadable: 'C:\\made-up\\profiles.json' });

  it('says so, with the path, and that none can be added until then', () => {
    expect(page.text).toContain('I profili salvati non si possono leggere');
    expect(page.text).toContain('C:\\made-up\\profiles.json');
    expect(page.text).toContain('non puoi aggiungere repository');
    expect(page.controls).toBe(0);
  });

  it('claims nothing: neither that there is no repository, nor that a station is empty', () => {
    expect(page.text).not.toContain('Nessun repository');
    expect(page.stations).toEqual(NAMES);
  });
});

describe('the factory with a state that cannot be read', () => {
  const page = factory(undefined);

  it('says so, and claims nothing of the stations', () => {
    expect(page.text).toContain('Lo stato non si può leggere');
    expect(page.text).not.toContain('Nessun repository');
    expect(page.stations).toEqual(NAMES);
    expect(page.controls).toBe(0);
  });
});
