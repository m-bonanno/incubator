import {
  bodyOf,
  type Covering,
  type IdeaIssue,
  type IdeaNow,
  type PrivateFound,
  type Proposal,
  type Unsent,
} from '@monster-oven/core';
import { Button, ButtonLink, Separator, Stack, Surface, Text, Title } from '@viraui/react';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { IdeaAct } from './ask.ts';
import { afterOf, leftOf } from './idea-words.ts';
import { useWords } from './languages/speak.tsx';
import { problem } from './words.ts';
import { isSendable, OwnWords } from './own-words.tsx';
import { Step } from './step.tsx';
import { Written } from './written.tsx';

function Open({ number, url }: { readonly number: number; readonly url: string }) {
  const { idea } = useWords();
  return (
    <ButtonLink size="s" variant="secondary" href={url} target="_blank" rel="noreferrer">
      {idea.openOnGitHub(`#${String(number)}`)}
    </ButtonLink>
  );
}

function Issue({
  issue,
  proposal,
  found = [],
  whole,
}: {
  readonly issue: IdeaIssue;
  readonly proposal: Proposal;
  readonly found?: readonly PrivateFound[] | undefined;
  /** With its text, to be read before it is created. */
  readonly whole: boolean;
}) {
  const { idea } = useWords();
  const { title, after, created } = issue;
  return (
    <Surface
      border="all"
      color={2}
      radius="m"
      hPadding="m"
      vPadding="m"
      render={<Stack render={<li />} />}
    >
      <Stack rowGap="m">
        <Stack rowGap="s">
          <Title size="6" render={<h3 />}>
            {title}
          </Title>
          <Text size="s" tone="muted" render={<p />}>
            {after.length === 0 ? idea.alone : idea.after(afterOf(proposal, after))}
          </Text>
        </Stack>
        {found.map(({ kind, text }) => (
          <Stack key={text} direction="row" columnGap="s" vAlign="start">
            <TriangleAlert size={16} aria-hidden />
            <Text weight="semibold" render={<p />}>
              {idea.privateKind[kind]}: {text}
            </Text>
          </Stack>
        ))}
        {whole && !created && <Written text={bodyOf(issue, proposal.issues)} under={3} />}
        {created && (
          <Stack direction="row">
            <Open {...created} />
          </Stack>
        )}
      </Stack>
    </Surface>
  );
}

function Issues({
  proposal,
  found,
  whole,
}: {
  readonly proposal: Proposal;
  readonly found?: Readonly<Record<string, readonly PrivateFound[]>>;
  readonly whole: boolean;
}) {
  const { idea } = useWords();
  return (
    <Stack rowGap="m" hPadding={[0, 0]} render={<ul aria-label={idea.issues} />}>
      {proposal.issues.map((issue) => (
        <Issue
          key={issue.id}
          issue={issue}
          proposal={proposal}
          found={found?.[issue.id]}
          whole={whole}
        />
      ))}
    </Stack>
  );
}

function Existing({ existing }: { readonly existing: readonly Covering[] }) {
  const { idea } = useWords();
  if (existing.length === 0) return null;
  return (
    <Stack rowGap="m" render={<section aria-label={idea.there} />}>
      <Title size="5" render={<h2 />}>
        {idea.there}
      </Title>
      {existing.map(({ number, title, url, open, why }) => (
        <Stack key={number} rowGap="s" hAlign="start">
          <Text weight="semibold" render={<p />}>
            {title}
            {!open && ` (${idea.thereClosed})`}
          </Text>
          <Text maxWidth="72ch" render={<p />}>
            {why}
          </Text>
          <Open number={number} url={url} />
        </Stack>
      ))}
    </Stack>
  );
}

