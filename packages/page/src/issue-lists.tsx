import {
  isSameIssue,
  type IssueRef,
  type NextIssue,
  type OpenIssue,
  type RepositoryState,
  type State,
} from '@monster-oven/core';
import { Button, Chip, IconButton, Menu, Stack, Text, Title } from '@viraui/react';
import { Ellipsis } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { CardList } from './card-list.tsx';
import { IssueCard } from './cards.tsx';
import { useWords } from './languages/speak.tsx';
import { keyOf, placeIn, step } from './next-order.ts';
import { closedByWords, pullsThatClose } from './open-words.ts';
import { overPanels } from './panels.ts';
import { withPull } from './shown-repositories.ts';
import { problem as wordsOf, type Problem } from './words.ts';

export type Issue = OpenIssue & IssueRef;

/** What the person does with an issue. Undefined when it was done. */
export interface IssueActs {
  readonly onRead: (issue: Issue) => void;
  /** Opens the page from which it starts. */
  readonly onStart: (issue: NextIssue) => void;
  readonly onMove: (issue: IssueRef, after: IssueRef | null) => Promise<Problem | undefined>;
  readonly onTriage: (issue: IssueRef) => Promise<Problem | undefined>;
}

export interface Waiting extends IssueActs {
  readonly order: Pick<State, 'next' | 'changedIssues' | 'unreadableNext' | 'runs'>;
  /** The issue that the person comes back from: the focus goes to its menu. */
  readonly focused?: IssueRef | undefined;
}

const MOST = 2;

function Acts({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <Menu>
      <Menu.Trigger
        render={<IconButton size="s" variant="flat" icon={<Ellipsis />} aria-label={name} />}
      />
      <Menu.Popup align="end" side="bottom" container={overPanels}>
        {children}
      </Menu.Popup>
    </Menu>
  );
}

function Part({
  title,
  heading,
  children,
}: {
  readonly title: string;
  readonly heading?: Ref<HTMLElement>;
  readonly children: ReactNode;
}) {
  return (
    <Stack rowGap="s">
      <Title
        size="6"
        trim="both"
        trimType="cap text"
        {...(heading && { ref: heading })}
        render={<h3 tabIndex={-1} />}
      >
        {title}
      </Title>
      {children}
    </Stack>
  );
}

const Said = ({ children }: { readonly children: string }) => (
  <Text size="s" tone="muted" lineHeight="m" render={<p />}>
    {children}
  </Text>
);

