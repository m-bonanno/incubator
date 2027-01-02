import {
  isToConfirm,
  type IssueRef,
  type MergeState,
  type OpenIssue,
  type OpenPull,
  type PullState,
  type RepositoryState,
} from '@monster-oven/core';
import {
  Button,
  ButtonLink,
  Chip,
  ClampText,
  Stack,
  Surface,
  Text,
  type ChipProps,
} from '@viraui/react';
import { GitMerge, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { keyOf } from './next-order.ts';
import { pullWords } from './open-words.ts';
import { stopOf, type Solving } from './stop-words.ts';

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

export const PULL_CHIPS = {
  green: 'green',
  red: 'red',
  waiting: 'yellow',
  'no required check': 'secondary',
  unknown: 'secondary',
} as const satisfies Readonly<Record<PullState['is'], ChipProps['variant']>>;

export const pullName = (number: number): string => `PR ${String(number)}`;

/** Which one it is, and whose. */
export const pullLine = (
  { merge, pull: say }: Words,
  repository: string | undefined,
  { number, author, mine }: Pick<OpenPull, 'number' | 'author' | 'mine'>,
): string =>
  [
    ...(repository === undefined ? [] : [repository]),
    pullName(number),
    mine ? merge.yours : author === undefined ? say.noAuthor : say.by(author),
  ].join(', ');

/** With its repository, and what the person has asked for it. */
export type Pull = OpenPull & {
  readonly in: RepositoryState;
  readonly merge?: MergeState | undefined;
};

interface PullActs {
  readonly solving: Solving;
  readonly onRead: () => void;
  readonly onRules: () => void;
}

/** What the card says and offers, when the next step is of the person. */
function yoursOf(words: Words, { in: { name }, merge, ...pull }: Pull, why: string | undefined) {
  const { card: say } = words.merge;
  const { waits, mine, url, base } = pull;
  const short = name.slice(name.lastIndexOf('/') + 1);
  if (merge?.is === 'not merged') {
    const { title } = stopOf(words, merge.trouble, { url, repository: short, base, pull });
    return { why: say.notMerged(title) };
  }
  if (waits === 'your ok, with no approval') {
    return mine ? { why: say.withoutApproval } : { why, chip: say.noApproval };
  }
  return { why: waits === 'your approval' && why !== undefined ? `${why}. ${say.thenMerge}` : why };
}

function mergeWords({ merge: { card: say } }: Words, merge: MergeState) {
  if (merge.is !== 'merging') return { label: say.merged };
  if (merge.unanswered) return { label: say.notKnown, why: say.askedAgain };
  return { label: say.merging, why: merge.since === undefined ? say.yes : say.yesAt(merge.since) };
}

export function PullCard({
  of,
  repository,
  whole,
  forYou,
  focused,
  solving,
  onRead,
  onRules,
}: CardProps<Pull> & PullActs & { readonly forYou: boolean; readonly focused: boolean }) {
  const { draft, conflict, state, merge, in: its } = of;
  const words = useWords();
  const { card: say } = words.merge;
  const closed = of.closes?.map((one) => nameOf(undefined, one)).join(', ');
  const closes = closed === undefined ? [] : [words.pull.closes(closed)];
  const line = [pullLine(words, repository, of), ...closes].join(', ');
  const named = (act: string) => `${act}: ${pullName(of.number)}`;
  if (merge && merge.is !== 'not merged') {
    const { label, why } = mergeWords(words, merge);
    return (
      <Card
        {...{ of, whole, line, below: why }}
        above={
          <Stack direction="row">
            <Chip variant="secondary">{label}</Chip>
          </Stack>
        }
        act={
          <Stack direction="row">
            <Button
              size="s"
              variant="secondary"
              aria-label={named(words.merge.merged.seeAtWork)}
              autoFocus={focused}
              onClick={onRead}
            >
              {words.merge.merged.seeAtWork}
            </Button>
          </Stack>
        }
      />
    );
  }
  const { ofPull } = words.run;
  // The list is from before.
  const isUpdated = solving === 'just updated';
  const { label, why } = isUpdated
    ? { label: words.pull.unknownYet, why: ofPull.justUpdated }
    : pullWords(words, of);
  const toConfirm = forYou && isToConfirm(its);
  const short = its.name.slice(its.name.lastIndexOf('/') + 1);
  const yours = toConfirm
    ? { why: say.rulesChanged(short) }
    : forYou || merge
      ? yoursOf(words, of, why)
      : { why };
  const isClashing = conflict === 'yes' && !isUpdated;
  const red = !isUpdated && (isClashing || state?.is === 'red');
  const canSolve = isClashing && solving === 'can';
  const below = isClashing && solving === 'at work' ? ofPull.atWork : yours.why;

  function act() {
    if (of.waits === 'your approval' && !toConfirm) {
      return (
        <ButtonLink
          size="s"
          variant="secondary"
          href={of.url}
          target="_blank"
          rel="noreferrer"
          aria-label={named(say.approve)}
        >
          {say.approve}
        </ButtonLink>
      );
    }
    const does = toConfirm ? say.seeRules : canSolve ? ofPull.toSolve : say.read;
    return (
      <Button
        size="s"
        variant="secondary"
        aria-label={named(does)}
        autoFocus={focused}
        onClick={toConfirm ? onRules : onRead}
      >
        {does}
      </Button>
    );
  }

  return (
    <Card
      of={of}
      whole={whole}
      line={line}
      below={below}
      act={(forYou || canSolve) && <Stack direction="row">{act()}</Stack>}
      above={
        <Stack direction="row" columnGap="xs" rowGap="xs" wrap>
          <Chip
            variant={red ? 'red' : state && !isUpdated ? PULL_CHIPS[state.is] : 'secondary'}
            {...(red && { addon: isClashing ? <GitMerge /> : <TriangleAlert /> })}
          >
            {label}
          </Chip>
          {draft && <Chip variant="outline">{words.pull.draft}</Chip>}
          {'chip' in yours && <Chip variant="outline">{yours.chip}</Chip>}
        </Stack>
      }
    />
  );
}
