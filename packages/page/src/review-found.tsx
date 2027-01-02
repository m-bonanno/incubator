import type { PullText, Review, Solved } from '@monster-oven/core';
import { Chip, Stack, Surface, Text, Title } from '@viraui/react';
import type { ReactNode } from 'react';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';

export function Part({
  title,
  by,
  children,
}: {
  readonly title: string;
  /** Whose words they are. */
  readonly by?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <Stack rowGap="m" render={<section aria-label={title} />}>
      <Title size="5" render={<h2 />}>
        {title}
      </Title>
      {by !== undefined && (
        <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
          {by}
        </Text>
      )}
      {children}
    </Stack>
  );
}

/** Never HTML: Claude has written it. */
export const Said = ({ children }: { readonly children: string }) => (
  <Text whiteSpace="pre-wrap" maxWidth="72ch" render={<p />}>
    {visible(children)}
  </Text>
);

/** What another session of Claude found in the change, and what it did about it. */
export function Found({ review: { findings, notTried } }: { readonly review: Review }) {
  const { run: say } = useWords();
  return (
    <Part title={say.found} by={findings.length > 0 ? say.foundBy : undefined}>
      {findings.length === 0 && <Text render={<p />}>{say.foundNothing}</Text>}
      {findings.length > 0 && (
        <Stack rowGap="s" hPadding={[0, 0]} render={<ul />}>
          {findings.map(({ where, what, why, serious, is }, at) => (
            <Stack
              key={String(at)}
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
                  {visible(where)}
                </Text>
                <Stack direction="row" columnGap="s" vAlign="safe center">
                  {serious && <Chip variant="red">{say.serious}</Chip>}
                  <Chip variant={is === 'fixed' ? 'green' : 'secondary'}>{say.findingIs[is]}</Chip>
                </Stack>
              </Stack>
              <Said>{what}</Said>
              <Text size="s" tone="muted" whiteSpace="pre-wrap" maxWidth="72ch" render={<p />}>
                {visible(why)}
              </Text>
            </Stack>
          ))}
        </Stack>
      )}
      {notTried !== '' && (
        <Stack rowGap="s">
          <Text weight="semibold" render={<h3 />}>
            {say.notTried}
          </Text>
          <Said>{notTried}</Said>
        </Stack>
      )}
    </Part>
  );
}

/** What Claude kept of the two sides of a conflict. The program has only seen the checks pass. */
export function SolvedWords({ solved }: { readonly solved: readonly Solved[] }) {
  const { run: say } = useWords();
  return (
    <Part title={say.solved} by={say.solvedBy}>
      {solved.map(({ files, words, apart = [] }, at) => (
        <Stack key={String(at)} rowGap="s">
          <Text size="s" weight="semibold" render={<h3 />}>
            {files.length > 0 ? say.solvedIn(visible(files.join(', '))) : say.solvedChecks}
          </Text>
          <Said>{words}</Said>
          {apart.length > 0 && (
            <Text size="s" maxWidth="72ch" render={<p />}>
              {say.solvedApart}{' '}
              {apart
                .map(
                  ({ path, stays }) => `${visible(path)} (${stays ? say.staysThere : say.goneNow})`,
                )
                .join(', ')}
            </Text>
          )}
        </Stack>
      ))}
    </Part>
  );
}

/** All that would go to GitHub, letter by letter: its marks too. */
export function PullWords({ pull: { title, body } }: { readonly pull: PullText }) {
  const { run: say } = useWords();
  return (
    <Part title={say.pullText} by={say.pullTextOf}>
      <Surface border="all" color={2} radius="m" hPadding="m" vPadding="m">
        <Stack rowGap="m">
          <Text weight="semibold" render={<p />}>
            {visible(title)}
          </Text>
          <Said>{body.trimEnd()}</Said>
        </Stack>
      </Surface>
    </Part>
  );
}
