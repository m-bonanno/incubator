import type { MergedPull, MergeState, OpenPull, RepositoryState } from '@monster-oven/core';
import { isBeta } from '@monster-oven/core';
import {
  Button,
  ButtonLink,
  Chip,
  Stack,
  Surface,
  Text,
  Title,
  type ChipProps,
} from '@viraui/react';
import type { ReactNode } from 'react';
import { pullLine } from './cards.tsx';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import {
  expectedOf,
  forAllOf,
  isLate,
  lastMinutes,
  makesBetas,
  replacedBy,
  shortOf,
} from './releases.ts';
import { WholePage } from './whole-page.tsx';

interface Step {
  readonly name: string;
  readonly about?: string;
  readonly time?: string | undefined;
  readonly is: string;
  readonly chip: NonNullable<ChipProps['variant']>;
}

interface Told {
  readonly title: string;
  readonly lines: readonly string[];
  /** After the merge. */
  readonly steps: readonly Step[];
  /** What is at the side. Not there when there is nothing to do, and nothing to wait for. */
  readonly beside?: 'wait' | 'repair' | 'out' | 'releases' | undefined;
}

/** What became of one that is merged, as GitHub tells it. */
function toldOf(words: Words, repository: RepositoryState, pull: MergedPull): Told {
  const { release: say, merged: card } = words.merge;
  const { release } = pull;
  const { versions = {}, merged = [] } = repository;
  const all = versions.all && shortOf(versions.all.name);
  const beta = versions.beta && shortOf(versions.beta.name);
  const betas = makesBetas(repository);
  const outName = betas ? say.beta : say.version;
  const expected = expectedOf(repository, pull);
  const notYet = { is: say.notYet, chip: 'outline' } as const;
  const last: readonly Step[] = expected === 'nothing' ? [] : [{ name: outName, ...notYet }];
  const usual =
    expected === 'by hand' || expected === 'never' ? [] : [`${card.comesOut[expected]}.`];

  switch (release.is) {
    case 'at work':
      return {
        title: say.isAtWork,
        lines: [[...usual, say.untilOut].join(' ')],
        steps: [
          {
            ...{ name: say.release, time: say.since(release.since) },
            ...{ is: say.atWork, chip: 'secondary' },
          },
          ...last,
        ],
        beside: 'wait',
      };
    case 'not started': {
      const late = isLate(pull, Date.now());
      return {
        title: late ? say.isLate : say.isWaiting,
        lines: [late ? say.lateText : say.waitingText],
        steps: [
          { name: say.release, ...(late ? { is: say.notStarted, chip: 'outline' } : notYet) },
          ...last,
        ],
        beside: late ? undefined : 'wait',
      };
    }
    case 'cancelled': {
      const newer = replacedBy(repository, pull);
      const by =
        newer?.release.is === 'at work' ? { newer, since: newer.release.since } : undefined;
      return {
        title: by ? say.isReplaced : say.isCancelled,
        lines: [by ? say.replacedText(by.newer.number) : say.cancelledText],
        steps: [
          { name: say.release, is: by ? say.replaced : say.cancelled, chip: 'outline' },
          ...(by
            ? [
                {
                  ...{ name: say.releaseOf(by.newer.number), time: say.since(by.since) },
                  ...{ is: say.atWork, chip: 'secondary' as const },
                },
              ]
            : []),
          ...last,
        ],
        beside: by && 'wait',
      };
    }
    case 'failed': {
      const { version } = release;
      const run: Step = {
        ...{ name: say.release, time: say.at(release.at) },
        ...{ is: say.failed, chip: 'red' },
      };
      if (version) {
        const about = shortOf(version.name);
        const name = isBeta(version.name) ? say.beta : say.version;
        return {
          ...{ title: say.half, lines: [say.halfText(about)], beside: 'repair' },
          steps: [run, { name, about, is: say.isHalf, chip: 'outline' }],
        };
      }
      const stays = say.stays(all, beta);
      return {
        title: betas ? say.betaNotOut : say.versionNotOut,
        lines: [[...(stays === '' ? [] : [stays]), say.notLost].join(' ')],
        steps: [run, { name: outName, is: say.notOut, chip: 'outline' }],
        beside: 'repair',
      };
    }
    case 'out': {
      const { version, hadFailed } = release;
      const name = shortOf(version.name);
      const isOne = isBeta(version.name);
      const time = version.at === undefined ? undefined : say.at(version.at);
      const done = { is: say.done, chip: 'green' } as const;
      const other =
        hadFailed &&
        merged.find(
          (one) =>
            one.release.is === 'out' &&
            one.release.version.name === version.name &&
            !one.release.hadFailed,
        );
      const text = isOne ? say.betaText(name, forAllOf(repository)) : say.versionText(name);
      return {
        title: isOne ? say.betaIsOut : say.versionIsOut,
        lines: [hadFailed ? say.hadFailed(name) : text],
        steps: [
          hadFailed
            ? { name: say.release, is: say.failed, chip: 'red' }
            : { name: say.release, ...done },
          ...(other ? [{ name: say.releaseOf(other.number), ...done }] : []),
          { name: isOne ? say.beta : say.version, about: name, time, ...done },
        ],
        beside: 'out',
      };
    }
    case 'nothing':
    case 'never':
      return {
        title: say.over,
        lines: [release.is === 'never' ? say.neverText : say.nothingText],
        steps: [],
      };
    case 'by hand':
      return {
        ...{ title: say.toRelease, lines: [say.toReleaseText], beside: 'releases' },
        steps: [{ name: say.version, ...notYet }],
      };
    case 'not known':
      return {
        title: say.isNotKnown,
        lines: [`${card.notKnownText}.`],
        steps: [{ name: say.release, is: say.notKnown, chip: 'outline' }],
      };
  }
}

