import type { PrivateIn, Review, RunNow, RunState } from '@monster-oven/core';
import { ButtonLink, Stack, Surface, Text, Title } from '@viraui/react';
import { TriangleAlert } from 'lucide-react';
import type { RunAct } from './ask.ts';
import { CardList } from './card-list.tsx';
import { Card } from './cards.tsx';
import { Diamond } from './drawn.tsx';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { sendingWaits } from './run-words.ts';
import { HowChip } from './signs.tsx';
import { Acts } from './trial-page.tsx';
import type { Problem } from './words.ts';

type Opened = Extract<RunNow, { is: 'opened' }>;
const nameOfPull = ({ number }: Opened) => `PR ${String(number)}`;

function Link({ now }: { readonly now: Opened }) {
  const { pull } = useWords();
  return (
    <Stack direction="row">
      <ButtonLink
        size="s"
        variant="secondary"
        href={now.url}
        target="_blank"
        rel="noreferrer"
        aria-label={`${pull.onGitHub}: ${nameOfPull(now)}`}
      >
        {pull.onGitHub}
      </ButtonLink>
    </Stack>
  );
}

/** What should perhaps not be read by others, and where it is. */
function Found({ found }: { readonly found: readonly PrivateIn[] }) {
  const { run: say, idea } = useWords();
  const all = found.flatMap(({ where, path, found: these }) =>
    these.map(({ kind, text }) => ({
      place: path === undefined ? say.privateIn[where] : visible(path),
      words: `${idea.privateKind[kind]}: ${visible(text)}`,
    })),
  );
  return (
    <Stack rowGap="m">
      <Title size="5" render={<h3 />}>
        {idea.privateTitle(all.length)}
      </Title>
      <Text maxWidth="72ch" render={<p role="alert" />}>
        {say.privateText}
      </Text>
      <Stack rowGap="s" render={<ul />}>
        {all.map(({ place, words }) => (
          <Stack
            key={`${place} ${words}`}
            direction="row"
            columnGap="s"
            vAlign="start"
            render={<li />}
          >
            <TriangleAlert size={16} aria-hidden />
            <Stack rowGap="xs" minWidth="0">
              <Text weight="semibold" render={<p />}>
                {words}
              </Text>
              <Text size="s" tone="muted" render={<p />}>
                {place}
              </Text>
            </Stack>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

/** The person's yes: without it nothing leaves this computer. */
export function Send({
  out: { branch, found, account },
  again = false,
  ofPull,
  waits = false,
  onAct,
}: {
  readonly out: NonNullable<RunState['out']>;
  /** The person has written a change, and not asked for it: it would go without. */
  readonly waits?: boolean;
  /** It did not go the last time. */
  readonly again?: boolean;
  readonly ofPull?: RunState['ofPull'];
  readonly onAct: (act: RunAct) => Promise<Problem | undefined>;
}) {
  const { run, idea } = useWords();
  const say = ofPull ? run.ofPull : run;
  const isPrivate = found.length > 0;
  if (account === undefined) {
    return (
      <Text maxWidth="72ch" render={<p role="status" />}>
        {run.noAccount}
      </Text>
    );
  }
  async function send(account: string) {
    const problem = await onAct({ act: 'send', notPrivate: isPrivate, account });
    // What was found says it above, with each of its places.
    return problem?.kind === 'private' ? undefined : problem;
  }
  return (
    <Stack rowGap="l">
      {isPrivate && <Found found={found} />}
      <Stack rowGap="m">
        <Acts
          secondary={isPrivate}
          disabled={waits}
          act={isPrivate ? say.notPrivate : again ? idea.resume : say.send}
          onAct={() => send(account)}
        />
        {waits && (
          <Text maxWidth="72ch" render={<p role="status" />}>
            {run.asked.sendWaits}
          </Text>
        )}
        <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
          {say.sendFrom(visible(branch), visible(account))}
        </Text>
      </Stack>
    </Stack>
  );
}

export const SEND = 'send';

/** After all that there is to read, with what the person is to know of it. */
export function ToSend({
  review,
  ...its
}: Omit<Parameters<typeof Send>[0], 'again'> & { readonly review?: Review | undefined }) {
  const { run } = useWords();
  const say = its.ofPull ? run.ofPull : run;
  const left = review?.findings.filter(({ is }) => is === 'left').length ?? 0;
  const toKnow = [
    ...(left > 0 ? [run.leftAsIs(left)] : []),
    // It is a text: how many things it tells of is not known.
    ...(review && review.notTried !== '' ? [run.somethingNotTried] : []),
  ];
  return (
    <Surface
      border="all"
      color={2}
      radius="m"
      hPadding="m"
      vPadding="m"
      render={<section id={SEND} aria-label={say.sendTitle} />}
    >
      <Stack rowGap="m">
        <Stack direction="row" columnGap="s" vAlign="safe center">
          <Diamond />
          <Title size="4" render={<h2 />}>
            {say.sendTitle}
          </Title>
        </Stack>
        {toKnow.length > 0 && (
          <Text weight="semibold" maxWidth="72ch" render={<p />}>
            {run.toKnow(toKnow.join(', '))}
          </Text>
        )}
        <Text maxWidth="72ch" render={<p />}>
          {say.sendText}
        </Text>
        <Send {...its} />
      </Stack>
    </Surface>
  );
}

export function Sending({ now }: { readonly now: Extract<RunNow, { is: 'sending' }> }) {
  const words = useWords();
  return (
    <Text maxWidth="72ch" render={<p role="status" />}>
      {now.waits ? sendingWaits(words, now.waits) : words.run.sendingText}
    </Text>
  );
}

export function IsOpened({
  now,
  ofPull,
}: {
  readonly now: Opened;
  readonly ofPull: RunState['ofPull'];
}) {
  const { run } = useWords();
  const say = ofPull ? run.ofPull : run;
  return (
    <>
      <Text maxWidth="72ch" render={<p role="status" />}>
        {say.openedText(now.number)}
      </Text>
      <Link now={now} />
    </>
  );
}

/** Those that GitHub has, and that its list does not have yet: the next read brings their checks. */
export function JustOpened({
  runs,
  repositoryOf,
}: {
  readonly runs: readonly RunState[];
  /** Undefined when only one is shown. */
  readonly repositoryOf: (run: RunState) => string | undefined;
}) {
  const { run: say, pull } = useWords();
  const all = runs.flatMap((run) => (run.now.is === 'opened' ? [{ run, now: run.now }] : []));
  const list = all.map(({ run, now }) => ({
    ...{ number: now.number, title: run.pull?.title ?? run.title, url: now.url },
    ...{ run, now },
  }));
  return (
    <CardList
      title={say.justOpened}
      groups={[{ id: 0, name: undefined, open: { total: list.length, list } }]}
      card={({ of, whole }) => (
        <Card
          of={of}
          whole={whole}
          line={[repositoryOf(of.run), nameOfPull(of.now)].filter(Boolean).join(', ')}
          above={
            <Stack direction="row">
              <HowChip how="still">{pull.unknownYet}</HowChip>
            </Stack>
          }
          below={say.justOpenedText}
          act={<Link now={of.now} />}
        />
      )}
    />
  );
}
