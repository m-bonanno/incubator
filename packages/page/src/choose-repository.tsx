import type { Offered } from '@monster-oven/core';
import { Button, Combobox, Stack, Text } from '@viraui/react';
import { useWords } from './languages/speak.tsx';
import { Named } from './named.tsx';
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
  const words = useWords();
  const { choose, page } = words;
  return (
    <Named name={page.repository} description={choose.how}>
      {(nameId, helpId) => (
        <Combobox
          aria-labelledby={nameId}
          items={repositories}
          itemToStringLabel={({ name }: Offered) => name}
          autoHighlight
          value={null}
          onValueChange={(one: Offered | null) => {
            if (one) onChoose(one);
          }}
        >
          <Combobox.Input placeholder={choose.search} aria-describedby={helpId} />
          <Combobox.Popup>
            <Combobox.Empty>{choose.noMatch}</Combobox.Empty>
            <Combobox.List>
              {(one: Offered) => (
                <Combobox.Item key={one.id} value={one} disabled={one.whyNot !== undefined}>
                  {lineOf(words, one)}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox>
      )}
    </Named>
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
  const words = useWords();
  const { choose, page } = words;
  const reading = mine === undefined && problem === undefined;
  return (
    <WholePage title={page.add} sentence={choose.sentence} onBack={onBack}>
      <Stack rowGap="m" hAlign="start">
        <Text render={<p role="status" />}>
          {reading && choose.reading}
          {problem && wordsOf(words, problem)}
          {mine?.whole === false && choose.notWhole}
          {mine?.whole && mine.repositories.length === 0 && choose.none}
        </Text>
        {problem && <Button onClick={onRetry}>{page.again}</Button>}
        {mine && mine.repositories.length > 0 && (
          <Stack fullWidth>
            <Choice repositories={mine.repositories} onChoose={onChoose} />
          </Stack>
        )}
      </Stack>
    </WholePage>
  );
}
