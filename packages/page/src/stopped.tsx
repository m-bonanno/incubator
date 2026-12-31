import { Button, Stack, Text, Title } from '@viraui/react';
import { useWords } from './languages/speak.tsx';

export type Why = 'failed' | 'lost';

export function reasonIn(search: string): Why {
  return new URLSearchParams(search).get('why') === 'lost' ? 'lost' : 'failed';
}

export function Stopped({ why, onStart }: { readonly why: Why; readonly onStart: () => void }) {
  const { stopped } = useWords();
  const { title, text } = stopped[why];
  return (
    <Stack render={<main />} rowGap="l" hPadding="l" vPadding="l" hAlign="start">
      <Title size="3" render={<h1 />}>
        {title}
      </Title>
      <Text maxWidth="60ch" render={<p />}>
        {text}
      </Text>
      <Button onClick={onStart}>{stopped.start}</Button>
    </Stack>
  );
}
