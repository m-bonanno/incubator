import { describe, expect, it, vi } from 'vitest';
import { shown } from './fixtures/shown.tsx';
import { WholePage } from './whole-page.tsx';

describe('a whole page', () => {
  const page = shown(
    <WholePage title="Un titolo" sentence="Una frase." beside="Di fianco" onBack={vi.fn()}>
      La carta
    </WholePage>,
  );

  it('has the way back, the title, the sentence, the card and what is beside it, in this order', () => {
    expect(page.text).toBe('Indietro Un titolo Una frase. La carta Di fianco');
  });

  it('has a title that can take the focus and is no Tab stop', () => {
    expect(page.html).toMatch(/<h1[^>]*tabindex="-1"[^>]*>Un titolo<\/h1>/);
  });
});
