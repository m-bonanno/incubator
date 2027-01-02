import type { Finding, PullText, Review, Solved } from '@monster-oven/core';
import { Chip, Disclosure, Stack, Surface, Text, Title } from '@viraui/react';
import type { ReactNode } from 'react';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Written } from './written.tsx';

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

/** Several things of Claude's, each told from the next. */
export const SaidList = ({ list }: { readonly list: readonly string[] }) => (
  <Stack rowGap="s" render={<ul />}>
    {list.map((one, at) => (
      <Text key={String(at)} whiteSpace="pre-wrap" maxWidth="72ch" render={<li />}>
        {visible(one)}
      </Text>
    ))}
  </Stack>
);

/** Claude said something, and the second reading put these right after it. */
export function PutRightAfter({ list }: { readonly list: readonly string[] }) {
  const { run: say } = useWords();
  if (list.length === 0) return null;
  return (
    <>
      <Text size="s" maxWidth="72ch" render={<p />}>
        {say.beforeReading}
      </Text>
      <SaidList list={list} />
    </>
  );
}

function Findings({ findings }: { readonly findings: readonly Finding[] }) {
  const { run: say } = useWords();
  return (
    <Stack rowGap="s" hPadding={[0, 0]} render={<ul />}>
      {findings.map(({ where, what, why, serious, is }, at) => (
        <Surface
          key={String(at)}
          border="all"
          color={2}
          radius="m"
          hPadding="m"
          vPadding="m"
          render={<Stack rowGap="m" render={<li />} />}
        >
          <Stack direction="row" columnGap="s" rowGap="s" vAlign="safe center" wrap>
            {serious && <Chip variant="red">{say.serious}</Chip>}
            <Chip variant={is === 'fixed' ? 'green' : 'outline'}>{say.findingIs[is]}</Chip>
            <Text family="mono" size="s" tone="muted">
              {visible(where)}
            </Text>
          </Stack>
          <Said>{what}</Said>
          <Text size="s" tone="muted" whiteSpace="pre-wrap" maxWidth="72ch" render={<p />}>
            {is === 'left' ? say.because(visible(why)) : visible(why)}
          </Text>
        </Surface>
      ))}
    </Stack>
  );
}

/**
 * What another session of Claude found in the change, and what it did about it. First what it left,
 * which the person has to weigh.
 */
export function Found({ review: { findings, notTried } }: { readonly review: Review }) {
  const { run: say } = useWords();
  const left = findings.filter(({ is }) => is === 'left');
  const fixed = findings.filter(({ is }) => is === 'fixed');
  return (
    <>
      <Part title={say.found} by={findings.length > 0 ? say.foundBy : undefined}>
        {findings.length === 0 && <Text render={<p />}>{say.foundNothing}</Text>}
        {left.length > 0 && <Findings findings={left} />}
        {fixed.length > 0 && (
          <Disclosure>
            <Disclosure.Trigger color={2} radius="m" vPadding="m">
              {say.seeFixed(fixed.length)}
            </Disclosure.Trigger>
            <Disclosure.Panel>
              <Stack vPadding={['s', 0]}>
                <Findings findings={fixed} />
              </Stack>
            </Disclosure.Panel>
          </Disclosure>
        )}
      </Part>
      {notTried !== '' && (
        <Part title={say.notTried}>
          <Said>{notTried}</Said>
        </Part>
      )}
    </>
  );
}

/** What Claude kept of the two sides of a conflict. The program has only seen the checks pass. */
export function SolvedWords({ solved }: { readonly solved: readonly Solved[] }) {
  const { run: say } = useWords();
  return (
    <Part title={say.solved} by={say.solvedBy}>
      {solved.map(({ files, words, apart = [], fixed = [] }, at) => (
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
          <PutRightAfter list={fixed} />
        </Stack>
      ))}
    </Part>
  );
}

/** All that would go to GitHub, and drawn as it is there: what GitHub would hide is shown too. */
export function PullWords({ pull: { title, body } }: { readonly pull: PullText }) {
  const { run: say } = useWords();
  return (
    <Part title={say.pullText} by={say.pullTextOf}>
      <Surface border="all" color={2} radius="m" hPadding="m" vPadding="m">
        <Stack rowGap="m">
          <Text weight="semibold" render={<p />}>
            {visible(title)}
          </Text>
          <Written text={body.trimEnd()} under={2} />
        </Stack>
      </Surface>
    </Part>
  );
}
