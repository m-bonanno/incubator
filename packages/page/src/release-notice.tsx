import { isBeta, type MergedPull, type RepositoryState } from '@monster-oven/core';
import { Button, ButtonLink, Stack, Surface, Text, Title } from '@viraui/react';
import { PackageCheck } from 'lucide-react';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { shortOf } from './releases.ts';

/** A version that has just come out, above the stations. */
export function ReleaseNotice({
  repository,
  name,
  pull: { number, title: own, release },
  onOpen,
}: {
  readonly repository: RepositoryState;
  readonly name: string;
  readonly pull: MergedPull;
  readonly onOpen: () => void;
}) {
  const { merge } = useWords();
  const { news: say, release: page } = merge;
  if (release.is !== 'out') return null;
  const { version } = release;
  const { all } = repository.versions ?? {};
  const its = visible(own);
  const short = shortOf(version.name);
  const isToTry = isBeta(version.name);
  const title = isToTry ? say.betaOut(short, name) : say.versionOut(short, name);
  const line = isToTry
    ? [say.toTry(its), ...(all ? [say.betaStays(shortOf(all.name))] : [])].join(' ')
    : say.forAll(number, its);
  const open = isToTry ? page.openBeta : page.openVersion;
  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l" render={<section />}>
      <Stack
        direction="row"
        columnGap="m"
        rowGap="m"
        hAlign="space-between"
        vAlign="safe center"
        wrap
      >
        <Stack rowGap="s" minWidth="0">
          <Stack direction="row" columnGap="s" vAlign="safe center" render={<div role="status" />}>
            <span aria-hidden="true">
              <PackageCheck />
            </span>
            <Title size="5" render={<h2 />}>
              {title}
            </Title>
          </Stack>
          <Text size="s" tone="muted" lineHeight="m" maxWidth="72ch" render={<p />}>
            {line}
          </Text>
        </Stack>
        <Stack direction="row" columnGap="s" rowGap="s" wrap>
          <ButtonLink
            size="s"
            variant="secondary"
            href={version.url}
            target="_blank"
            rel="noreferrer"
            aria-label={`${open}: ${title}`}
          >
            {open}
          </ButtonLink>
          <Button size="s" variant="flat" aria-label={`${say.seeOut}: ${title}`} onClick={onOpen}>
            {say.seeOut}
          </Button>
        </Stack>
      </Stack>
    </Surface>
  );
}
