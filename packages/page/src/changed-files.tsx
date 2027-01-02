import type { ChangedFile, RunState } from '@monster-oven/core';
import { Button, Chip, Disclosure, Stack, Surface, Text, Title } from '@viraui/react';
import type { Answer } from './ask.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { problem as wordsOf } from './words.ts';

const CHIPS = { new: 'green', changed: 'secondary', deleted: 'red' } as const;
const TONES: Readonly<Partial<Record<string, 'positive' | 'danger' | 'muted'>>> = {
  '+': 'positive',
  '-': 'danger',
  '@': 'muted',
};

export interface Lines {
  /** With their lines. Undefined while they are read. */
  readonly told: Answer<readonly ChangedFile[]> | undefined;
  /** The person wants to read them. */
  readonly onLines: () => void;
}

/** Never HTML: Claude has written them. */
export function LinesOf({ path, told, onLines }: Lines & { readonly path: string }) {
  const words = useWords();
  const { run: say, page } = words;
  if (!told) return <Text render={<p role="status" />}>{say.readingLines}</Text>;
  if ('problem' in told) {
    return (
      <Stack rowGap="m" hAlign="start">
        <Text render={<p role="alert" />}>{wordsOf(words, told.problem)}</Text>
        <Button size="s" onClick={onLines}>
          {page.again}
        </Button>
      </Stack>
    );
  }
  const lines = told.value.find((file) => file.path === path)?.lines;
  if (lines === undefined) return <Text render={<p />}>{say.tooMany}</Text>;
  return (
    <Text family="mono" size="s" whiteSpace="pre-wrap" render={<div />}>
      {lines.split('\n').map((line, at) => (
        <Text
          key={String(at)}
          tone={TONES[line.charAt(0)] ?? 'default'}
          render={<span />}
        >{`${visible(line)}\n`}</Text>
      ))}
    </Text>
  );
}

/** What the program saw that changed, and not what Claude said. */
export function ChangedFiles({
  files,
  isSoFar = false,
  title: named,
  ...lines
}: Lines & {
  readonly files: RunState['files'];
  /** It can still change them. */
  readonly isSoFar?: boolean;
  readonly title?: string;
}) {
  const { run: say } = useWords();
  if (files.length === 0) return null;
  const title = named ?? (isSoFar ? say.filesSoFar : say.files(files.length));
  return (
    <Stack rowGap="m" render={<section aria-label={title} />}>
      <Title size="5" render={<h2 />}>
        {title}
      </Title>
      <Stack rowGap="s" hPadding={[0, 0]} render={<ul />}>
        {files.map(({ path, is, odd, added, removed }) => (
          <Stack
            key={path}
            rowGap="m"
            render={
              <Surface
                border="all"
                color={2}
                radius="m"
                hPadding="m"
                vPadding="m"
                render={<li />}
              />
            }
          >
            <Stack
              direction="row"
              columnGap="m"
              rowGap="s"
              hAlign="space-between"
              vAlign="safe center"
              wrap
            >
              <Text family="mono" size="s">
                {visible(path)}
              </Text>
              <Stack direction="row" columnGap="s" vAlign="safe center">
                {added !== undefined && removed !== undefined && (
                  <Text size="s" tone="muted" whiteSpace="nowrap">
                    +{added} −{removed}
                  </Text>
                )}
                <Chip variant={CHIPS[is]}>{say.fileIs[is]}</Chip>
              </Stack>
            </Stack>
            {odd && (
              <Text size="s" render={<p />}>
                {say.odd}
              </Text>
            )}
            {added === undefined ? (
              <Text size="s" tone="muted" render={<p />}>
                {say.notText}
              </Text>
            ) : (
              <Disclosure
                onOpenChange={(open) => {
                  if (open) lines.onLines();
                }}
              >
                <Disclosure.Trigger radius="m" aria-label={say.linesOf(visible(path))}>
                  {say.lines}
                </Disclosure.Trigger>
                <Disclosure.Panel>
                  <Stack hPadding="m" vPadding="m">
                    <LinesOf path={path} {...lines} />
                  </Stack>
                </Disclosure.Panel>
              </Disclosure>
            )}
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
