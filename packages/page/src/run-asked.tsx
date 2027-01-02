import type { Closed, Requested, RunState } from '@monster-oven/core';
import { Button, Stack, Surface, Text, Title } from '@viraui/react';
import { useRef, useState } from 'react';
import type { EnvironmentAct, RunAct } from './ask.ts';
import { ChangedFiles, type Lines } from './changed-files.tsx';
import { Environment } from './environment.tsx';
import { useWords } from './languages/speak.tsx';
import { isSendable, OwnWords } from './own-words.tsx';
import { Part, PutRightAfter, Said } from './review-found.tsx';
import { Sure } from './sure.tsx';
import { Acts } from './trial-page.tsx';
import type { Problem } from './words.ts';

type OnAct = (act: RunAct) => Promise<Problem | undefined>;

/** The request that the page is about, and what came of it. */
export function requestOf({
  asked = [],
  wentBack,
}: Pick<RunState, 'asked' | 'wentBack'>):
  { readonly request: Requested; readonly is: 'going' | 'changed' | 'unchanged' } | undefined {
  const request = asked.at(-1);
  // What they have now is what they had read, with what was asked for before.
  if (!request || wentBack) return undefined;
  if (!request.files) return { request, is: 'going' };
  return { request, is: request.files.length > 0 ? 'changed' : 'unchanged' };
}

/** Those of which the page does not tell elsewhere. */
export const earlierOf = ({ asked = [], wentBack }: RunState): readonly Requested[] =>
  wentBack ? asked : asked.slice(0, -1);

/** What Claude says that it did not try goes with what the second reading did not. */
export const notTriedOf = ({ asked = [], review }: RunState): string =>
  [
    review?.notTried,
    ...asked.map(({ answer, files }) => (files?.length === 0 ? '' : answer?.notTried)),
  ]
    .filter(Boolean)
    .join('\n\n');

export function Yours({ request: { text } }: { readonly request: Requested }) {
  const { run } = useWords();
  return (
    <Part title={run.asked.yours}>
      <Said>{text}</Said>
    </Part>
  );
}

function ClaudeSays({
  request: { answer },
  fixed,
}: {
  readonly request: Requested;
  /** What the second reading put right after it. */
  readonly fixed: readonly string[];
}) {
  const { run } = useWords();
  return (
    answer && (
      <Part title={run.asked.answer}>
        <Said>{answer.words}</Said>
        <PutRightAfter list={fixed} />
      </Part>
    )
  );
}

/** What the person reads first once Claude has answered: only then all the work again. */
export function Answered({
  run,
  since,
  onAct,
  onIdea,
}: {
  readonly run: RunState;
  readonly since: Lines;
  readonly onAct: OnAct;
  readonly onIdea: (text: string) => void;
}) {
  const { run: say } = useWords();
  const one = requestOf(run);
  if (!one || one.is === 'going') return null;
  const { request, is } = one;
  // With nothing changed the work is the one of before, and so is its second reading.
  const found = is === 'changed' ? run.review?.findings : undefined;
  const fixed = (found ?? []).filter((each) => each.is === 'fixed').map(({ what }) => what);
  return (
    <>
      <Yours request={request} />
      <ClaudeSays request={request} fixed={fixed} />
      {is === 'unchanged' && (
        <Stack direction="row">
          <Button
            variant="secondary"
            onClick={() => {
              onIdea(request.text);
            }}
          >
            {say.asked.asIdea}
          </Button>
        </Stack>
      )}
      {run.back && <AskBack back={run.back} isOfEarlier={is === 'unchanged'} onAct={onAct} />}
      {is === 'changed' && (
        <>
          <ChangedFiles files={request.files ?? []} title={say.asked.lines} {...since} />
          <Text tone="muted" maxWidth="72ch" render={<p />}>
            {say.asked.whole}
          </Text>
        </>
      )}
    </>
  );
}

