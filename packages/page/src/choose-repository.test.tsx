import { describe, expect, it, vi } from 'vitest';
import { ChooseRepository, type Mine } from './choose-repository.tsx';
import { shown } from './fixtures/shown.tsx';
import type { Problem } from './words.ts';

const page = (mine?: Mine, problem?: Problem) =>
  shown(
    <ChooseRepository
      mine={mine}
      problem={problem}
      onChoose={vi.fn()}
      onRetry={vi.fn()}
      onBack={vi.fn()}
    />,
  );
const INPUT = /<input[^>]*role="combobox"/;
const NOT_WHOLE = /elenco non è completo.*single sign-on/;

describe('the choice of a repository', () => {
  it('says that it reads them, with nothing to choose yet', () => {
    const { text, html } = page();
    expect(text).toContain('Aggiungi un repository');
    expect(text).toContain('Leggo i tuoi repository');
    expect(html).not.toMatch(INPUT);
  });

  it('has a named field to search in', () => {
    const { text, html } = page({ repositories: [{ id: 1, name: 'acme/shop' }], whole: true });
    expect(html).toMatch(INPUT);
    expect(text).toContain('Repository');
    expect(text).not.toMatch(NOT_WHOLE);
    expect(text).not.toContain('Leggo');
  });

  it('says that the list is not whole, and why', () => {
    const { text, html } = page({ repositories: [{ id: 1, name: 'acme/shop' }], whole: false });
    expect(html).toMatch(INPUT);
    expect(text).toMatch(NOT_WHOLE);
  });

  it('says that there is none, and does not claim it when the list is not whole', () => {
    expect(page({ repositories: [], whole: true }).text).toContain(
      'Questo account non ha nessun repository.',
    );
    const { text } = page({ repositories: [], whole: false });
    expect(text).toMatch(NOT_WHOLE);
    expect(text).not.toContain('nessun repository');
  });

  it('says why it cannot, and offers to try again', () => {
    const { text, html } = page(undefined, { kind: 'signed out' });
    expect(text).toContain('gh auth login');
    expect(text).toContain('Riprova');
    expect(text).not.toContain('Leggo');
    expect(html).not.toMatch(INPUT);
  });
});
