import type { RepositoryState } from '@monster-oven/core';
import { Chip, IconButton, Menu, Stack, Text, Title } from '@viraui/react';
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { useWords } from './languages/speak.tsx';
import { readAt } from './open-words.ts';
import { countsOf } from './shown-repositories.ts';
import { TakeOff, type Remove } from './take-off.tsx';

interface Acts {
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onRemove: Remove;
  /** The person comes back from its profile: the focus goes to its menu. */
  readonly focused: boolean;
}

function Actions({
  repository,
  focused,
  onProfile,
  onRemove,
}: Acts & { readonly repository: RepositoryState }) {
  const { page } = useWords();
  const [takingOff, setTakingOff] = useState(false);
  const { id, name } = repository;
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
              setTakingOff(true);
            }}
          >
            {page.takeOff}
          </Menu.Item>
        </Menu.Popup>
      </Menu>
      <TakeOff id={id} name={name} open={takingOff} onOpen={setTakingOff} onRemove={onRemove} />
    </>
  );
}

export function Heading({
  repositories,
  all,
  names,
  ...acts
}: Acts & {
  readonly repositories: readonly RepositoryState[];
  readonly all: boolean;
  readonly names: ReadonlyMap<number, string>;
}) {
  const words = useWords();
  const { page } = words;
  const [one] = repositories;
  const { issues, pulls, look = 0, readAt: at, notRead } = countsOf(repositories);
  return (
    <Stack direction="row" columnGap="m" hAlign="space-between" vAlign="start" render={<header />}>
      <Stack rowGap="m" minWidth="0">
        <Title size="3" wrap="balance" render={<h1 />}>
          {all || !one ? page.allTitle : names.get(one.id)}
        </Title>
        <Stack direction="row" columnGap="m" rowGap="s" vAlign="safe center" wrap>
          {issues !== undefined && pulls !== undefined && (
            <Text size="s" lineHeight="m">
              {page.open(issues, pulls)}
            </Text>
          )}
          {look > 0 && <Chip variant="red">{page.look(look)}</Chip>}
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
      {!all && one && <Actions key={one.id} repository={one} {...acts} />}
    </Stack>
  );
}
