import { Field } from '@base-ui/react/field';
import { Checkbox, Prose, ScrollArea, Separator, Stack, Surface, Text, Title } from '@viraui/react';
import { Fragment, memo, useEffect, useState, type ReactNode } from 'react';
import { useWords } from './languages/speak.tsx';
import type { Item, Piece } from './lay-out.ts';
import { visible } from './next-order.ts';

type Of<Is extends Piece['is']> = Extract<Piece, { is: Is }>;

/** Most texts take a few thousandths of a second. The rest is for a computer that is busy. */
export const LIMIT_MS = 3_000;

/**
 * Lays a text out away from the page, and gives up after a while: anybody can have written it, and
 * there are short texts that keep every reader of Markdown busy for minutes.
 */
export function layOutApart(
  text: string,
  tell: (pieces: readonly Piece[] | 'as written') => void,
): () => void {
  const apart = new Worker(new URL('./lay-out-worker.ts', import.meta.url), { type: 'module' });
  const end = (pieces: readonly Piece[] | 'as written') => {
    stop();
    tell(pieces);
  };
  const limit = setTimeout(() => {
    end('as written');
  }, LIMIT_MS);
  function stop() {
    clearTimeout(limit);
    apart.terminate();
  }
  apart.onmessage = ({ data }: MessageEvent<readonly Piece[] | undefined>) => {
    end(data ?? 'as written');
  };
  apart.onerror = () => {
    end('as written');
  };
  apart.postMessage(text);
  return stop;
}

function AsWritten({ children }: { readonly children: string }) {
  return (
    <Text family="mono" size="s" tone="muted" whiteSpace="pre-wrap" render={<div />}>
      {visible(children)}
    </Text>
  );
}

/** The address is what is pressed, never the words that somebody put before it. */
function Address({ piece }: { readonly piece: Of<'link' | 'picture'> }) {
  const { address, opens, title } = piece;
  const shown = visible(opens ?? address);
  return (
    <>
      {opens === undefined ? (
        shown
      ) : (
        <Text
          render={
            <a href={opens} target="_blank" rel="noreferrer">
              {shown}
            </a>
          }
        />
      )}
      {title !== undefined && ` «${visible(title)}»`}
    </>
  );
}

function Link({ piece }: { readonly piece: Of<'link'> }) {
  if (piece.of.length === 0) return <Address piece={piece} />;
  return (
    <>
      <Inline pieces={piece.of} /> (<Address piece={piece} />)
    </>
  );
}

function Picture({ piece }: { readonly piece: Of<'picture'> }) {
  const { written } = useWords();
  return (
    <>
      {written.picture}: {visible(piece.text)} (<Address piece={piece} />)
    </>
  );
}

function Mark() {
  const { written } = useWords();
  return (
    <Text size="s" tone="muted" render={<p />}>
      {written.mark}
    </Text>
  );
}

function ListItem({ item, under }: { readonly item: Item; readonly under: number }) {
  const { written } = useWords();
  const inside = <Pieces pieces={item.of} under={under} />;
  if (item.done === undefined) return <li>{inside}</li>;
  return (
    <Stack direction="row" columnGap="s" vAlign="start" render={<li />}>
      <Field.Root disabled>
        <Checkbox checked={item.done} aria-label={item.done ? written.done : written.toDo} />
      </Field.Root>
      <div>{inside}</div>
    </Stack>
  );
}

function List({ piece, under }: { readonly piece: Of<'list'>; readonly under: number }) {
  const items = piece.items.map((item, at) => <ListItem key={at} item={item} under={under} />);
  return piece.first === undefined ? <ul>{items}</ul> : <ol start={piece.first}>{items}</ol>;
}