/** While GitHub merges it, and until its list says so. */
function mergingOf(
  words: Words,
  { repository, name, merge }: Pick<ReleasePageProps, 'repository' | 'name' | 'merge'>,
): Told {
  const { release: say, card } = words.merge;
  const isAsked = merge?.is === 'merging' && merge.unanswered !== undefined;
  const since = merge?.is === 'merging' ? merge.since : undefined;
  const { how } = repository.profile.choices.release;
  const notYet = { is: say.notYet, chip: 'outline' } as const;
  return {
    title: merge?.is === 'merged' ? card.merged : isAsked ? card.notKnown : say.merging,
    lines: [
      since === undefined ? card.yes : card.yesAt(since),
      ...(isAsked ? [card.askedAgain, say.freeIt(name)] : []),
    ],
    steps:
      how === 'by itself'
        ? [
            { name: say.release, ...notYet },
            { name: makesBetas(repository) ? say.beta : say.version, ...notYet },
          ]
        : [],
    beside: how === 'by itself' ? 'wait' : undefined,
  };
}

function OneStep({ step: { name, about, time, is, chip } }: { readonly step: Step }) {
  return (
    <Surface
      border="all"
      color={2}
      radius="m"
      hPadding="m"
      vPadding="m"
      // The number of its place would be outside the box, and the order is seen.
      render={<Stack render={<li />} />}
    >
      <Stack
        direction="row"
        columnGap="m"
        rowGap="s"
        hAlign="space-between"
        vAlign="safe center"
        wrap
      >
        <Stack rowGap="s">
          <Text weight="semibold">{name}</Text>
          {about !== undefined && (
            <Text size="s" tone="muted">
              {about}
            </Text>
          )}
        </Stack>
        <Stack direction="row" columnGap="s" vAlign="safe center">
          {time !== undefined && (
            <Text size="s" tone="muted">
              {time}
            </Text>
          )}
          <Chip variant={chip}>{is}</Chip>
        </Stack>
      </Stack>
    </Surface>
  );
}

const Line = ({ children }: { readonly children: string }) => (
  <Text size="s" lineHeight="m" render={<p />}>
    {children}
  </Text>
);

function Link({ href, children }: { readonly href: string; readonly children: string }) {
  return (
    <Stack direction="row">
      <ButtonLink href={href} target="_blank" rel="noreferrer">
        {children}
      </ButtonLink>
    </Stack>
  );
}

