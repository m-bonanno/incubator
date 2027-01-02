import {
  isListed,
  isSameIssue,
  type IssueRef,
  type MergeState,
  type RepositoryState,
} from '@monster-oven/core';
import { Grid, Stack, Surface, Text, Title } from '@viraui/react';
import { Fragment, type ReactNode } from 'react';
import { CardList } from './card-list.tsx';
import { PullCard } from './cards.tsx';
import { Back, Diamond, Forward } from './drawn.tsx';
import { isAtYourOk, mergedIn, pullsIn, type Glance, type Merged, type Pull } from './glance.ts';
import { IssueLists, type Waiting } from './issue-lists.tsx';
import { useWords } from './languages/speak.tsx';
import { MergedCard } from './merged-card.tsx';
import { doesWords } from './open-words.ts';
import { RunList, type Running } from './run-card.tsx';
import { JustOpened } from './run-out.tsx';
import { byAttention } from './shown-repositories.ts';
import { Chips, CountChips, HowChip, tintOf } from './signs.tsx';
import type { Solving } from './stop-words.ts';
import { NOT_THERE, placeOf, STATIONS, type StationName } from './stations.ts';

export interface FloorProps {
  readonly repositories: readonly RepositoryState[];
  /** The names to put on the cards: none when only one repository is shown. */
  readonly names: ReadonlyMap<number, string> | undefined;
  readonly waiting: Waiting;
  /** The issues of these repositories that Claude does. */
  readonly running: Running;
  readonly merging: Merging;
  readonly stations: Glance['stations'];
}

/** The pull requests, from the yes of the person on. */
export interface Merging {
  readonly merges: readonly MergeState[];
  /** The one that the person comes back from. */
  readonly focused: IssueRef | undefined;
  readonly solvingOf: (pull: IssueRef) => Solving;
  readonly onOpen: (pull: IssueRef) => void;
}

const attention = (list: readonly Pull[]) => byAttention(list, (pull) => pull);
const newest = (list: readonly Merged[]) => list.toSorted((a, b) => b.at - a.at);

const refOf = (pull: Pull | Merged): IssueRef => ({ repository: pull.in.id, number: pull.number });

function MergedList({
  repositories,
  names,
  merging,
}: Omit<FloorProps, 'waiting' | 'running' | 'stations'>) {
  const { page, empty, merge } = useWords();
  const groups = repositories.map((one) => {
    const list = mergedIn(one);
    return { id: one.id, name: names?.get(one.id), open: { list, total: list.length } };
  });
  if (!groups.some(({ open }) => open.total > 0)) {
    return (
      <Text size="s" tone="muted" lineHeight="m">
        {repositories.every(({ merged }) => merged) ? empty.merged : page.notRead}
      </Text>
    );
  }
  return (
    <CardList
      title={merge.merged.title}
      groups={groups}
      order={newest}
      card={(card) => (
        <MergedCard
          {...card}
          focused={merging.focused !== undefined && isSameIssue(refOf(card.of), merging.focused)}
          onOpen={() => {
            merging.onOpen(refOf(card.of));
          }}
        />
      )}
    />
  );
}

