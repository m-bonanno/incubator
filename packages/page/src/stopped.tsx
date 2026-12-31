import { Button, Stack, Text, Title } from '@viraui/react';

export type Why = 'failed' | 'lost';

const WORDS: Readonly<Record<Why, { readonly title: string; readonly text: string }>> = {
  failed: {
    title: 'Il motore non è partito',
    text: "Senza il motore Monster Oven non può mostrare nulla. Prova ad avviarlo di nuovo. Se non basta, chiudi la finestra e riapri l'app: il motivo è scritto nel terminale.",
  },
  lost: {
    title: 'Il motore si è fermato',
    text: 'Quello che vedevi non è più aggiornato. Avvialo di nuovo per continuare.',
  },
};

export function reasonIn(search: string): Why {
  return new URLSearchParams(search).get('why') === 'lost' ? 'lost' : 'failed';
}

export function Stopped({ why, onStart }: { readonly why: Why; readonly onStart: () => void }) {
  const { title, text } = WORDS[why];
  return (
    <Stack render={<main />} rowGap="l" hPadding="l" vPadding="l" hAlign="start">
      <Title size="3" render={<h1 />}>
        {title}
      </Title>
      <Text maxWidth="60ch" render={<p />}>
        {text}
      </Text>
      <Button onClick={onStart}>Avvia di nuovo</Button>
    </Stack>
  );
}