function Beside({
  what,
  repository,
  name,
  merged,
  onIdea,
}: Pick<ReleasePageProps, 'repository' | 'name' | 'merged' | 'onIdea'> & {
  readonly what: NonNullable<Told['beside']>;
}) {
  const { release: say, merged: card } = useWords().merge;
  const release = merged?.release;
  const minutes = lastMinutes(repository);
  const [title, content]: [string, ReactNode] = (() => {
    if (what === 'repair' && merged && release?.is === 'failed') {
      return [
        say.youCan,
        <>
          <Line>{release.version ? say.afterHalf : say.runAgain}</Line>
          <Link href={release.url}>{say.openRun}</Link>
          {!release.version && <Line>{say.thenIdea}</Line>}
          <Stack direction="row">
            <Button
              variant="secondary"
              onClick={() => {
                onIdea(say.ideaText(merged.number, release.url));
              }}
            >
              {say.idea}
            </Button>
          </Stack>
        </>,
      ];
    }
    if (what === 'out' && release?.is === 'out') {
      const { version } = release;
      return [
        say.whatIsOut,
        <>
          <Line>{say.onGitHub(name)}</Line>
          <Link href={version.url}>{isBeta(version.name) ? say.openBeta : say.openVersion}</Link>
        </>,
      ];
    }
    if (what === 'releases') {
      const href = `https://github.com/${repository.name}/releases`;
      return [say.youCan, <Link href={href}>{card.releases}</Link>];
    }
    return [
      say.noNeed,
      <>
        <Line>{say.noNeedText}</Line>
        {minutes !== undefined && <Line>{say.lastTook(minutes)}</Line>}
        <Text size="s" tone="muted" lineHeight="m" render={<p />}>
          {say.updates}
        </Text>
      </>,
    ];
  })();
  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l" render={<section />}>
      <Stack rowGap="m">
        <Title size="4" render={<h2 />}>
          {title}
        </Title>
        {content}
      </Stack>
    </Surface>
  );
}

export interface ReleasePageProps {
  readonly repository: RepositoryState;
  /** Of its repository. */
  readonly name: string;
  readonly pull: Pick<OpenPull, 'number' | 'title' | 'url' | 'author' | 'mine'>;
  /** Not there until GitHub's list has it. */
  readonly merged: MergedPull | undefined;
  readonly merge?: MergeState | undefined;
  readonly onIdea: (text: string) => void;
  readonly onBack: () => void;
}

/** From the merge to the version that holds it: only what GitHub says of each step. */
export function ReleasePage(props: ReleasePageProps) {
  const { repository, name, pull, merged, merge, onBack } = props;
  const words = useWords();
  const { merge: all } = words;
  const say = all.release;
  const isMerged = merged !== undefined || merge?.is === 'merged';
  const told = merged ? toldOf(words, repository, merged) : mergingOf(words, props);
  const first: Step = {
    ...{ name: say.merged, about: say.into(repository.profile.choices.base) },
    time: merged && say.at(merged.at),
    ...(isMerged ? { is: say.done, chip: 'green' } : { is: say.atWork, chip: 'secondary' }),
  };
  return (
    <WholePage
      title={visible(pull.title)}
      sentence={pullLine(words, name, pull)}
      actions={
        <ButtonLink variant="secondary" href={pull.url} target="_blank" rel="noreferrer">
          {all.seeGitHub}
        </ButtonLink>
      }
      beside={told.beside && <Beside {...props} what={told.beside} />}
      onBack={onBack}
    >
      <Stack rowGap="m">
        <div role="status">
          <Title size="4" render={<h2 />}>
            {told.title}
          </Title>
        </div>
        {told.lines.map((line) => (
          <Text key={line} size="s" lineHeight="m" maxWidth="72ch" render={<p />}>
            {line}
          </Text>
        ))}
        <Stack rowGap="s" hPadding={[0, 0]} render={<ol aria-label={say.steps} />}>
          {[first, ...told.steps].map((step) => (
            <OneStep key={step.name} step={step} />
          ))}
        </Stack>
      </Stack>
    </WholePage>
  );
}