/** Those that wait, in the person's order, and under them those that are still to be chosen. */
export function IssueLists({
  repositories,
  names,
  waiting: { order, focused, onRead, onStart, onMove, onTriage },
}: {
  readonly repositories: readonly RepositoryState[];
  /** When the repositories are more than one. */
  readonly names: ReadonlyMap<number, string> | undefined;
  readonly waiting: Waiting;
}) {
  const words = useWords();
  const { next: say, page, empty } = words;
  const { unreadableNext } = order;
  // Those that Claude does are in Work, and keep their place until they are stopped or thrown away.
  const inWork = order.runs.filter(({ now }) => now.is !== 'stopped');
  const isWaiting = (one: IssueRef) => !inWork.some((run) => isSameIssue(one, run));
  const next = order.next.filter(isWaiting);
  const changedIssues = order.changedIssues.filter(isWaiting);
  const heading = useRef<HTMLElement>(null);
  /** What was done last, or why it was not. */
  const [said, setSaid] = useState<{ readonly of: IssueRef; readonly words: string }>();
  const back = said?.of ?? focused;
  const backKey = back && keyOf(back);

  useEffect(() => {
    // The card was moved or is gone, and the focus with it. Never taken from where the person is.
    if (backKey === undefined || document.activeElement !== document.body) return;
    // In the panel too, when the same card is in both: that one is on top.
    const menus = document.querySelectorAll<HTMLElement>(
      `[data-issue="${backKey}"] button[aria-haspopup]`,
    );
    ([...menus].at(-1) ?? heading.current)?.focus();
  }, [backKey, said]);

  async function act(of: Issue, doing: Promise<Problem | undefined>, done: string) {
    const problem = await doing;
    setSaid({ of, words: problem ? wordsOf(words, problem) : done });
  }

  const ids = new Set(repositories.map(({ id }) => id));
  const here = next.filter(({ repository }) => ids.has(repository));
  const triage = repositories.flatMap((its) => {
    const { id, open } = its;
    const pulled = withPull(its);
    const changed = changedIssues.filter(
      ({ repository, number }) => repository === id && !pulled.has(number),
    );
    if (!open && changed.length === 0) return [];
    const own = here.filter(({ repository }) => repository === id);
    const read = (open?.issues.list ?? []).map((issue): Issue => ({ ...issue, repository: id }));
    const others = read
      .filter((issue) => isWaiting(issue) && !pulled.has(issue.number))
      .filter((issue) => ![...own, ...changed].some((one) => isSameIssue(one, issue)));
    // GitHub gives the newest alone, and a changed one can be older.
    const list = [...changed, ...others];
    // The number of a pull request is not one of the issues.
    const worked = inWork.filter(({ repository, ofPull }) => repository === id && !ofPull);
    const taken = new Set([...pulled, ...[...own, ...worked].map(({ number }) => number)]);
    const total = Math.max((open?.issues.total ?? 0) - taken.size, list.length);
    return [{ id, name: names?.get(id), open: { total, list } }];
  });
  /** The person wants it all the same. */
  const closedBy = (issue: IssueRef) => closedByWords(words, pullsThatClose(repositories, issue));
  const isChanged = (issue: Issue) => changedIssues.some((one) => isSameIssue(one, issue));
  const changedFirst = (list: readonly Issue[]) =>
    list.toSorted((one, other) => Number(isChanged(other)) - Number(isChanged(one)));
  const isRead = repositories.every(({ open }) => open);
  const isLeft = triage.some(({ open }) => open.total > 0);
  // Those that are elsewhere are open all the same.
  const isElsewhere = isRead && repositories.some(({ open }) => (open?.issues.total ?? 0) > 0);

  if (here.length === 0 && !isLeft && !isElsewhere && unreadableNext === undefined) {
    return <Said>{isRead ? empty.issues : page.notRead}</Said>;
  }
  return (
    <Stack rowGap="l">
      <Part title={say.title} heading={heading}>
        {unreadableNext === undefined ? (
          <Said>{here.length === 0 ? say.none : say.nothingStarts}</Said>
        ) : (
          <>
            <Said>{say.unreadable}</Said>
            <Said>{page.fileIs(unreadableNext)}</Said>
          </>
        )}
        {here.length > 0 && here.length < next.length && <Said>{say.shared(page.all)}</Said>}
        {said && (
          <Text size="s" lineHeight="m" render={<p role="status" />}>
            {said.words}
          </Text>
        )}
        {here.length > 0 && (
          <CardList
            title={say.title}
            most={MOST}
            groups={[{ id: 0, name: undefined, open: { total: here.length, list: here } }]}
            card={({ of, whole }) => {
              const place = placeIn(next, of);
              const steps = { up: step(next, here, of, 'up'), down: step(next, here, of, 'down') };
              const move = (way: 'up' | 'down') => () => {
                const after = steps[way];
                if (after === undefined) return;
                const to = (after ? placeIn(next, after) : 0) + (way === 'up' ? 1 : 0);
                void act(of, onMove(of, after), say.moved(of.title, to));
              };
              return (
                <IssueCard
                  of={of}
                  whole={whole}
                  repository={names?.get(of.repository)}
                  place={say.place(place)}
                  below={closedBy(of)}
                  above={
                    <Stack direction="row">
                      <Chip variant="secondary">{say.size[of.size]}</Chip>
                    </Stack>
                  }
                  act={
                    of.size === 'short' && (
                      <Stack direction="row">
                        <Button
                          size="s"
                          variant="secondary"
                          aria-label={words.run.startOf(of.title)}
                          onClick={() => {
                            onStart(of);
                          }}
                        >
                          {words.run.start}
                        </Button>
                      </Stack>
                    )
                  }
                  menu={
                    <Acts name={say.actsAt(of.title, place)}>
                      <Menu.Item
                        onClick={() => {
                          onRead(of);
                        }}
                      >
                        {say.change}
                      </Menu.Item>
                      <Menu.Item disabled={steps.up === undefined} onClick={move('up')}>
                        {say.up}
                      </Menu.Item>
                      <Menu.Item disabled={steps.down === undefined} onClick={move('down')}>
                        {say.down}
                      </Menu.Item>
                      <Menu.Item onClick={() => void act(of, onTriage(of), say.sentBack(of.title))}>
                        {say.toTriage}
                      </Menu.Item>
                    </Acts>
                  }
                />
              );
            }}
          />
        )}
      </Part>
      <Part title={say.triage}>
        {isLeft ? (
          <CardList
            title={say.triage}
            most={MOST}
            groups={triage}
            order={changedFirst}
            card={(card) => {
              const { of } = card;
              const hasChanged = isChanged(of);
              return (
                <IssueCard
                  {...card}
                  below={hasChanged ? say.changedText : undefined}
                  above={
                    hasChanged && (
                      <Stack direction="row">
                        <Chip variant="yellow">{say.changed}</Chip>
                      </Stack>
                    )
                  }
                  menu={
                    <Acts name={say.acts(of.title)}>
                      <Menu.Item
                        onClick={() => {
                          onRead(of);
                        }}
                      >
                        {say.read}
                      </Menu.Item>
                    </Acts>
                  }
                />
              );
            }}
          />
        ) : (
          <Said>{isRead ? say.noneLeft : page.notRead}</Said>
        )}
      </Part>
    </Stack>
  );
}