/** What was done for the request is lost: it asks first. */
function AskBack({
  back,
  isOfEarlier,
  onAct,
}: {
  readonly back: NonNullable<RunState['back']>;
  /** For the last one nothing was changed: it is one before it that goes away. */
  readonly isOfEarlier: boolean;
  readonly onAct: OnAct;
}) {
  const { run } = useWords();
  const { asked: say } = run;
  const [asking, setAsking] = useState(false);
  const sure = isOfEarlier ? say.backSureEarlier : say.backSure;
  return (
    <Stack rowGap="s" hAlign="start">
      <Button
        variant="secondary"
        onClick={() => {
          setAsking(true);
        }}
      >
        {say.backAsk}
      </Button>
      <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
        {isOfEarlier ? say.backAskEarlier : say.backAskText}
      </Text>
      <Sure
        title={say.backTitle}
        text={back === 'as it was' ? sure : `${sure} ${say.backMoved}`}
        act={say.back}
        open={asking}
        onOpen={setAsking}
        onAct={() => onAct({ act: 'back' })}
      />
    </Stack>
  );
}

/** Where it is not ready. What was done already for the request is not taken away without asking. */
export function WayBack({ run, onAct }: { readonly run: RunState; readonly onAct: OnAct }) {
  const { run: say } = useWords();
  const { now, back } = run;
  if (!back || now.is === 'ready') return null;
  const is = requestOf(run)?.is;
  if (is !== 'going') return <AskBack {...{ back, onAct }} isOfEarlier={is === 'unchanged'} />;
  const isTwice = now.is === 'held' && now.trouble.why === 'failed twice';
  const words = [
    ...(isTwice ? [say.asked.resumeTwo] : []),
    now.is === 'waiting' ? say.asked.backWaiting : say.asked.backText,
    ...(back === 'on the new base' ? [say.asked.backMoved] : []),
  ];
  return (
    <Stack rowGap="s">
      <Acts secondary act={say.asked.back} onAct={() => onAct({ act: 'back' })} />
      <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
        {words.join(' ')}
      </Text>
    </Stack>
  );
}

/** Of a work that was asked about more than once. */
export function Earlier({ run }: { readonly run: RunState }) {
  const { run: say } = useWords();
  const all = earlierOf(run);
  if (all.length === 0) return null;
  return (
    <Stack rowGap="m" render={<section aria-label={say.asked.before} />}>
      <Title size="6" render={<h3 />}>
        {say.asked.before}
      </Title>
      <Stack rowGap="l" hPadding={[0, 0]} render={<ol />}>
        {all.map(({ text, answer }, at) => (
          <Stack key={String(at)} rowGap="s" render={<li />}>
            <Said>{text}</Said>
            {answer && (
              <>
                <Text size="s" tone="muted" render={<p />}>
                  {say.asked.answer}
                </Text>
                <Said>{answer.words}</Said>
              </>
            )}
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

export const ASK = 'ask';

/** One field for what the person wants otherwise, before it goes to GitHub. */
export function AskChange({
  environment,
  onEnvironment,
  text,
  isBusy,
  onText,
  onAct,
}: {
  readonly environment: Closed;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  readonly text: string;
  /** Claude is at another issue. */
  readonly isBusy: boolean;
  readonly onText: (text: string) => void;
  readonly onAct: OnAct;
}) {
  const { run } = useWords();
  const { asked: say } = run;
  const box = useRef<HTMLElement>(null);
  return (
    <Surface
      border="all"
      color={2}
      radius="m"
      hPadding="m"
      vPadding="m"
      ref={box}
      render={<section id={ASK} aria-label={say.field} />}
    >
      <Stack rowGap="m">
        <OwnWords
          label={say.field}
          description={isBusy ? `${say.hint} ${say.waits}` : say.hint}
          rows={4}
          value={text}
          onValue={onText}
        />
        {/* It is what looks for Claude, when the app was opened with the work finished already. */}
        {environment !== 'ready' && (
          <Environment environment={environment} words={run.environment} onAct={onEnvironment} />
        )}
        <Acts
          secondary
          act={say.act}
          disabled={!isSendable(text) || environment !== 'ready'}
          onAct={() => onAct({ act: 'ask', text })}
        >
          {text !== '' && (
            <Button
              variant="secondary"
              onClick={() => {
                onText('');
                // The button goes away with the words.
                box.current?.querySelector('textarea')?.focus();
              }}
            >
              {say.clear}
            </Button>
          )}
        </Acts>
      </Stack>
    </Surface>
  );
}
