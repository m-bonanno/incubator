import type { Newest, OpenIssue, OpenPull, PullState, RepositoryState } from '@monster-oven/core';
import { Chip, Stack, Text } from '@viraui/react';
import { useId, type ReactNode } from 'react';
import { readAt, stateWords } from './open-words.ts';

/** The window opens it in the person's own browser. */
function Line({
  of: { title, url },
  number,
  children,
}: {
  readonly of: OpenIssue;
  readonly number: string;
  readonly children?: ReactNode;
}) {
  return (
    <Stack rowGap="s" render={<li />}>
      <Text render={<a href={url} target="_blank" rel="noreferrer" />}>{title}</Text>
      <Text size="s" tone="muted">
        {number}
      </Text>
      {children}
    </Stack>
  );
}

const TONES = {
  green: 'positive',
  red: 'danger',
  waiting: 'warning',
  'no required check': 'muted',
  unknown: 'muted',
} as const satisfies Readonly<Record<PullState['is'], string>>;

function Pull({ of: pull }: { readonly of: OpenPull }) {
  const { number, author, draft, conflict, base, state } = pull;
  const by = author === undefined ? 'account cancellato' : `di ${author}`;
  return (
    <Line of={pull} number={`PR ${String(number)}, ${by}`}>
      {(draft || conflict !== 'no') && (
        <Stack direction="row" columnGap="xs" rowGap="xs" wrap>
          {draft && <Chip>Bozza</Chip>}
          {conflict === 'yes' && <Chip variant="red">In conflitto</Chip>}
          {conflict === 'not known yet' && (
            <Chip variant="secondary">Conflitto: non si sa ancora</Chip>
          )}
        </Stack>
      )}
      {state ? (
        <Text size="s" tone={TONES[state.is]}>
          {stateWords(state)}
        </Text>
      ) : (
        <Text size="s" tone="muted">
          Va nel ramo {base}: i suoi controlli non si guardano
        </Text>
      )}
    </Line>
  );
}

function Lists<T extends OpenIssue>({
  repositories,
  of,
  words,
  line,
}: {
  readonly repositories: readonly RepositoryState[];
  readonly of: (open: NonNullable<RepositoryState['open']>) => Newest<T>;
  readonly words: { readonly none: string; readonly newest: string };
  readonly line: (one: T) => ReactNode;
}) {
  const id = useId();
  const all = repositories.map(({ open }) => open);
  if (all.every((open) => open !== undefined && of(open).total === 0)) {
    const oldest = Math.min(...all.map((open) => open?.readAt ?? 0));
    return (
      <Stack rowGap="xs">
        <Text tone="muted">Vuota</Text>
        <Text size="s" tone="muted">
          {readAt(oldest)}
        </Text>
      </Stack>
    );
  }
  return (
    <Stack rowGap="xl">
      {repositories.map(({ id: key, name, open }) => {
        const nameId = `${id}-${String(key)}`;
        const { list, total } = open ? of(open) : { list: [], total: 0 };
        return (
          <Stack key={key} rowGap="m">
            <Text id={nameId} weight="semibold">
              {name}
            </Text>
            {!open && <Text tone="muted">Non ancora letto</Text>}
            {open && total === 0 && <Text tone="muted">{words.none}</Text>}
            {list.length > 0 && (
              <Stack rowGap="l" hPadding={[0, 0]} render={<ul aria-labelledby={nameId} />}>
                {list.map(line)}
              </Stack>
            )}
            {list.length < total && (
              <Text size="s" tone="muted">
                {`${words.newest} ${list.length.toLocaleString('it-IT')} di ${total.toLocaleString('it-IT')}`}
              </Text>
            )}
            {open && (
              <Text size="s" tone="muted">
                {readAt(open.readAt)}
              </Text>
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}

interface Repositories {
  readonly repositories: readonly RepositoryState[];
}

export function OpenIssues({ repositories }: Repositories) {
  return (
    <Lists
      repositories={repositories}
      of={({ issues }) => issues}
      words={{ none: 'Nessuna issue aperta', newest: 'Le più nuove:' }}
      line={(issue) => <Line key={issue.number} of={issue} number={`#${String(issue.number)}`} />}
    />
  );
}

export function OpenPulls({ repositories }: Repositories) {
  return (
    <Stack rowGap="m">
      {repositories.some(({ open }) => open?.pulls.list.some(({ state }) => state)) && (
        <Text size="s" tone="muted">
          Secondo le regole che hai confermato: se cambiano su GitHub, qui non si vede ancora.
        </Text>
      )}
      <Lists
        repositories={repositories}
        of={({ pulls }) => pulls}
        words={{ none: 'Nessuna PR aperta', newest: 'Le più nuove:' }}
        line={(pull) => <Pull key={pull.number} of={pull} />}
      />
    </Stack>
  );
}
