import {
  canGoOn,
  isTooLarge,
  extentOf,
  takesHint,
  type ChangedFile,
  type Closed,
  type RunState,
} from '@monster-oven/core';
import { Button, ButtonLink, Stack, Text, Title } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import type { Answer, EnvironmentAct, RunAct } from './ask.ts';
import { ChangedFiles, type Lines } from './changed-files.tsx';
import { Environment } from './environment.tsx';
import { Question } from './idea-question.tsx';
import { lookOfRun } from './glance.ts';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Found, Part, PullWords, SolvedWords } from './review-found.tsx';
import { Answered, ASK, AskChange, notTriedOf, requestOf, WayBack, Yours } from './run-asked.tsx';
import { isSendable, OwnWords } from './own-words.tsx';
import { IsOpened, Send, SEND, Sending, ToSend } from './run-out.tsx';
import { HowDone, Parts } from './run-steps.tsx';
import { runHeading, runName, runState, runTrouble } from './run-words.ts';
import { Chips, HowChip, YoursChip } from './signs.tsx';
import { Limits } from './start-page.tsx';
import { Step } from './step.tsx';
import { Sure } from './sure.tsx';
import { Acts } from './trial-page.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

export interface RunPageProps extends Lines {
  readonly run: RunState;
  /** Only of what has changed since the person read it. */
  readonly since: Lines;
  /** What they write of a change, as it was when the page was opened. */
  readonly written: string;
  readonly onWritten: (text: string) => void;
  /** The same of a hint for Claude, where it has stopped. */
  readonly hint: string;
  readonly onHint: (text: string) => void;
  /** Claude is at another issue. */
  readonly isBusy: boolean;
  /** A new idea for the same repository, with these words. */
  readonly onIdea: (text: string) => void;
  /** Of its repository. */
  readonly name: string;
  readonly environment: Closed;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  /** Undefined when it was done, and the state says so. */
  readonly onAct: (act: RunAct) => Promise<Problem | undefined>;
  readonly onBack: () => void;
}

/** Nothing of it goes on. */
const STILL: readonly RunState['now']['is'][] = ['held', 'question', 'ready', 'stopped'];
/** All of it is there, to be read. */
const DONE: readonly RunState['now']['is'][] = ['ready', 'opened'];

type NowProps = Pick<RunPageProps, 'run' | 'environment' | 'onEnvironment' | 'onAct'>;
type HintProps = Pick<RunPageProps, 'hint' | 'onHint'>;

/** Since when the step of now runs, and for how long the whole has worked. */
function Since({ run }: Pick<NowProps, 'run'>) {
  const { steps, spent } = run;
  const { run: say, trial } = useWords();
  const inAll = requestOf(run)?.is === 'going' ? say.asked.since : say.sinceInAll;
  const ms = steps.find(({ is }) => is === 'running')?.ms;
  if (ms === undefined) return null;
  const time = trial.took(ms);
  return (
    <Text maxWidth="72ch" render={<p />}>
      {spent === undefined ? say.since(time) : inAll(time, trial.took(spent))}
    </Text>
  );
}

function AtWork({ run }: Pick<NowProps, 'run'>) {
  const { run: say } = useWords();
  const { now, steps } = run;
  // Then there is no try any more.
  const again = run.again && !steps.some(({ what }) => what === 'why');
  const goesOn = now.is === 'at work' || now.is === 'waiting';
  return (
    <>
      {now.is === 'at work' && <Since run={run} />}
      {now.is === 'waiting' && (
        <Text maxWidth="72ch" render={<p />}>
          {say.waitsLong}
        </Text>
      )}
      {goesOn && run.wentBack && (
        <Text maxWidth="72ch" render={<p />}>
          {say.asked.goesBack}
        </Text>
      )}
      {again && goesOn && (
        <Text maxWidth="72ch" render={<p />}>
          {say.again}
        </Text>
      )}
      {goesOn && (
        <Text maxWidth="72ch" render={<p />}>
          {say.goesOn}
        </Text>
      )}
    </>
  );
}

