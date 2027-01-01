import type { Newest, OpenIssue } from '@monster-oven/core';
import { Button, Dialog, IconButton, Stack, Text, Title } from '@viraui/react';
import { X } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import type { CardProps } from './cards.tsx';
import { useWords } from './languages/speak.tsx';
import { panels } from './panels.ts';
import { inTurn } from './shown-repositories.ts';

export interface Group<T> {
  readonly id: number;
  /** Not there when only one repository is shown. */
  readonly name: string | undefined;
  readonly open: Newest<T>;
}

interface Placed<T> {
  readonly group: Group<T>;
  readonly one: T;
}

/** The first cards, and all of them in a panel of their own: a hundred do not make a long page. */
export function CardList<T extends OpenIssue>({
  title,
  most,
  groups,
  order = (list) => list,
  card,
}: {
  readonly title: string;
  readonly most: number;
  readonly groups: readonly Group<T>[];
  readonly order?: (list: readonly T[]) => readonly T[];
  readonly card: (props: CardProps<T>) => ReactNode;
}) {
  const { cards, page } = useWords();
  const placed = inTurn(
    groups.map((group) => group.open.list.map((one): Placed<T> => ({ group, one }))),
  );
  const groupOf = new Map(placed.map(({ group, one }) => [one, group]));
  const all = order(placed.map(({ one }) => one));
  // One more is shown in place of a button for it.
  const first = all.length > most + 1 ? all.slice(0, most) : all;
  const cut = groups.filter(({ open }) => open.list.length < open.total);

  return (
    <Stack rowGap="m">
      {first.length > 0 && (
        <Stack rowGap="s" hPadding={[0, 0]} render={<ul aria-label={title} />}>
          {first.map((one) => {
            const repository = groupOf.get(one)?.name;
            return <Fragment key={one.url}>{card({ of: one, repository, whole: false })}</Fragment>;
          })}
        </Stack>
      )}
      {first.length < all.length && (
        <Stack direction="row">
          <Dialog>
            <Dialog.Trigger
              render={
                <Button size="s" variant="secondary">
                  {cards.rest(all.length - first.length)}
                </Button>
              }
            />
            <Dialog.Sheet title={title} maxContentWidth="640px" container={panels}>
              {/* ViraUI's own has a name in English that cannot be changed. */}
              <Dialog.Close
                className="panel-close"
                render={<IconButton variant="flat" icon={<X />} aria-label={page.close} />}
              />
              <Stack rowGap="xl" hPadding="l" vPadding={[0, 'l']}>
                {groups
                  .filter(({ open }) => open.list.length > 0)
                  .map(({ id, name, open }) => (
                    <Stack key={id} rowGap="m">
                      {name !== undefined && (
                        <Title size="6" render={<h3 />}>
                          {name}
                        </Title>
                      )}
                      <Stack
                        rowGap="s"
                        hPadding={[0, 0]}
                        render={<ul aria-label={name ?? title} />}
                      >
                        {order(open.list).map((one) => (
                          <Fragment key={one.url}>
                            {card({ of: one, repository: undefined, whole: true })}
                          </Fragment>
                        ))}
                      </Stack>
                    </Stack>
                  ))}
              </Stack>
            </Dialog.Sheet>
          </Dialog>
        </Stack>
      )}
      {cut.map(({ id, name, open }) => (
        <Text key={id} size="xs" tone="muted" lineHeight="m">
          {cards.newest(open.list.length, open.total, name)}
        </Text>
      ))}
    </Stack>
  );
}
