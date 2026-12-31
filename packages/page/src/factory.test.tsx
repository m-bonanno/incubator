import type { State } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { Factory } from './factory.tsx';
import { added, AT, issue, open, pull } from './fixtures/open.ts';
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
    // Each has one heading, and lists of its own inside.
    stations: list
      .split(/<h2(?=[ >])/)
      .slice(1)
      .map((station) => textOf(`<h2${station}`)),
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
  const page = factory({ repositories: [added(1, 'acme/shop'), added(2, 'acme/<b>site</b>')] });

  it('lists each with its profile and the way to take it off, then the way to add', () => {
    expect(page.text).toContain(
      'acme/shop Vedi il profilo Togli acme/<b>site</b> Vedi il profilo Togli Aggiungi un repository',
    );
    expect(page.text).not.toContain('Nessun repository');
    expect(page.controls).toBe(5);
  });

  it('claims nothing of issues and checks, which are not read yet', () => {
    const not = 'acme/shop Non ancora letto acme/<b>site</b> Non ancora letto';
    expect(page.stations).toEqual(
      NAMES.map((name) => `${name} ${['Issue', 'Controlli'].includes(name) ? not : 'Vuota'}`),
    );
  });

  it('has the issues in the first station and the pull requests in the fourth', () => {
    const read = open([issue(25, 'Fix it')], [pull(62)]);
    const { stations } = factory({ repositories: [added(1, 'acme/shop', { open: read })] });
    expect(stations.map((text) => [text.includes('Fix it'), text.includes('PR 62')])).toEqual([
      [true, false],
      [false, false],
      [false, false],
      [false, true],
      [false, false],
      [false, false],
    ]);
  });

  it('says why nothing is read, once for all, and keeps what was read', () => {
    const repositories = [1, 2].map((id) =>
      added(id, 'acme/shop', { open: open([issue(25, 'Fix it')]) }),
    );
    const { text } = factory({ repositories, failure: { kind: 'no network' } });
    expect(text.match(/GitHub non si raggiunge/g)).toHaveLength(1);
    expect(text.match(/Fix it/g)).toHaveLength(2);
    expect(text).toContain('Letto');
    expect(factory({ repositories, restsUntil: AT }).text).toContain('Restano poche letture');
  });

  it('says beside its name what is wrong with one repository', () => {
    const gone = added(1, 'acme/shop', { failure: { kind: 'not found' } });
    expect(factory({ repositories: [gone] }).text).toContain(
      'acme/shop GitHub non trova più questo repository',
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