export function ToRead({
  now: { proposal, found, change = '' },
  unsent,
  held,
  onUnsent,
  onAct,
}: {
  readonly now: IdeaNow & { readonly is: 'to read' };
  readonly unsent: Unsent | undefined;
  /** Nothing can be done with them now: the page says why. */
  readonly held: boolean;
  readonly onUnsent: (unsent: Unsent) => void;
  readonly onAct: (act: IdeaAct) => Promise<void>;
}) {
  const { idea } = useWords();
  // The change that was asked for and not made is still there, to be asked again.
  const [text, setText] = useState(unsent?.text ?? change);
  const [sending, setSending] = useState<'create' | 'change' | 'take out'>();
  const { id, issues, existing, none } = proposal;
  const left = leftOf(proposal);
  const begun = left < issues.length;
  const all = Object.values(found).flat();
  const isPrivate = all.length > 0;

  async function send(what: 'create' | 'change' | 'take out', act: IdeaAct) {
    setSending(what);
    await onAct(act);
    setSending(undefined);
  }
  const create = (variant: 'primary' | 'secondary', words: string) => (
    <Button
      variant={variant}
      disabled={held || (sending !== undefined && sending !== 'create')}
      loading={sending === 'create'}
      onClick={() => void send('create', { act: 'create', proposal: id, notPrivate: isPrivate })}
    >
      {words}
    </Button>
  );

  return (
    <Stack rowGap="l">
      <Step
        title={
          issues.length === 0
            ? idea.nothing
            : isPrivate
              ? idea.privateTitle(all.length)
              : idea.toRead(left)
        }
      >
        <Text maxWidth="72ch" render={<p />}>
          {issues.length === 0
            ? none
            : isPrivate
              ? idea.privateText
              : !begun && idea.toReadText(left)}
        </Text>
      </Step>
      <Issues proposal={proposal} found={found} whole />
      <Existing existing={existing} />
      {issues.length > 0 && (
        <Stack direction="row" columnGap="s" rowGap="s" wrap>
          {isPrivate && !begun && (
            <Button
              disabled={held || (sending !== undefined && sending !== 'take out')}
              loading={sending === 'take out'}
              onClick={() =>
                void send('take out', {
                  ...{ act: 'change', proposal: id },
                  text: idea.takeOutWords(all.map((one) => `«${one.text}»`).join(', ')),
                })
              }
            >
              {idea.takeOut}
            </Button>
          )}
          {create(
            isPrivate ? 'secondary' : 'primary',
            isPrivate ? idea.notPrivate(left) : begun ? idea.createRest(left) : idea.create(left),
          )}
        </Stack>
      )}
      {!begun && (
        <>
          <Separator />
          <OwnWords
            label={idea.change}
            description={idea.changeText(left)}
            rows={4}
            value={text}
            onValue={(next) => {
              setText(next);
              onUnsent({ at: id, text: next });
            }}
          />
          <Stack direction="row">
            <Button
              variant="secondary"
              disabled={
                held || !isSendable(text) || (sending !== undefined && sending !== 'change')
              }
              loading={sending === 'change'}
              onClick={() =>
                void send(
                  'change',
                  // The same words go on from where they stopped, with what was answered since.
                  text === change ? { act: 'again' } : { act: 'change', proposal: id, text },
                )
              }
            >
              {idea.askChange(left)}
            </Button>
          </Stack>
        </>
      )}
    </Stack>
  );
}

export function Creating({
  now: { proposal, waits },
  held,
}: {
  readonly now: IdeaNow & { readonly is: 'creating' };
  /** Its repository was taken off: one that was on its way is looked for, and no other is made. */
  readonly held: boolean;
}) {
  const words = useWords();
  const { idea } = words;
  const many = proposal.issues.length;
  const waiting = waits && idea.creationWaits[waits.for];
  return (
    <Stack rowGap="l">
      <Step
        title={waits ? idea.line.waitsGitHub : held ? idea.line.held : idea.line.creating(many)}
      >
        <Stack rowGap="s" render={<div role="status" />}>
          {waits?.for === 'github' && (
            <Text maxWidth="72ch" render={<p />}>
              {problem(words, waits.failure)}
            </Text>
          )}
          <Text maxWidth="72ch" render={<p />}>
            {held ? idea.lastOne : (waiting ?? idea.creating(many))}
          </Text>
        </Stack>
      </Step>
      <Issues proposal={proposal} whole={false} />
    </Stack>
  );
}

export function Created({
  proposal,
  onAct,
}: {
  readonly proposal: Proposal;
  readonly onAct: (act: IdeaAct) => Promise<void>;
}) {
  const { idea } = useWords();
  const [sending, setSending] = useState(false);
  const many = proposal.issues.length;
  return (
    <Stack rowGap="l">
      <Step title={idea.created(many)}>
        <Text render={<p role="status" />}>{idea.createdText(many)}</Text>
      </Step>
      <Issues proposal={proposal} whole={false} />
      <Existing existing={proposal.existing} />
      <Stack rowGap="m" hAlign="start">
        <Button
          loading={sending}
          onClick={() => {
            setSending(true);
            void onAct({ act: 'throw-away' }).finally(() => {
              setSending(false);
            });
          }}
        >
          {idea.done}
        </Button>
        <Text tone="muted" render={<p />}>
          {idea.doneText(many)}
        </Text>
      </Stack>
    </Stack>
  );
}
