import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shown } from './fixtures/shown.tsx';
import { english } from './languages/english.ts';
import { layOut } from './lay-out.ts';
import { layOutApart, LIMIT_MS, Pieces, Written } from './written.tsx';

const drawn = (text: string, under = 1) =>
  shown(<Pieces pieces={layOut(text) ?? []} under={under} />);

describe('the text of an issue', () => {
  it('has titles that go on from the one above', () => {
    expect(drawn('# a\n\n## b').html).toMatch(/<h2[^>]*>a<\/h2>.*<h3[^>]*>b<\/h3>/);
    expect(drawn('# a\n\n###### b', 3).html).toMatch(/<h4[^>]*>a<\/h4>.*<h6[^>]*>b<\/h6>/);
  });

  it('has lists, and boxes that only tell', () => {
    const { html, text } = drawn('- [ ] one\n- [x] two\n\n5. five');
    expect(html.match(/role="checkbox"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-checked="false"[^]*one[^]*aria-checked="true"[^]*two/);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2);
    expect(html).toMatch(/<ol start="5"/);
    expect(text).not.toContain('[x]');
  });

  it('shows the whole address of a link, which is what is pressed', () => {
    const { html, text } = drawn('[safe](https://example.com/a?b=c "title")');
    expect(text).toBe('safe ( https://example.com/a?b=c «title»)');
    expect(html).toMatch(
      /<a [^>]*href="https:\/\/example.com\/a\?b=c"[^>]*>https:\/\/example.com\/a\?b=c<\/a>/,
    );
    expect(html).toMatch(/target="_blank"/);
    expect(html).not.toMatch(/<a [^>]*>safe/);
  });

  it('opens nothing else, and loads nothing', () => {
    const { html, text } = drawn(
      '[a](javascript:alert(1)) ![b](https://example.com/c.png) ![d](data:image/png;base64,AA)',
    );
    expect(text).toContain('a (javascript:alert(1))');
    expect(text).toContain('Immagine, non caricata: b ( https://example.com/c.png )');
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).not.toMatch(/<img|src=/);
  });

  it('shows what GitHub hides, and runs none of it', () => {
    const { html, text } = drawn(
      '<script>a</script>\n\n<!-- b -->\n\n[//]: # (c)\n\nd&#8203;e\u202e',
    );
    expect(text).toBe('<script>a</script> <!-- b --> [//]: # (c) d&#8203;e⟨U+202E⟩');
    expect(html).not.toContain('<script');
  });

  it('tells our mark with words, in both languages', () => {
    const pieces = [{ is: 'mark' }] as const;
    expect(drawn('<!-- monster-oven: 3f0e7a52-0d0c-4a5e-9a35-0b1f6f1d2c3b -->').text).toBe(
      "Qui c'è il segno con cui Monster Oven ritrova le issue che crea.",
    );
    expect(shown(<Pieces pieces={pieces} under={1} />, english).text).toContain('mark');
  });
});

describe('a text that is laid out apart', () => {
  class Apart {
    static last: Apart;
    onmessage?: (event: { data: unknown }) => void;
    onerror?: (event: { preventDefault: () => void }) => void;
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() {
      Apart.last = this;
    }
  }
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', Apart);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is shown as it is written until then only to who cannot wait', () => {
    expect(shown(<Written text="## a" under={1} />).text).toBe('## a');
  });

  it('is told when it is done, and the other is ended', () => {
    const tell = vi.fn();
    layOutApart('a', tell);
    expect(Apart.last.postMessage).toHaveBeenCalledWith('a');
    Apart.last.onmessage?.({ data: [{ is: 'rule' }] });
    vi.advanceTimersByTime(LIMIT_MS);
    expect(tell.mock.calls).toEqual([[[{ is: 'rule' }]]]);
    expect(Apart.last.terminate).toHaveBeenCalled();
  });

  it.each([
    ['takes too long', () => vi.advanceTimersByTime(LIMIT_MS)],
    ['fails', () => Apart.last.onerror?.({ preventDefault: vi.fn() })],
    ['cannot be laid out', () => Apart.last.onmessage?.({ data: undefined })],
  ])('stays as it is written when it %s', (_why, happens) => {
    const tell = vi.fn();
    layOutApart('a', tell);
    happens();
    expect(tell.mock.calls).toEqual([['as written']]);
    expect(Apart.last.terminate).toHaveBeenCalled();
  });

  it('tells nothing to who has left', () => {
    const tell = vi.fn();
    layOutApart('a', tell)();
    vi.advanceTimersByTime(LIMIT_MS);
    expect(Apart.last.terminate).toHaveBeenCalled();
    expect(tell).not.toHaveBeenCalled();
  });
});