function Held({
  run,
  trouble,
  environment,
  onEnvironment,
  hint: written,
  onHint,
  onAct,
}: NowProps &
  HintProps & {
    readonly trouble: Extract<RunState['now'], { is: 'held' }>['trouble'];
  }) {
  const words = useWords();
  const { run: say, idea } = words;
  const { out, ofPull } = run;
  const [hint, setHint] = useState(written);
  const own = trouble.why === 'failed twice' ? trouble.words : undefined;
  const claude = (trouble.why === 'gave up' ? trouble.gaveUp.words : own)?.trim() ?? '';
  const isHint = takesHint(trouble) && hint.trim() !== '';
  // What is ready goes to GitHub without Claude.
  const isMissing = canGoOn(trouble) && !out && environment !== 'ready';
  return (
    <>
      <Text maxWidth="72ch" render={<p role="alert" />}>
        {runTrouble(words, trouble, run)}
      </Text>
      {trouble.why === 'failed twice' && !ofPull && (
        <Text maxWidth="72ch" render={<p />}>
          {say.projectSafe}
        </Text>
      )}
      {claude !== '' && (
        <Stack rowGap="s">
          <Text size="s" tone="muted" render={<p />}>
            {say.claudeSays}
          </Text>
          <Text whiteSpace="pre-wrap" maxWidth="72ch" render={<blockquote />}>
            {visible(claude)}
          </Text>
        </Stack>
      )}
      {takesHint(trouble) && (
        <OwnWords
          label={say.hint.field}
          description={trouble.why === 'gave up' ? say.hint.blocked : say.hint.text}
          rows={3}
          value={hint}
          onValue={(next) => {
            setHint(next);
            onHint(next);
          }}
        />
      )}
      {isMissing && (
        <Environment environment={environment} words={say.environment} onAct={onEnvironment} />
      )}
      {out && canGoOn(trouble) && <Send again {...{ out, ofPull, onAct }} />}
      {!isMissing && !out && canGoOn(trouble) && (
        <Stack direction="row" columnGap="m" rowGap="s" wrap>
          <Acts
            act={trouble.why === 'serious' ? say.correct : idea.resume}
            disabled={isHint && !isSendable(hint)}
            onAct={() => onAct({ act: 'again', ...(isHint && { hint }) })}
          />
          {trouble.why === 'serious' && (
            <Acts secondary act={say.accept} onAct={() => onAct({ act: 'accept' })} />
          )}
        </Stack>
      )}
    </>
  );
}

/**
 * A pause keeps its card in Work, and a stop sends its issue back. Neither deletes. What is done for
 * a pull request has no issue that goes back: it is paused, or thrown away.
 */
function Leave({ run: { now, ofPull }, onAct }: Pick<NowProps, 'run' | 'onAct'>) {
  const { run: say } = useWords();
  const canPause = now.is === 'at work' || now.is === 'waiting';
  const isStill = STILL.includes(now.is);
  if (['pausing', 'stopping', 'stopped', 'opened'].includes(now.is)) return undefined;
  if (ofPull && !canPause) return undefined;
  const canGoOnFromHere = now.is !== 'held' || canGoOn(now.trouble);
  const aside = canGoOnFromHere ? say.asideFromHere : say.asideText;
  const ofIssue = canPause ? say.pauseOrStop : isStill ? aside : say.stopOnly;
  return (
    <Stack rowGap="s">
      <Stack direction="row" columnGap="m" rowGap="s" wrap>
        {canPause && <Acts secondary act={say.pause} onAct={() => onAct({ act: 'pause' })} />}
        {!ofPull && (
          <Acts
            secondary
            act={isStill ? say.aside : say.stop}
            onAct={() => onAct({ act: 'stop' })}
          />
        )}
      </Stack>
      <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
        {ofPull ? say.ofPull.pauseOnly : ofIssue}
      </Text>
    </Stack>
  );
}

/** What came of it, when it is ready. */
function readyWords({ asked: say, readyText }: Words['run'], run: RunState): string {
  const is = requestOf(run)?.is;
  if (is === 'changed') return say.changedText;
  if (is === 'unchanged') return say.unchangedText;
  // Once the words are deleted it is a work as any other.
  if (run.wentBack && run.unsent !== undefined) return say.wentBack[run.wentBack];
  return run.canAsk ? say.readyText : readyText;
}

