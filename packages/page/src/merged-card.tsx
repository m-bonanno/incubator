import { isBeta } from '@monster-oven/core';
import { Button, ButtonLink, Stack } from '@viraui/react';
import { Card, pullLine, pullName, type CardProps } from './cards.tsx';
import { lookOfMerged, type Merged } from './glance.ts';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { expectedOf, isLate, replacedBy, shortOf } from './releases.ts';
import { Chips, HowChip, YoursChip } from './signs.tsx';

interface Said {
  readonly label: string;
  readonly why: string;
  readonly see?: string;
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
      };
    }
    case 'at work': {
      const expected = expectedOf(repository, pull);
      const then = expected === 'by hand' || expected === 'never' ? [] : [say.comesOut[expected]];
      return {
        ...{ label: say.atWork, see: say.seeAtWork },
        why: [say.startedAt(release.since), ...then].join('. '),
      };
    }
    case 'failed':
      return {
        label: release.version ? say.half : say.failed,
        why: say.failedText(release.at),
        see: say.seeFailed,
      };
    case 'cancelled': {
      const newer = replacedBy(repository, pull);
      if (!newer) return { label: say.cancelled, why: say.cancelledText };
      const isFailed = newer.release.is === 'failed';
      return {
        label: say.replaced,
        why: isFailed ? say.replacedFailed(newer.number) : say.replacedText(newer.number),
      };
    }
    case 'not started':
      return isLate(pull, Date.now())
        ? { label: say.late, why: say.lateText(at) }
        : { label: say.waiting, why: say.waitingText(at) };
    case 'nothing':
      return { label: say.merged, why: say.nothing };
    case 'never':
      return { label: say.merged, why: say.never };
    case 'by hand':
      return { label: say.toRelease, why: say.toReleaseText };
    case 'not known':
      return { label: say.notKnown, why: say.notKnownText };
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
  const { how, turn } = lookOfMerged(of);
  const { label, why, see } = mergedWords(words, of);
  const name = pullName(of.number);
  const isByHand = of.release.is === 'by hand';
  return (
    <Card
      of={of}
      whole={whole}
      line={pullLine(words, repository, of)}
      below={why}
      above={
        <Chips>
          {turn && <YoursChip>{words.glance.yours}</YoursChip>}
          <HowChip how={how}>{label}</HowChip>
        </Chips>
      }
      act={
        !turn &&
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
