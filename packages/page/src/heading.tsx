import type { IdeaState, IssueRef, RepositoryState } from '@monster-oven/core';
import { Button, ButtonLink, Chip, IconButton, Menu, Stack, Text, Title } from '@viraui/react';
import { ArrowDown, Ellipsis, Lightbulb } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useWords } from './languages/speak.tsx';
import { readAt } from './open-words.ts';
import { countsOf } from './shown-repositories.ts';
import { YOUR_OK } from './stations.ts';
import { Sure } from './sure.tsx';
import type { Problem } from './words.ts';

/** Undefined when it was done. */
export type Remove = (id: number) => Promise<Problem | undefined>;

interface Acts {
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onChecks: (id: number) => void;
  readonly onRemove: Remove;
  /** All those that wait: with a repository go its own. */
  readonly next: readonly IssueRef[];
  /** Those in progress: with a repository its own stop. */
  readonly ideas: readonly IdeaState[];
  /** The person comes back from its profile: the focus goes to its menu. */
  readonly focused: boolean;
}

function Actions({
  repository,
  next,
  ideas,
  focused,
  onProfile,
  onChecks,
  onRemove,
}: Acts & { readonly repository: RepositoryState }) {
  const { page, idea, next: say, trial } = useWords();
  const [takingOff, setTakingOff] = useState(false);
  const { id, name } = repository;
  const waiting = next.filter((one) => one.repository === id).length;
  const hasIdeas = ideas.some(({ repository: its, now }) => its === id && now.is !== 'created');
  return (
    <>
      <Menu>
        <Menu.Trigger
          render={
            <IconButton
              variant="secondary"
              icon={<Ellipsis />}
              aria-label={page.actionsFor(name)}
              autoFocus={focused}
            />
          }
        />
        <Menu.Popup align="end" side="bottom">
          <Menu.Item
            onClick={() => {
              onProfile(repository);
            }}
          >
            {page.profile}
          </Menu.Item>
          <Menu.Item
            onClick={() => {
              onChecks(id);
            }}
          >
            {trial.open}
          </Menu.Item>
          <Menu.Item
            onClick={() => {
              setTakingOff(true);
            }}
          >
            {page.takeOff}
          </Menu.Item>
        </Menu.Popup>
      </Menu>
      <Sure
        title={page.takeOffTitle(name)}
        text={[
          page.takeOffText,
          ...(waiting > 0 ? [say.forgets(waiting)] : []),
          ...(hasIdeas ? [idea.takeOffText] : []),
        ].join(' ')}
        act={page.takeOff}
        open={takingOff}
        onOpen={setTakingOff}
        onAct={() => onRemove(id)}
      />
    </>
  );
}

export function Heading({
  repositories,
  all,
  names,
  ideaFocused,
  titleFocused,
  onIdea,
  ...acts
}: Acts & {
  readonly ideaFocused: boolean;
  readonly titleFocused: boolean;
  readonly onIdea: () => void;
  readonly repositories: readonly RepositoryState[];
  readonly all: boolean;
  readonly names: ReadonlyMap<number, string>;
}) {
  const words = useWords();
  const { page } = words;
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    if (titleFocused) title.current?.focus();
  }, [titleFocused]);
  const [one] = repositories;
  const { issues, pulls, look = 0, yours = 0, readAt: at, notRead } = countsOf(repositories);
  return (
    <Stack
      direction="row"
      columnGap="m"
      rowGap="m"
      hAlign="space-between"
      vAlign="start"
      wrap
      render={<header />}
    >
      <Stack rowGap="m" minWidth="0">
        <Title
          size="3"
          wrap="balance"
          trim="both"
          trimType="cap text"
          ref={title}
          render={<h1 tabIndex={-1} />}
        >
          {all || !one ? page.allTitle : names.get(one.id)}
        </Title>
        <Stack direction="row" columnGap="m" rowGap="s" vAlign="safe center" wrap>
          {issues !== undefined && pulls !== undefined && (
            <Text size="s" lineHeight="m">
              {page.open(issues, pulls)}
            </Text>
          )}
          {look > 0 && <Chip variant="red">{page.look(look)}</Chip>}
          {yours > 0 && (
            <ButtonLink size="s" variant="secondary" addon={<ArrowDown />} href={`#${YOUR_OK}`}>
              {words.merge.news.yourOk(yours)}
            </ButtonLink>
          )}
          {at !== undefined && (
            <Text size="s" tone="muted" lineHeight="m">
              {readAt(words, at)}
            </Text>
          )}
          {notRead.length > 0 && (
            <Text size="s" tone="muted" lineHeight="m">
              {all
                ? page.notReadOf(notRead.map((id) => names.get(id) ?? '').join(', '))
                : page.notRead}
            </Text>
          )}
        </Stack>
      </Stack>
      <Stack direction="row" columnGap="s" vAlign="safe center">
        <Button addon={<Lightbulb />} autoFocus={ideaFocused} onClick={onIdea}>
          {words.idea.new}
        </Button>
        {!all && one && <Actions key={one.id} repository={one} {...acts} />}
      </Stack>
    </Stack>
  );
}