function Now(props: NowProps & HintProps) {
  const { run, environment, onEnvironment, onAct } = props;
  const { now, ofPull } = run;
  const words = useWords();
  const { run: say } = words;
  const [problem, setProblem] = useState<Problem>();
  const isDone = (step: 'base' | 'solve') =>
    run.steps.some(({ what, is }) => what === step && is === 'green');
  const isMoved = isDone('base') || isDone('solve');
  // That it is on another base is said with that it is as it was.
  const wentBack = run.unsent === undefined ? undefined : run.wentBack;
  const isSaid = wentBack === 'on the new base' && !isDone('solve');
  if (now.is === 'question') {
    const { question } = now;
    return (
      <Stack rowGap="l">
        {problem && <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>}
        {environment !== 'ready' && (
          <Environment environment={environment} words={say.environment} onAct={onEnvironment} />
        )}
        <Question
          question={question}
          above={say.is.question}
          held={environment !== 'ready'}
          onAnswer={async (text) => {
            setProblem(await onAct({ act: 'answer', question: question.id, text }));
          }}
        />
      </Stack>
    );
  }
  const { how, turn } = lookOfRun(run);
  const extent = extentOf(run.files);
  const title = runHeading(words, run);
  const state = runState(words, run);
  return (
    <Step
      title={title}
      isLive={!STILL.includes(now.is)}
      chips={
        (turn ?? state !== title) && (
          <Chips>
            {turn && <YoursChip>{words.glance.yours}</YoursChip>}
            {state !== title && <HowChip how={how}>{state}</HowChip>}
          </Chips>
        )
      }
    >
      {now.is === 'held' && <Held {...props} trouble={now.trouble} />}
      {now.is === 'ready' && (
        <Text maxWidth="72ch" render={<p />}>
          {ofPull ? say.ofPull.readyText : readyWords(say, run)}
        </Text>
      )}
      {now.is === 'ready' && isTooLarge(run.files) && !ofPull && (
        <Text maxWidth="72ch" render={<p />}>
          {say.large(extent.files, extent.lines)}
        </Text>
      )}
      {now.is === 'ready' && isMoved && !isSaid && !ofPull && (
        <Text maxWidth="72ch" render={<p />}>
          {isDone('solve') ? say.solvedText(run.wasRead) : say.movedText(run.wasRead)}
        </Text>
      )}
      {now.is === 'ready' && (run.out ?? run.canAsk) && (
        <Stack direction="row" columnGap="m" rowGap="s" wrap>
          {run.out && (
            <ButtonLink size="s" variant="secondary" href={`#${SEND}`}>
              {say.toSending}
            </ButtonLink>
          )}
          {run.canAsk && (
            <ButtonLink size="s" variant="secondary" href={`#${ASK}`}>
              {say.asked.toField}
            </ButtonLink>
          )}
        </Stack>
      )}
      {now.is === 'sending' && <Sending now={now} />}
      {now.is === 'opened' && <IsOpened now={now} ofPull={ofPull} />}
      {now.is === 'stopped' && (
        <Text maxWidth="72ch" render={<p />}>
          {say.stoppedText}
        </Text>
      )}
      {now.is === 'stopped' && now.onGitHub && (
        <Text maxWidth="72ch" render={<p role="status" />}>
          {say.stoppedOnGitHub[now.onGitHub]}
        </Text>
      )}
      <AtWork run={run} />
    </Step>
  );
}

/** For who does not want what was done. */
function NotWanted({ run, onAct }: Pick<NowProps, 'run' | 'onAct'>) {
  const { run: say } = useWords();
  const [throwing, setThrowing] = useState(false);
  const thrown =
    run.now.is === 'stopped'
      ? say.throwAwayText
      : `${say.throwAwayText} ${run.ofPull ? say.ofPull.thrown : say.andToTriage}`;
  return (
    <Stack rowGap="m" render={<section aria-label={say.notWanted} />}>
      <Title size="6" render={<h2 />}>
        {say.notWanted}
      </Title>
      {run.now.is === 'ready' && <Leave run={run} onAct={onAct} />}
      <Stack rowGap="s" hAlign="start">
        <Button
          variant="secondary"
          onClick={() => {
            setThrowing(true);
          }}
        >
          {say.throwAway}
        </Button>
        <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
          {thrown}
        </Text>
      </Stack>
      <Sure
        title={say.throwAwayTitle}
        text={thrown}
        act={say.throwAwayAct}
        open={throwing}
        onOpen={setThrowing}
        onAct={() => onAct({ act: 'throw-away' })}
      />
    </Stack>
  );
}

/** Changes when it goes on to something else, and what was said of the one before goes away. */
const placeOf = ({ now, asked = [], wentBack }: RunState): string =>
  now.is === 'question' ? now.question.id : [now.is, asked.length, wentBack ?? ''].join(' ');

