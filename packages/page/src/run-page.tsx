import { canGoOn, type ChangedFile, type Closed, type RunState } from '@monster-oven/core';
import { Button, ButtonLink, Stack, Text, Title } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import type { Answer, EnvironmentAct, RunAct } from './ask.ts';
import { ChangedFiles, type Lines } from './changed-files.tsx';
import { Environment } from './environment.tsx';
import { Question } from './idea-question.tsx';
import { lookOfRun } from './glance.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Found, Part, PullWords, SolvedWords } from './review-found.tsx';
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

/** Since when the step of now runs, and for how long the whole has worked. */
function Since({ run: { steps, spent } }: Pick<NowProps, 'run'>) {
  const { run: say, trial } = useWords();
  const ms = steps.find(({ is }) => is === 'running')?.ms;
  if (ms === undefined) return null;
  const time = trial.took(ms);
  return (
    <Text maxWidth="72ch" render={<p />}>
      {spent === undefined ? say.since(time) : say.sinceInAll(time, trial.took(spent))}
    </Text>
  );
}

function AtWork({ run }: Pick<NowProps, 'run'>) {
  const { run: say } = useWords();
  const { now, again } = run;
  const goesOn = now.is === 'at work' || now.is === 'waiting';
  return (
    <>
      {now.is === 'at work' && <Since run={run} />}
      {now.is === 'waiting' && (
        <Text maxWidth="72ch" render={<p />}>
          {say.waitsLong}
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
  run: { out, ofPull },
  trouble,
  environment,
  onEnvironment,
  onAct,
}: NowProps & {
  readonly trouble: Extract<RunState['now'], { is: 'held' }>['trouble'];
}) {
  const words = useWords();
  const { run: say, idea } = words;
  const claude = trouble.why === 'gave up' ? trouble.gaveUp.words.trim() : '';
  // What is ready goes to GitHub without Claude.
  const isMissing = canGoOn(trouble) && !out && environment !== 'ready';
  return (
    <>
      <Text maxWidth="72ch" render={<p role="alert" />}>
        {runTrouble(words, trouble, ofPull)}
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
      {isMissing && (
        <Environment environment={environment} words={say.environment} onAct={onEnvironment} />
      )}
      {out && canGoOn(trouble) && <Send again {...{ out, ofPull, onAct }} />}
      {!isMissing && !out && canGoOn(trouble) && (
        <Stack direction="row" columnGap="m" rowGap="s" wrap>
          <Acts
            act={trouble.why === 'serious' ? say.correct : idea.resume}
            onAct={() => onAct({ act: 'again' })}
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

function Now(props: NowProps) {
  const { run, environment, onEnvironment, onAct } = props;
  const { now, ofPull } = run;
  const words = useWords();
  const { run: say } = words;
  const [problem, setProblem] = useState<Problem>();
  const isDone = (step: 'base' | 'solve') =>
    run.steps.some(({ what, is }) => what === step && is === 'green');
  const isMoved = isDone('base') || isDone('solve');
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
          {ofPull ? say.ofPull.readyText : say.readyText}
        </Text>
      )}
      {now.is === 'ready' && isMoved && !ofPull && (
        <Text maxWidth="72ch" render={<p />}>
          {isDone('solve') ? say.solvedText(run.wasRead) : say.movedText(run.wasRead)}
        </Text>
      )}
      {now.is === 'ready' && run.out && (
        <Stack direction="row">
          <ButtonLink size="s" variant="secondary" href={`#${SEND}`}>
            {say.toSending}
          </ButtonLink>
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
const placeOf = ({ now }: RunState): string => (now.is === 'question' ? now.question.id : now.is);

/** An issue that Claude does: what is happening, and what the person can read, answer and stop. */
export function RunPage(props: RunPageProps) {
  const { run, name, told, onLines, onAct, onBack } = props;
  const { now, ofPull } = run;
  const { run: say, next } = useWords();
  const isStill = STILL.includes(now.is);
  const isDone = DONE.includes(now.is);
  const isSerious = now.is === 'held' && now.trouble.why === 'serious';
  const found = run.review && <Found review={run.review} />;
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
        {now.is !== 'ready' && <Leave run={run} onAct={onAct} />}
        {isDone ? (
          <>
            {words}
            {solved}
            {found}
            {files}
            {run.steps.length > 0 && (
              <Part title={say.howDone}>
                <HowDone run={run} />
              </Part>
            )}
            {now.is === 'ready' && run.out && (
              <ToSend {...{ out: run.out, ofPull, onAct, review: run.review }} />
            )}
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

/** Reads the lines only when the person wants them, and again when the files are others. */
export function RunReader({
  onChanges,
  ...page
}: Omit<RunPageProps, 'told' | 'onLines'> & {
  readonly onChanges: () => Promise<Answer<readonly ChangedFile[]>>;
}) {
  const { files, now, again } = page.run;
  const [asked, setAsked] = useState(0);
  const [told, setTold] = useState<{ readonly of: string; readonly answer: Lines['told'] }>();
  const changes = useRef(onChanges);
  const of = JSON.stringify([files, now.is, again]);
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
  return (
    <RunPage
      {...page}
      told={told?.of === of ? told.answer : undefined}
      onLines={() => {
        setAsked((times) => times + 1);
      }}
    />
  );
}