function Table({ piece }: { readonly piece: Of<'table'> }) {
  const cells = (row: Of<'table'>['head'], Cell: 'th' | 'td') => (
    <tr>
      {row.map((pieces, at) => (
        <Cell key={at}>
          <Inline pieces={pieces} />
        </Cell>
      ))}
    </tr>
  );
  return (
    <ScrollArea>
      <table data-table-separators="">
        <thead>{cells(piece.head, 'th')}</thead>
        <tbody>
          {piece.rows.map((row, at) => (
            <Fragment key={at}>{cells(row, 'td')}</Fragment>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  );
}

const SIZES = ['4', '5', '6'] as const;

function drawn(piece: Piece, under: number, inline: boolean): ReactNode {
  const inside = (pieces: readonly Piece[]) => <Inline pieces={pieces} />;
  switch (piece.is) {
    case 'words':
      return visible(piece.text);
    case 'code':
      return <code>{visible(piece.text)}</code>;
    case 'written':
      if (!inline) return <AsWritten>{piece.text}</AsWritten>;
      return (
        <Text family="mono" tone="muted">
          {visible(piece.text)}
        </Text>
      );
    case 'break':
      return <br />;
    case 'strong':
      return <strong>{inside(piece.of)}</strong>;
    case 'em':
      return <em>{inside(piece.of)}</em>;
    case 'struck':
      return <s>{inside(piece.of)}</s>;
    case 'link':
      return <Link piece={piece} />;
    case 'picture':
      return <Picture piece={piece} />;
    case 'mark':
      return <Mark />;
    case 'line':
      return inside(piece.of);
    case 'paragraph':
      return <Text render={<p />}>{inside(piece.of)}</Text>;
    case 'title': {
      const Heading = `h${String(Math.min(under + piece.depth, 6))}` as 'h2';
      return (
        <Title size={SIZES[under + piece.depth - 2] ?? '6'} lineHeight="s" render={<Heading />}>
          {inside(piece.of)}
        </Title>
      );
    }
    case 'quote':
      return (
        <Surface border="left" hPadding={['m', 0]} render={<blockquote />}>
          <Pieces pieces={piece.of} under={under} />
        </Surface>
      );
    case 'rule':
      return <Separator />;
    case 'block':
      return (
        <Surface border="all" color={2} radius="m" hPadding="m" vPadding="m">
          <Stack rowGap="s">
            {piece.about !== '' && (
              <Text size="s" tone="muted" render={<p />}>
                {visible(piece.about)}
              </Text>
            )}
            <Text family="mono" size="s" whiteSpace="pre-wrap" render={<pre />}>
              {visible(piece.text)}
            </Text>
          </Stack>
        </Surface>
      );
    case 'list':
      return <List piece={piece} under={under} />;
    case 'table':
      return <Table piece={piece} />;
  }
}

function Inline({ pieces }: { readonly pieces: readonly Piece[] }) {
  return pieces.map((piece, at) => <Fragment key={at}>{drawn(piece, 0, true)}</Fragment>);
}

/** `under` is the level of the title that they are under. */
export function Pieces({
  pieces,
  under,
}: {
  readonly pieces: readonly Piece[];
  readonly under: number;
}) {
  return (
    <Prose gap="s">
      {pieces.map((piece, at) => (
        <Fragment key={at}>{drawn(piece, under, false)}</Fragment>
      ))}
    </Prose>
  );
}

/** A text in Markdown, drawn as it is meant. What is kept and given to Claude is the text itself. */
export const Written = memo(function Written({
  text,
  under,
}: {
  readonly text: string;
  readonly under: number;
}) {
  const [told, setTold] = useState<{
    readonly text: string;
    readonly pieces: readonly Piece[] | 'as written';
  }>();
  useEffect(
    () =>
      layOutApart(text, (pieces) => {
        setTold({ text, pieces });
      }),
    [text],
  );
  const pieces = told?.text === text ? told.pieces : undefined;
  if (pieces && pieces !== 'as written') {
    return (
      <Stack maxWidth="80ch">
        <Pieces pieces={pieces} under={under} />
      </Stack>
    );
  }
  return (
    // For the moment before the pieces it keeps their place, so that its signs do not flash.
    <Text
      whiteSpace="pre-wrap"
      maxWidth="80ch"
      render={<div style={pieces ? undefined : { visibility: 'hidden' }} />}
    >
      {visible(text)}
    </Text>
  );
});
