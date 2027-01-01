import { Button, Grid, Stack, Surface, Text, Title } from '@viraui/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useWords } from './languages/speak.tsx';

/** A page in place of the stations. The narrow part goes under the card where there is no room. */
export function WholePage({
  title,
  sentence,
  beside,
  actions,
  onBack,
  children,
}: {
  readonly title: string;
  readonly sentence: string;
  readonly beside?: ReactNode;
  /** Beside the way back. */
  readonly actions?: ReactNode;
  readonly onBack: () => void;
  readonly children: ReactNode;
}) {
  const { page } = useWords();
  const heading = useRef<HTMLElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <Stack render={<main />} rowGap="l" hPadding="l" vPadding="l">
      <Stack direction="row" columnGap="m" rowGap="s" hAlign="space-between" wrap>
        <Button variant="secondary" onClick={onBack}>
          {page.back}
        </Button>
        {actions}
      </Stack>
      <Stack rowGap="s">
        <Title size="3" trim="both" trimType="cap text" ref={heading} render={<h1 tabIndex={-1} />}>
          {title}
        </Title>
        <Text tone="muted" render={<p />}>
          {sentence}
        </Text>
      </Stack>
      <Grid colMinWidth="280px" columnGap="l" rowGap="l">
        <Grid.Item column={beside === undefined ? '1 / -1' : '1 / -2'}>
          <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l">
            {children}
          </Surface>
        </Grid.Item>
        {beside !== undefined && <Grid.Item column="-2 / -1">{beside}</Grid.Item>}
      </Grid>
    </Stack>
  );
}
