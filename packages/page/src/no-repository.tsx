import { Button, Grid, Stack, Surface, Text, Title } from '@viraui/react';
import type { Ref } from 'react';
import logo from '../../../docs/brand/logo.svg';
import { Diamond } from './drawn.tsx';
import { useWords } from './languages/speak.tsx';
import { doesWords } from './open-words.ts';
import { NOT_THERE, STATIONS } from './stations.ts';

export function NoRepository({
  wide,
  add,
  addFocused,
  onAdd,
}: {
  readonly wide: boolean;
  readonly add: Ref<HTMLButtonElement>;
  readonly addFocused: boolean;
  readonly onAdd: () => void;
}) {
  const words = useWords();
  const { page, station } = words;
  return (
    <Stack rowGap="3xl">
      <Stack rowGap="l" hAlign="center" vPadding={['3xl', 0]}>
        <img src={logo} alt="" width={96} height={96} />
        <Stack rowGap="m" hAlign="center">
          <Title size="2" align="center" render={<h1 />}>
            {page.first}
          </Title>
          <Text tone="muted" align="center" lineHeight="m" maxWidth="48ch" render={<p />}>
            {page.firstText}
          </Text>
        </Stack>
        <Button ref={add} size="l" autoFocus={addFocused} onClick={onAdd}>
          {page.add}
        </Button>
      </Stack>
      <Grid
        columns={wide ? 3 : 1}
        columnGap="l"
        rowGap="l"
        hPadding={[0, 0]}
        render={<ol aria-label={page.stations} />}
      >
        {STATIONS.map((name, at) => (
          <Grid.Item
            key={name}
            render={
              <Surface
                border="all"
                borderStyle="dashed"
                radius="l"
                hPadding="m"
                vPadding="m"
                render={<li />}
              />
            }
          >
            <Stack direction="row" columnGap="s" vAlign="safe center">
              {name === 'your ok' && <Diamond />}
              <Stack rowGap="s">
                <Text size="s" weight="semibold" lineHeight="m">
                  {`${String(at + 1)}. ${station[name]}`}
                </Text>
                <Text size="xs" tone="muted" lineHeight="m">
                  {doesWords(words, name, [])}
                </Text>
                {NOT_THERE.has(name) && (
                  <Text size="xs" lineHeight="m">
                    {page.notThere}
                  </Text>
                )}
              </Stack>
            </Stack>
          </Grid.Item>
        ))}
      </Grid>
    </Stack>
  );
}
