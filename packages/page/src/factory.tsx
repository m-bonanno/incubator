import type { RepositoryState, State } from '@monster-oven/core';
import { Button, Grid, Stack, Surface, Text, Title } from '@viraui/react';
import { useRef } from 'react';
import logo from '../../../docs/brand/logo.svg';
import { RepositoryList, type Remove } from './repository-list.tsx';
import { STATIONS } from './stations.ts';

/** What no part of the program reads yet: with a repository they are not known to be empty. */
const NOT_READ: ReadonlySet<string> = new Set(['Issue', 'Controlli']);

function Repositories({
  state,
  back,
  onAdd,
  onProfile,
  onRemove,
}: FactoryProps & { readonly state: State }) {
  const add = useRef<HTMLButtonElement>(null);
  const { repositories } = state;
  return (
    <Stack rowGap="m">
      {repositories.length === 0 ? (
        <Text render={<p />}>Nessun repository ancora</Text>
      ) : (
        <RepositoryList
          repositories={repositories}
          back={typeof back === 'number' ? back : undefined}
          onProfile={onProfile}
          onRemove={async (id) => {
            const problem = await onRemove(id);
            // Its own button is gone with it.
            if (!problem) add.current?.focus();
            return problem;
          }}
        />
      )}
      <Stack direction="row">
        <Button ref={add} autoFocus={back === 'add'} onClick={onAdd}>
          Aggiungi un repository
        </Button>
      </Stack>
    </Stack>
  );
}

export interface FactoryProps {
  readonly state: State | undefined;
  /** The control that opened the page before this one, which gets the focus back. */
  readonly back?: number | 'add' | undefined;
  readonly onAdd: () => void;
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onRemove: Remove;
}

/** What is not known is not claimed: then nothing is said to be empty, or not to be there. */
export function Factory(props: FactoryProps) {
  const { state } = props;
  const known = state !== undefined && state.unreadable === undefined;
  const some = state !== undefined && state.repositories.length > 0;
  return (
    <Stack render={<main />} rowGap="l" hPadding="l" vPadding="l">
      <Stack render={<header />} direction="row" columnGap="m" vAlign="safe center">
        <Stack minWidth="48px" maxWidth="48px">
          <img src={logo} alt="" />
        </Stack>
        <Title size="3" render={<h1 />}>
          Monster Oven
        </Title>
      </Stack>
      {!state && <Text render={<p />}>Lo stato non si può leggere</Text>}
      {state?.unreadable !== undefined && (
        <Stack rowGap="s">
          <Text render={<p />}>
            I profili salvati non si possono leggere. Finché è così non puoi aggiungere repository.
          </Text>
          <Text size="s" tone="muted" render={<p />}>
            Il file è {state.unreadable}
          </Text>
        </Stack>
      )}
      {known && <Repositories {...props} state={state} />}
      <Grid
        render={<ol aria-label="Stazioni" />}
        colMinWidth="180px"
        columnGap="m"
        rowGap="m"
        hPadding={[0, 0]}
      >
        {STATIONS.map((name) => (
          <Grid.Item key={name} render={<li />}>
            <Stack
              rowGap="m"
              render={<Surface border="all" radius="m" hPadding="m" vPadding="m" />}
            >
              <Title size="6" render={<h2 />}>
                {name}
              </Title>
              {known && (
                <Text tone="muted">
                  {some && NOT_READ.has(name) ? 'Non ancora letti' : 'Vuota'}
                </Text>
              )}
            </Stack>
          </Grid.Item>
        ))}
      </Grid>
    </Stack>
  );
}
