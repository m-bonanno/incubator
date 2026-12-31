import type { Offered } from '@monster-oven/core';
import { Button, Combobox, Stack, Text } from '@viraui/react';
import { WholePage } from './whole-page.tsx';
import { lineOf, problem as wordsOf, type Problem } from './words.ts';

export interface Mine {
  readonly repositories: readonly Offered[];
  /** False when an organisation asks for its single sign-on, and some may be missing. */
  readonly whole: boolean;
}

function Choice({
  repositories,
  onChoose,
}: {
  readonly repositories: readonly Offered[];
  readonly onChoose: (one: Offered) => void;
}) {
  return (
    <Combobox
      label="Repository"
      description="Scrivi una parte del nome, poi scegli."
      items={repositories}
      itemToStringLabel={({ name }: Offered) => name}
      autoHighlight
      value={null}
      onValueChange={(one: Offered | null) => {
        if (one) onChoose(one);
      }}
    >
      <Combobox.Input placeholder="Cerca per nome" />
      <Combobox.Popup>
        <Combobox.Empty>Nessun repository con questo nome.</Combobox.Empty>
        <Combobox.List>
          {(one: Offered) => (
            <Combobox.Item key={one.id} value={one} disabled={one.whyNot !== undefined}>
              {lineOf(one)}
            </Combobox.Item>
          )}
        </Combobox.List>
      </Combobox.Popup>
    </Combobox>
  );
}

export function ChooseRepository({
  mine,
  problem,
  onChoose,
  onRetry,
  onBack,
}: {
  /** Undefined until they are read. */
  readonly mine: Mine | undefined;
  readonly problem: Problem | undefined;
  readonly onChoose: (one: Offered) => void;
  readonly onRetry: () => void;
  readonly onBack: () => void;
}) {
  const reading = mine === undefined && problem === undefined;
  return (
    <WholePage
      title="Aggiungi un repository"
      sentence="Scegli tra quelli del tuo account GitHub."
      onBack={onBack}
    >
      <Stack rowGap="m" hAlign="start">
        <Text render={<p role="status" />}>
          {reading && 'Leggo i tuoi repository…'}
          {problem && wordsOf(problem)}
          {mine?.whole === false &&
            "Questo elenco non è completo: un'organizzazione chiede di accedere con il suo single sign-on, e finché non lo fai GitHub non mostra i suoi repository."}
          {mine?.whole &&
            mine.repositories.length === 0 &&
            'Questo account non ha nessun repository.'}
        </Text>
        {problem && <Button onClick={onRetry}>Riprova</Button>}
        {mine && mine.repositories.length > 0 && (
          <Stack fullWidth>
            <Choice repositories={mine.repositories} onChoose={onChoose} />
          </Stack>
        )}
      </Stack>
    </WholePage>
  );
}
