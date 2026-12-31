import type { OpenIssue, OpenPull, PullState } from '@monster-oven/core';
import { Chip, ClampText, Stack, Surface, Text, type ChipProps } from '@viraui/react';
import { GitMerge, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWords } from './languages/speak.tsx';
import { pullWords } from './open-words.ts';

/** The window opens it in the person's own browser. */
function Card({
  of: { title, url },
  line,
  whole,
  above,
  below,
}: {
  readonly of: OpenIssue;
  readonly line: string;
  readonly whole: boolean;
  readonly above?: ReactNode;
  readonly below?: string | undefined;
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
      render={<Surface color={2} radius="m" hPadding="s" vPadding="s" render={<li />} />}
    >
      {above}
      {whole ? (
        <Text
          size="s"
          weight="semibold"
          lineHeight="m"
          render={<a href={url} target="_blank" rel="noreferrer" data-no-link-style />}
        >
          {title}
        </Text>
      ) : (
        <ClampText rows={3} title={title} render={name}>
          {title}
        </ClampText>
      )}
      <Text size="xs" tone="muted" lineHeight="m">
        {line}
      </Text>
      {below !== undefined && (
        <Text size="xs" lineHeight="m" vPadding={['xs', 0]}>
          {below}
        </Text>
      )}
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

export function IssueCard({ of, repository, whole }: CardProps<OpenIssue>) {
  const number = `#${String(of.number)}`;
  return (
    <Card
      of={of}
      whole={whole}
      line={repository === undefined ? number : `${repository} ${number}`}
    />
  );
}

const VARIANTS = {
  green: 'green',
  red: 'red',
  waiting: 'yellow',
  'no required check': 'secondary',
  unknown: 'secondary',
} as const satisfies Readonly<Record<PullState['is'], ChipProps['variant']>>;

export function PullCard({ of, repository, whole }: CardProps<OpenPull>) {
  const { number, author, draft, conflict, state } = of;
  const words = useWords();
  const { label, why } = pullWords(words, of);
  const red = conflict === 'yes' || state?.is === 'red';
  const line = [
    ...(repository === undefined ? [] : [repository]),
    `PR ${String(number)}`,
    author === undefined ? words.pull.noAuthor : words.pull.by(author),
  ].join(', ');
  return (
    <Card
      of={of}
      whole={whole}
      line={line}
      below={why}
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
