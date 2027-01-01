import { isBeta, type MergedPull, type RepositoryState } from '@monster-oven/core';
import { Button, Stack, Surface, Text, Title } from '@viraui/react';
import { PackageCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { makesBetas, shortOf } from './releases.ts';

interface News {
  readonly title: string;
  readonly line: string;
  readonly see: string;
  readonly icon?: ReactNode;
}

function newsWords(
  { merge }: Words,
  repository: RepositoryState,
  name: string,
  { number, title: own, release }: MergedPull,
): News {
  const { news: say, merged: card } = merge;
  const title = visible(own);
  const { all } = repository.versions ?? {};
  const stays = all ? [say.stays(shortOf(all.name))] : [];
  if (release.is === 'out') {
    const version = shortOf(release.version.name);
    const [head, lines] = isBeta(release.version.name)
      ? [say.betaOut(version, name), [say.toTry(number, title), ...stays]]
      : [say.versionOut(version, name), [say.forAll(number, title)]];
    return { title: head, line: lines.join(' '), see: say.seeOut, icon: <PackageCheck /> };
  }
  if (release.is === 'failed') {
    const failed = { see: card.seeFailed, icon: <TriangleAlert /> };
    if (release.version) {
      const line = say.isInHalf(number, title, shortOf(release.version.name));
      return { title: say.half(name), line, ...failed };
    }
    return {
      title: makesBetas(repository) ? say.betaNotOut(name) : say.versionNotOut(name),
      line: [say.notIn(number, title), ...stays].join(' '),
      ...failed,
    };
  }
  return { title: say.atWork(name), line: say.brings(number, title), see: card.seeAtWork };
}

/** On the stations, above them: the release goes on while the person is elsewhere. */
export function ReleaseNotice({
  repository,
  name,
  pull,
  onOpen,
}: {
  readonly repository: RepositoryState;
  readonly name: string;
  readonly pull: MergedPull;
  readonly onOpen: () => void;
}) {
  const words = useWords();
  const { title, line, see, icon } = newsWords(words, repository, name, pull);
  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l" render={<section />}>
      <Stack
        direction="row"
        columnGap="m"
        rowGap="s"
        hAlign="space-between"
        vAlign="safe center"
        wrap
      >
        <Stack rowGap="s" minWidth="0">
          <Stack direction="row" columnGap="s" vAlign="safe center" render={<div role="status" />}>
            {icon !== undefined && <span aria-hidden="true">{icon}</span>}
            <Title size="5" render={<h2 />}>
              {title}
            </Title>
          </Stack>
          <Text size="s" tone="muted" lineHeight="m" render={<p />}>
            {line}
          </Text>
        </Stack>
        <Button size="s" variant="secondary" aria-label={`${see}: ${title}`} onClick={onOpen}>
          {see}
        </Button>
      </Stack>
    </Surface>
  );
}
