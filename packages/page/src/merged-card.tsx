import { isBeta, type MergedPull, type RepositoryState } from '@monster-oven/core';
import { Button, ButtonLink, Chip, Stack, type ChipProps } from '@viraui/react';
import { TriangleAlert } from 'lucide-react';
import { Card, pullLine, pullName, type CardProps } from './cards.tsx';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { expectedOf, isLate, makesBetas, replacedBy, shortOf } from './releases.ts';

export type Merged = MergedPull & { readonly in: RepositoryState };

interface Said {
  readonly label: string;
  readonly why: string;
  readonly chip: NonNullable<ChipProps['variant']>;
  readonly see?: string;
  readonly isBad?: boolean;
}

export function mergedWords(words: Words, pull: Merged): Said {
  const { merged: say } = words.merge;
  const { release, in: repository, at } = pull;
  switch (release.is) {
    case 'out': {
      const { version, hadFailed } = release;
      const isIn = say.isIn(shortOf(version.name), version.at);
      return {
        label: isBeta(version.name) ? say.beta : say.version,
        why: hadFailed ? `${say.hadFailed}. ${isIn}` : isIn,
        chip: 'green',
      };
    }
    case 'at work': {
      const expected = expectedOf(repository, pull);
      const then = expected === 'by hand' || expected === 'never' ? [] : [say.comesOut[expected]];
      return {
        ...{ label: say.atWork, chip: 'secondary', see: say.seeAtWork },
        why: [say.startedAt(release.since), ...then].join('. '),
      };
    }
    case 'failed':
      return {
        label: release.version
          ? say.half
          : makesBetas(repository)
            ? say.betaFailed
            : say.versionFailed,
        why: say.failedText(release.at),
        ...{ chip: 'red', see: say.seeFailed, isBad: true },
      };
    case 'cancelled': {
      const newer = replacedBy(repository, pull);
      if (!newer) return { label: say.cancelled, why: say.cancelledText, chip: 'secondary' };
      const isFailed = newer.release.is === 'failed';
      return {
        label: say.replaced,
        why: isFailed ? say.replacedFailed(newer.number) : say.replacedText(newer.number),
        chip: 'secondary',
      };
    }
    case 'not started':
      return isLate(pull, Date.now())
        ? { label: say.late, why: say.lateText(at), chip: 'yellow' }
        : { label: say.waiting, why: say.waitingText(at), chip: 'secondary' };
    case 'nothing':
      return { label: say.merged, why: say.nothing, chip: 'secondary' };
    case 'never':
      return { label: say.merged, why: say.never, chip: 'secondary' };
    case 'by hand':
      return { label: say.toRelease, why: say.toReleaseText, chip: 'yellow' };
    case 'not known':
      return { label: say.notKnown, why: say.notKnownText, chip: 'secondary' };
  }
}

export function MergedCard({
  of,
  repository,
  whole,
  focused,
  onOpen,
}: CardProps<Merged> & { readonly focused: boolean; readonly onOpen: () => void }) {
  const words = useWords();
  const { merge: all } = words;
  const { label, why, chip, see, isBad } = mergedWords(words, of);
  const name = pullName(of.number);
  const isByHand = of.release.is === 'by hand';
  return (
    <Card
      of={of}
      whole={whole}
      line={pullLine(words, repository, of)}
      below={why}
      above={
        <Stack direction="row">
          <Chip variant={chip} {...(isBad && { addon: <TriangleAlert /> })}>
            {label}
          </Chip>
        </Stack>
      }
      act={
        (see !== undefined || isByHand) && (
          <Stack direction="row">
            {see !== undefined ? (
              <Button
                size="s"
                variant="secondary"
                aria-label={`${see}: ${name}`}
                autoFocus={focused}
                onClick={onOpen}
              >
                {see}
              </Button>
            ) : (
              <ButtonLink
                size="s"
                variant="secondary"
                href={`https://github.com/${of.in.name}/releases`}
                target="_blank"
                rel="noreferrer"
                aria-label={`${all.merged.releases}: ${of.in.name}`}
              >
                {all.merged.releases}
              </ButtonLink>
            )}
          </Stack>
        )
      }
    />
  );
}
