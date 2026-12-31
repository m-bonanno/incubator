import type { Open, OpenPull, RepositoryState } from '@monster-oven/core';
import { Grid, Stack, Surface, Text, Title } from '@viraui/react';
import { Fragment, type ReactNode } from 'react';
import { CardList, type Group } from './card-list.tsx';
import { IssueCard, PullCard } from './cards.tsx';
import { Back, Diamond, Forward } from './drawn.tsx';
import { useWords } from './languages/speak.tsx';
import { doesWords } from './open-words.ts';
import { byAttention } from './shown-repositories.ts';
import { STATIONS, type StationName } from './stations.ts';

export interface FloorProps {
  readonly repositories: readonly RepositoryState[];
  /** The names to put on the cards: none when only one repository is shown. */
  readonly names: ReadonlyMap<number, string> | undefined;
}

/** Few issues, so that the pull requests under them are seen without scrolling. */
const MOST = { issues: 3, pulls: 5 };

const attention = (list: readonly OpenPull[]) => byAttention(list, (pull) => pull);

function Station({ name, repositories, names }: FloorProps & { readonly name: StationName }) {
  const { page, cards, pull, empty } = useWords();
  function groups<K extends 'issues' | 'pulls'>(of: K): Group<Open[K]['list'][number]>[] {
    return repositories.flatMap(({ id, open }) =>
      open ? [{ id, name: names?.get(id), open: open[of] }] : [],
    );
  }
  const reads = name === 'issues' || name === 'checks';
  const some = groups(name === 'issues' ? 'issues' : 'pulls').some(({ open }) => open.total > 0);
  if (!reads || !some) {
    const known = !reads || repositories.every(({ open }) => open);
    return (
      <Text size="s" tone="muted" lineHeight="m">
        {known ? empty[name] : page.notRead}
      </Text>
    );
  }
  if (name === 'issues') {
    return (
      <CardList
        title={cards.issues}
        most={MOST.issues}
        groups={groups('issues')}
        card={IssueCard}
      />
    );
  }
  return (
    <Stack rowGap="m">
      <CardList
        title={cards.pulls}
        most={MOST.pulls}
        groups={groups('pulls')}
        order={attention}
        card={PullCard}
      />
      {repositories.some(({ open }) => open?.pulls.list.some(({ state }) => state)) && (
        <Text size="xs" tone="muted" lineHeight="m">
          {pull.rules}
        </Text>
      )}
    </Stack>
  );
}

/** Three above and three below, with a track between two boxes for the lines. */
const PLACES: Readonly<Record<StationName, readonly [column: number, row: number]>> = {
  issues: [1, 1],
  preparation: [3, 1],
  work: [5, 1],
  checks: [5, 3],
  'your ok': [3, 3],
  merged: [1, 3],
};

/** What is drawn after each station: the way forward, and the way back to the one above. */
const WAYS: Readonly<
  Partial<
    Record<StationName, { readonly to: 'left' | 'right'; readonly at: readonly [number, number] }>
  >
> = {
  issues: { to: 'right', at: [2, 1] },
  preparation: { to: 'right', at: [4, 1] },
  checks: { to: 'left', at: [4, 3] },
  'your ok': { to: 'left', at: [2, 3] },
};

function Drawn({
  at: [column, row],
  children,
}: {
  readonly at: readonly [number, number];
  readonly children: ReactNode;
}) {
  const across = row !== 2;
  return (
    <Grid.Item column={String(column)} row={String(row)} render={<li aria-hidden="true" />}>
      <Stack
        direction="row"
        fullHeight={!across}
        hAlign={across ? 'center' : 'space-evenly'}
        vAlign={across ? 'start' : 'center'}
        vPadding={across ? ['l', 0] : 's'}
      >
        {children}
      </Stack>
    </Grid.Item>
  );
}

export function Floor({ wide, ...shown }: FloorProps & { readonly wide: boolean }) {
  const words = useWords();
  const boxes = STATIONS.map((name) => {
    const box = (
      <Surface
        color={1}
        border="all"
        radius="l"
        hPadding="m"
        vPadding="m"
        render={<li aria-label={words.station[name]} />}
      />
    );
    const [column, row] = PLACES[name];
    const content = (
      <Stack rowGap="m">
        <Stack direction="row" columnGap="s" vAlign="safe center">
          {name === 'your ok' && <Diamond />}
          <Stack rowGap="s">
            <Title size="5" render={<h2 />}>
              {words.station[name]}
            </Title>
            <Text size="xs" tone="muted" lineHeight="m">
              {doesWords(words, name, shown.repositories)}
            </Text>
          </Stack>
        </Stack>
        <Station name={name} {...shown} />
      </Stack>
    );
    const way = WAYS[name];
    return wide ? (
      <Fragment key={name}>
        <Grid.Item column={String(column)} row={String(row)} render={box}>
          {content}
        </Grid.Item>
        {way && (
          <Drawn at={way.at}>
            <Forward to={way.to} />
          </Drawn>
        )}
        {name === 'work' && (
          <Drawn at={[5, 2]}>
            <Back why={words.wayBack.red} />
            <Forward to="down" length={64} />
          </Drawn>
        )}
      </Fragment>
    ) : (
      <Fragment key={name}>
        <Stack render={box}>{content}</Stack>
        {name !== 'merged' && (
          <Stack direction="row" hAlign="center" render={<li aria-hidden="true" />}>
            <Forward to="down" length={32} />
          </Stack>
        )}
      </Fragment>
    );
  });

  if (!wide) {
    return (
      <Stack rowGap="xs" hPadding={[0, 0]} render={<ol aria-label={words.page.stations} />}>
        {boxes}
      </Stack>
    );
  }
  return (
    <Grid
      templateColumns="minmax(0, 1fr) 3.5rem minmax(0, 1fr) 3.5rem minmax(0, 1fr)"
      templateRows="auto 5rem auto"
      hPadding={[0, 0]}
      render={<ol aria-label={words.page.stations} />}
    >
      {boxes}
      <Drawn at={[3, 2]}>
        <Back why={words.wayBack.sentBack} />
      </Drawn>
      <Drawn at={[1, 2]}>
        <Back why={words.wayBack.broken} />
      </Drawn>
    </Grid>
  );
}
