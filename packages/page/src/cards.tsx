import type { IssueRef, OpenIssue, OpenPull, PullState } from '@monster-oven/core';
import { ButtonLink, Chip, ClampText, Stack, Surface, Text, type ChipProps } from '@viraui/react';
import { GitMerge, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWords } from './languages/speak.tsx';
import { keyOf } from './next-order.ts';
import { pullWords } from './open-words.ts';

/** The window opens it in the person's own browser. */
export function Card({
  of: { title, url },
  line,
  whole,
  above,
  below,
  act,
  menu,
  place,
}: {
  readonly of: OpenIssue;
  readonly line: string;
  readonly whole: boolean;
  readonly above?: ReactNode;
  readonly below?: string | undefined;
  /** What the person is to do with it. */
  readonly act?: ReactNode;
  /** What can be done with it, beside its title. */
  readonly menu?: ReactNode;
  /** By which the page finds it again. */
  readonly place?: string;
}) {
  const name = (
    <Text
      size="s"
      weight="semibold"
      lineHeight="m"
      trim={false}
      render={<a href={url} target="_blank" rel="noreferrer" data-no-link-style />}
    />
  );
  return (
    <Stack
      rowGap="s"
      render={
        <Surface
          color={2}
          radius="m"
          hPadding="s"
          vPadding="s"
          render={<li data-issue={place} />}
        />
      }
    >
      {above}
      <Stack direction="row" columnGap="s" hAlign="space-between" vAlign="start">
        <Stack minWidth="0">
          {whole ? (
            <Text
              size="s"
              weight="semibold"
              lineHeight="m"
              trim="both"
              trimType="cap text"
              render={<a href={url} target="_blank" rel="noreferrer" data-no-link-style />}
            >
              {title}
            </Text>
          ) : (
            <ClampText rows={3} title={title} render={name}>
              {title}
            </ClampText>
          )}
        </Stack>
        {menu}
      </Stack>
      <Text size="xs" tone="muted" lineHeight="m">
        {line}
      </Text>
      {below !== undefined && (
        <Text size="xs" lineHeight="m" vPadding={['xs', 0]}>
          {below}
        </Text>
      )}
      {act}
    </Stack>
  );
}

export interface CardProps<T> {
  readonly of: T;
  /** Not there when only one is shown. */
  readonly repository: string | undefined;
  /** The whole title, however long. */
  readonly whole: boolean;
}

export const nameOf = (repository: string | undefined, number: number): string =>
  repository === undefined ? `#${String(number)}` : `${repository} #${String(number)}`;

export function IssueCard({
  place,
  ...card
}: CardProps<OpenIssue & IssueRef> & {
  /** Among those that wait. */
  readonly place?: string;
  readonly above?: ReactNode;
  readonly below?: string | undefined;
  readonly act?: ReactNode;
  readonly menu: ReactNode;
}) {
  const { of, repository } = card;
  const name = nameOf(repository, of.number);
  return (
    <Card {...card} place={keyOf(of)} line={place === undefined ? name : `${place}, ${name}`} />
  );
}

const VARIANTS = {
  green: 'green',
  red: 'red',
  waiting: 'yellow',
  'no required check': 'secondary',
  unknown: 'secondary',
} as const satisfies Readonly<Record<PullState['is'], ChipProps['variant']>>;

export function PullCard({
  of,
  repository,
  whole,
  forYou,
}: CardProps<OpenPull> & { readonly forYou: boolean }) {
  const { number, author, draft, conflict, state } = of;
  const words = useWords();
  const { label, why } = pullWords(words, of);
  const nameOfPull = `PR ${String(number)}`;
  const red = conflict === 'yes' || state?.is === 'red';
  const line = [
    ...(repository === undefined ? [] : [repository]),
    nameOfPull,
    author === undefined ? words.pull.noAuthor : words.pull.by(author),
  ].join(', ');
  return (
    <Card
      of={of}
      whole={whole}
      line={line}
      below={why}
      act={
        forYou && (
          <Stack direction="row">
            <ButtonLink
              size="s"
              variant="secondary"
              href={of.url}
              target="_blank"
              rel="noreferrer"
              aria-label={`${words.pull.onGitHub}: ${nameOfPull}`}
            >
              {words.pull.onGitHub}
            </ButtonLink>
          </Stack>
        )
      }
      above={
        <Stack direction="row" columnGap="xs" rowGap="xs" wrap>
          <Chip
            variant={red ? 'red' : state ? VARIANTS[state.is] : 'secondary'}
            {...(red && { addon: conflict === 'yes' ? <GitMerge /> : <TriangleAlert /> })}
          >
            {label}
          </Chip>
          {draft && <Chip variant="outline">{words.pull.draft}</Chip>}
        </Stack>
      }
    />
  );
}
