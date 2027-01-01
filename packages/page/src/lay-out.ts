import { Lexer, type MarkedToken, type Token, type Tokens } from 'marked';

interface Address {
  readonly address: string;
  /** What the browser is given, when it can be opened: the same address, in its plain form. */
  readonly opens?: string;
  readonly title?: string;
}

export interface Item {
  /** Undefined without a box to tick. */
  readonly done: boolean | undefined;
  readonly of: readonly Piece[];
}

/** A piece of a text in Markdown. Nothing of what is written is left out of them. */
export type Piece =
  | { readonly is: 'words' | 'code' | 'written'; readonly text: string }
  | { readonly is: 'break' | 'rule' | 'mark' }
  | {
      readonly is: 'strong' | 'em' | 'struck' | 'line' | 'paragraph' | 'quote';
      readonly of: readonly Piece[];
    }
  | { readonly is: 'title'; readonly depth: number; readonly of: readonly Piece[] }
  /** Without words of its own when it is written as an address. */
  | (Address & { readonly is: 'link'; readonly of: readonly Piece[] })
  | (Address & { readonly is: 'picture'; readonly text: string })
  | { readonly is: 'block'; readonly about: string; readonly text: string }
  | {
      readonly is: 'list';
      /** Undefined without numbers. */
      readonly first: number | undefined;
      readonly items: readonly Item[];
    }
  | {
      readonly is: 'table';
      readonly head: readonly (readonly Piece[])[];
      readonly rows: readonly (readonly (readonly Piece[])[])[];
    };

/** More would stop the page that draws them. */
const MOST_PIECES = 5_000;
const DEEPEST = 24;

/** What `markOf` of the engine adds to the issues that it creates, and nothing beside it. */
const MARK = /^<!-- monster-oven: [0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12} -->$/;

class TooMuch extends Error {}

function addressOf(href: string, title: string | null | undefined): Address {
  const url = URL.canParse(href) ? new URL(href) : undefined;
  // As in the shell, which opens no other.
  const opens = url?.protocol === 'https:' && url.username === '' && url.password === '';
  return { address: href, ...(opens && { opens: url.href }), ...(title ? { title } : {}) };
}

/** The pieces of a text. Undefined when it is too much to be drawn in pieces. */
export function layOut(text: string): readonly Piece[] | undefined {
  let many = 0;

  const all = (tokens: readonly Token[], depth: number): Piece[] => {
    if (depth > DEEPEST) throw new TooMuch();
    return tokens.flatMap((token) => {
      many += 1;
      if (many > MOST_PIECES) throw new TooMuch();
      return pieceOf(token as MarkedToken, depth + 1);
    });
  };

  const cells = (row: readonly Tokens.TableCell[], depth: number) =>
    row.map(({ tokens }) => all(tokens, depth));

  function pieceOf(token: MarkedToken, depth: number): Piece | [] {
    const inside = (tokens: readonly Token[]) => all(tokens, depth);
    switch (token.type) {
      case 'space':
      case 'checkbox':
        return [];
      case 'text':
        return token.tokens
          ? { is: 'line', of: inside(token.tokens) }
          : { is: 'words', text: token.text };
      case 'escape':
        return { is: 'words', text: token.text };
      case 'paragraph':
      case 'strong':
      case 'em':
        return { is: token.type, of: inside(token.tokens) };
      case 'del':
        return { is: 'struck', of: inside(token.tokens) };
      case 'blockquote':
        return { is: 'quote', of: inside(token.tokens) };
      case 'heading':
        return { is: 'title', depth: token.depth, of: inside(token.tokens) };
      case 'br':
        return { is: 'break' };
      case 'hr':
        return { is: 'rule' };
      case 'codespan':
        return { is: 'code', text: token.text };
      case 'code':
        return { is: 'block', about: token.lang ?? '', text: token.text };
      case 'link': {
        const address = addressOf(token.href, token.title);
        if (!token.autolink) return { is: 'link', ...address, of: inside(token.tokens) };
        return address.opens !== undefined
          ? { is: 'link', ...address, of: [] }
          : { is: 'words', text: token.text };
      }
      case 'image':
        return { is: 'picture', text: token.text, ...addressOf(token.href, token.title) };
      case 'list':
        return {
          is: 'list',
          first: token.start === '' ? undefined : token.start,
          items: token.items.map(({ task, checked, tokens }) => ({
            done: task ? checked === true : undefined,
            of: inside(tokens),
          })),
        };
      case 'table':
        return {
          is: 'table',
          head: cells(token.header, depth),
          rows: token.rows.map((row) => cells(row, depth)),
        };
      case 'html':
        if (MARK.test(token.raw.trim())) return { is: 'mark' };
        return asWritten(token);
      default:
        return asWritten(token);
    }
  }

  try {
    const tokens = new Lexer({ gfm: true, breaks: true }).lex(text);
    // A link can be told by a name. The name is shown where its address is told.
    const names = new Set(
      tokens.flatMap((token) => (token.type === 'def' ? wordsIn(token.raw) : [])),
    );
    return tokens.flatMap((token) => {
      const pieces = all([token], 0);
      return token.type === 'html' || isWhole(token.raw, pieces, names) ? pieces : asWritten(token);
    });
  } catch (error) {
    // The second is a text so deep that it cannot even be read.
    if (error instanceof TooMuch || error instanceof RangeError) return undefined;
    throw error;
  }
}

const asWritten = ({ raw }: Pick<Token, 'raw'>): Piece => ({
  is: 'written',
  text: raw.replace(/\n+$/, ''),
});

const wordsIn = (text: string): string[] => text.match(/[\p{L}\p{N}]+/gu) ?? [];

function countOf(words: readonly string[]): ReadonlyMap<string, number> {
  const count = new Map<string, number>();
  for (const word of words) count.set(word, (count.get(word) ?? 0) + 1);
  return count;
}

/** Some words are dropped by who reads Markdown, such as a cell with no column. */
function isWhole(raw: string, pieces: readonly Piece[], names: ReadonlySet<string>): boolean {
  const shown = countOf(wordsIn(textsOf(pieces).join(' ')));
  return [...countOf(wordsIn(raw))].every(([word, many]) => {
    // GitHub and this page count by themselves the numbers of a list.
    const least = /^\d+$/.test(word) ? 1 : many;
    return (shown.get(word) ?? 0) >= least || names.has(word);
  });
}

function textsOf(pieces: readonly Piece[]): string[] {
  return pieces.flatMap((piece) => {
    switch (piece.is) {
      case 'words':
      case 'code':
      case 'written':
        return [piece.text];
      case 'block':
        return [piece.about, piece.text];
      case 'link':
        return [...textsOf(piece.of), piece.address, piece.title ?? ''];
      case 'picture':
        return [piece.text, piece.address, piece.title ?? ''];
      case 'list':
        return piece.items.flatMap((item, at) => [
          ...(piece.first === undefined ? [] : [String(piece.first + at)]),
          ...(item.done ? ['x', 'X'] : []),
          ...textsOf(item.of),
        ]);
      case 'table':
        return [...piece.head, ...piece.rows.flat()].flatMap(textsOf);
      case 'break':
      case 'rule':
      case 'mark':
        return [];
      default:
        return textsOf(piece.of);
    }
  });
}