/** What the person decides once they have read it. What they write of a change holds the sending. */
function Decide({
  run,
  written,
  isBusy,
  environment,
  onEnvironment,
  onWritten,
  onAct,
}: NowProps & Pick<RunPageProps, 'written' | 'isBusy' | 'onWritten'>) {
  const { out, ofPull, review, canAsk } = run;
  const [text, setText] = useState(written);
  return (
    <>
      {out && (
        <ToSend
          {...{ out, ofPull, onAct }}
          review={review && { ...review, notTried: notTriedOf(run) }}
          waits={canAsk === true && text.trim() !== ''}
        />
      )}
      {canAsk && (
        <AskChange
          {...{ text, isBusy, environment, onEnvironment, onAct }}
          onText={(next) => {
            setText(next);
            onWritten(next);
          }}
        />
      )}
    </>
  );
}

/** An issue that Claude does: what is happening, and what the person can read, answer and stop. */
export function RunPage(props: RunPageProps) {
  const { run, name, told, since, onLines, onAct, onIdea, onBack } = props;
  const { now, ofPull } = run;
  const { run: say, next } = useWords();
  const isStill = STILL.includes(now.is);
  const isDone = DONE.includes(now.is);
  const isSerious = now.is === 'held' && now.trouble.why === 'serious';
  const found = run.review && <Found review={{ ...run.review, notTried: notTriedOf(run) }} />;
  const request = requestOf(run);
  const words = run.pull && !ofPull && <PullWords pull={run.pull} />;
  const solved = run.solved && <SolvedWords solved={run.solved} />;
  const files = (
    <>
      {isStill && run.isOld && (
        <Text maxWidth="72ch" render={<p />}>
          {say.filesOld}
        </Text>
      )}
      <ChangedFiles
        files={run.files}
        isSoFar={!isDone && now.is !== 'sending'}
        told={told}
        onLines={onLines}
      />
    </>
  );
  return (
    <WholePage
      title={visible(run.title)}
      sentence={runName(name, run)}
      beside={
        <Stack rowGap="l">
          {isStill && <NotWanted run={run} onAct={onAct} />}
          {!isDone && <Limits />}
        </Stack>
      }
      actions={
        <ButtonLink variant="secondary" href={run.url} target="_blank" rel="noreferrer">
          {next.onGitHub}
        </ButtonLink>
      }
      onBack={onBack}
    >
      <Stack rowGap="xl">
        <Now key={placeOf(run)} {...props} />
        <WayBack run={run} onAct={onAct} />
        {now.is !== 'ready' && <Leave run={run} onAct={onAct} />}
        {request?.is === 'going' && <Yours request={request.request} />}
        {isDone ? (
          <>
            {now.is === 'ready' && <Answered {...{ run, since, onAct, onIdea }} />}
            {words}
            {solved}
            {found}
            {files}
            {run.steps.length > 0 && (
              <Part title={say.howDone}>
                <HowDone run={run} />
              </Part>
            )}
            {now.is === 'ready' && <Decide key={placeOf(run)} {...props} />}
          </>
        ) : (
          <>
            {isSerious && found}
            <Parts run={run} />
            {files}
            {solved}
            {!isSerious && found}
            {words}
          </>
        )}
      </Stack>
    </WholePage>
  );
}

type Read = () => Promise<Answer<readonly ChangedFile[]>>;

/** Reads the lines only when the person wants them, and again when they are others. */
function useLines(onChanges: Read, of: string): Lines {
  const [asked, setAsked] = useState(0);
  const [told, setTold] = useState<{ readonly of: string; readonly answer: Lines['told'] }>();
  const changes = useRef(onChanges);
  useEffect(() => {
    if (asked === 0) return;
    let isOver = false;
    void changes.current().then((answer) => {
      if (!isOver) setTold({ of, answer });
    });
    return () => {
      isOver = true;
    };
  }, [asked, of]);
  return {
    told: told?.of === of ? told.answer : undefined,
    onLines: () => {
      setAsked((times) => times + 1);
    },
  };
}

export function RunReader({
  onChanges,
  onSince,
  ...page
}: Omit<RunPageProps, 'told' | 'onLines' | 'since'> & {
  readonly onChanges: Read;
  readonly onSince: Read;
}) {
  const { files, now, again, asked } = page.run;
  const all = useLines(onChanges, JSON.stringify([files, now.is, again]));
  const since = useLines(onSince, JSON.stringify([asked?.length, asked?.at(-1)?.files]));
  return <RunPage {...page} {...all} since={since} />;
}
