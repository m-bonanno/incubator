import {
  isForYou,
  isToConfirm,
  type IssueRef,
  type MergeState,
  type OpenIssue,
  type OpenPull,
} from '@monster-oven/core';
import { Button, Chip, ClampText, Stack, Surface, Text } from '@viraui/react';
import type { ReactNode } from 'react';
import { lookOfPull, type Pull } from './glance.ts';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { keyOf } from './next-order.ts';
import { pullWords } from './open-words.ts';
import { Chips, HowChip, YoursChip } from './signs.tsx';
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

/** What the card says beside its state, when it waits for the person or was not merged. */
function yoursOf(words: Words, { in: { name }, merge, ...pull }: Pull, why: string | undefined) {
  const { card: say } = words.merge;
  const { waits, mine, url, base } = pull;
  const short = name.slice(name.lastIndexOf('/') + 1);
  if (merge?.is === 'not merged') {
    const { title } = stopOf(words, merge.trouble, { url, repository: short, base, pull });
    return { label: words.glance.notMerged, why: say.notMerged(title) };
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

interface Said {
  readonly label: string;
  readonly why?: string | undefined;
  /** Of an approval that is missing. */
  readonly chip?: string;
}

/** The words of an open pull request, on its card and where it waits for the person. */
export function pullSaid(words: Words, pull: Pull, solving: Solving): Said {
  const { merge, conflict, waits, in: its } = pull;
  const { ofPull } = words.run;
  if (merge && merge.is !== 'not merged') return mergeWords(words, merge);
  // The list is from before.
  if (solving === 'just updated') return { label: words.pull.unknownYet, why: ofPull.justUpdated };
  const said = pullWords(words, pull);
  if (conflict === 'yes' && solving === 'at work') return { ...said, why: ofPull.atWork };
  const isForThem = isForYou(waits) || merge !== undefined;
  if (isForThem && isToConfirm(its)) {
    const short = its.name.slice(its.name.lastIndexOf('/') + 1);
    return { ...said, why: words.merge.card.rulesChanged(short) };
  }
  return isForThem ? { ...said, ...yoursOf(words, pull, said.why) } : said;
}

export function PullCard({
  of,
  repository,
  whole,
  focused,
  solving,
  onRead,
}: CardProps<Pull> & {
  readonly solving: Solving;
  readonly focused: boolean;
  readonly onRead: () => void;
}) {
  const words = useWords();
  const { seeAtWork } = words.merge.merged;
  const { how, turn } = lookOfPull(of, solving);
  const { label, why, chip } = pullSaid(words, of, solving);
  const closed = of.closes?.map((one) => nameOf(undefined, one)).join(', ');
  const closes = closed === undefined ? [] : [words.pull.closes(closed)];
  const isAsked = of.merge !== undefined && of.merge.is !== 'not merged';
  return (
    <Card
      of={of}
      whole={whole}
      line={[pullLine(words, repository, of), ...closes].join(', ')}
      below={why}
      above={
        <Chips>
          {turn && <YoursChip>{words.glance.yours}</YoursChip>}
          <HowChip how={how}>{label}</HowChip>
          {of.draft && <Chip variant="outline">{words.pull.draft}</Chip>}
          {chip !== undefined && <Chip variant="outline">{chip}</Chip>}
        </Chips>
      }
      act={
        isAsked && (
          <Stack direction="row">
            <Button
              size="s"
              variant="secondary"
              aria-label={`${seeAtWork}: ${pullName(of.number)}`}
              autoFocus={focused}
              onClick={onRead}
            >
              {seeAtWork}
            </Button>
          </Stack>
        )
      }
    />
  );
}
