import type { State } from '@monster-oven/core';
import { Grid, Stack, Surface, Text, Title } from '@viraui/react';
import logo from '../../../docs/brand/logo.svg';
import { STATIONS } from './stations.ts';

/** With no state, nothing is said to be empty: what is not known is not claimed. */
export function Factory({ state }: { readonly state: State | undefined }) {
  const empty = state?.repositories.length === 0;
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
      <Text render={<p />}>
        {empty ? 'Nessun repository ancora' : 'Lo stato non si può leggere'}
      </Text>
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
              {empty && <Text tone="muted">Vuota</Text>}
            </Stack>
          </Grid.Item>
        ))}
      </Grid>
    </Stack>
  );
}