function Station({
  name,
  repositories,
  names,
  waiting,
  running,
  merging,
}: Omit<FloorProps, 'stations'> & { readonly name: StationName }) {
  const { page, cards, pull, empty, station } = useWords();
  if (name === 'issues') {
    return <IssueLists repositories={repositories} names={names} waiting={waiting} />;
  }
  if (name === 'work') return <RunList {...running} />;
  if (name === 'merged') return <MergedList {...{ repositories, names, merging }} />;
  const forYou = name === 'your ok';
  // Once GitHub gives it, it has its own card.
  const justOpened = running.runs.filter(
    ({ now, repository, ofPull }) =>
      name === 'checks' &&
      !ofPull &&
      now.is === 'opened' &&
      !repositories.some((one) => one.id === repository && isListed(one, now.number)),
  );
  const opened = justOpened.length > 0 && (
    <JustOpened runs={justOpened} repositoryOf={({ repository }) => names?.get(repository)} />
  );
  const groups = (NOT_THERE.has(name) ? [] : repositories).flatMap((one) => {
    const { id, open } = one;
    if (!open) return [];
    const { list, total } = open.pulls;
    const here = pullsIn(merging.merges, one).filter((pull) => isAtYourOk(pull) === forYou);
    // Those that were not read are told once, among the checks.
    const rest = forYou ? 0 : total - list.length;
    return [{ id, name: names?.get(id), open: { list: here, total: here.length + rest } }];
  });
  if (!groups.some(({ open }) => open.total > 0)) {
    if (opened) return opened;
    const known = NOT_THERE.has(name) || repositories.every(({ open }) => open);
    const isElsewhere = !forYou && repositories.some(({ open }) => open && open.pulls.total > 0);
    const nothing =
      name === 'checks' && isElsewhere ? cards.allForYou(station['your ok']) : empty[name];
    return (
      <Text size="s" tone="muted" lineHeight="m">
        {known ? nothing : page.notRead}
      </Text>
    );
  }
  return (
    <Stack rowGap="m">
      {opened}
      <CardList
        title={forYou ? cards.forYou : cards.pulls}
        groups={groups}
        order={attention}
        card={(card) => (
          <PullCard
            {...card}
            solving={merging.solvingOf(refOf(card.of))}
            focused={merging.focused !== undefined && isSameIssue(refOf(card.of), merging.focused)}
            onRead={() => {
              merging.onOpen(refOf(card.of));
            }}
          />
        )}
      />
      {groups.some(({ open }) => open.list.some(({ state }) => state?.is === 'red')) && (
        <Text size="xs" lineHeight="m">
          {pull.whenRed}
        </Text>
      )}
      {groups.some(({ open }) => open.list.some(({ conflict }) => conflict === 'yes')) && (
        <Text size="xs" lineHeight="m">
          {pull.whenConflict}
        </Text>
      )}
      {groups.some(({ open }) =>
        open.list.some(
          ({ state, conflict }) =>
            conflict !== 'yes' && state?.is === 'waiting' && state.notStarted.length > 0,
        ),
      ) && (
        <Text size="xs" lineHeight="m">
          {pull.whenNotStarted}
        </Text>
      )}
      {groups.some(({ open }) => open.list.some(({ state }) => state)) && (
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

/** What is there, before its cards. Of the issues only how many there are to start. */
function Counted({
  name,
  stations,
  many = 0,
}: {
  readonly name: StationName;
  readonly stations: FloorProps['stations'];
  readonly many: number | undefined;
}) {
  const { glance: say } = useWords();
  if (name === 'preparation') return null;
  if (name !== 'issues') return <CountChips counts={stations[name]} />;
  return (
    many > 0 && (
      <Chips>
        <HowChip how="still">{say.still(many)}</HowChip>
      </Chips>
    )
  );
}

export function Floor({
  wide,
  stations,
  ...shown
}: FloorProps & {
  readonly wide: boolean;
}) {
  const words = useWords();
  const boxes = STATIONS.map((name) => {
    const isCounted = name !== 'issues' && name !== 'preparation';
    const box = (
      <Surface
        color={isCounted ? tintOf(stations[name]) : 1}
        border="all"
        radius="l"
        hPadding="m"
        vPadding="m"
        render={<Stack render={<li id={placeOf(name)} aria-label={words.station[name]} />} />}
      />
    );
    const [column, row] = PLACES[name];
    const content = (
      <Stack rowGap="m">
        <Stack direction="row" columnGap="s" vAlign="safe center">
          {name === 'your ok' && <Diamond isEmpty={stations[name].yours === 0} />}
          <Stack rowGap="s">
            <Title size="5" render={<h2 />}>
              {words.station[name]}
            </Title>
            <Text size="xs" tone="muted" lineHeight="m">
              {doesWords(words, name, shown.repositories)}
            </Text>
          </Stack>
        </Stack>
        <Counted name={name} stations={stations} many={shown.waiting.toStart.many} />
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
