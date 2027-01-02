import { canGoOn, type ChangedFile, type Closed, type RunState } from '@monster-oven/core';
import { Button, ButtonLink, Stack, Text, Title } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import type { Answer, EnvironmentAct, RunAct } from './ask.ts';
import { ChangedFiles, type Lines } from './changed-files.tsx';
import { Environment } from './environment.tsx';
import { Question } from './idea-question.tsx';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Found, PullWords, SolvedWords } from './review-found.tsx';
import { IsOpened, Send, Sending } from './run-out.tsx';
import { runName, runStepName, runTitle, runTrouble } from './run-words.ts';
import { Limits } from './start-page.tsx';
import { Step } from './step.tsx';
import { Sure } from './sure.tsx';
import { Acts, OneStep } from './trial-page.tsx';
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

const WORKS: readonly RunState['now']['is'][] = ['at work', 'waiting', 'pausing', 'stopping'];
/** Those that run a check of the repository. */
const CHECKS: readonly RunState['steps'][number]['what'][] = ['before', 'after', 'last'];

type NowProps = Pick<RunPageProps, 'run' | 'environment' | 'onEnvironment' | 'onAct'>;

function AtWork({ run: { now, steps, again } }: NowProps) {
  const words = useWords();
  const { run: say, trial, idea } = words;
  const step = steps.find(({ is }) => is === 'running');
  const doing = step ? trial.now(runStepName(words, step)) : say.looks;
  const isEnding = now.is === 'pausing' || now.is === 'stopping';
  return (
    <>
      {!isEnding && (
        <Text maxWidth="72ch" render={<p role="status" />}>
          {now.is === 'waiting' ? say.waitsLong : doing}
        </Text>
      )}
      {again && <Text render={<p />}>{say.again}</Text>}
      {!isEnding && (
        <Text size="s" tone="muted" render={<p />}>
          {idea.goesOn}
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
  if (['pausing', 'stopping', 'stopped', 'opened'].includes(now.is)) return undefined;
  if (ofPull && !canPause) return undefined;
  return (
    <Stack rowGap="s">
      <Stack direction="row" columnGap="m" rowGap="s" wrap>
        {canPause && <Acts secondary act={say.pause} onAct={() => onAct({ act: 'pause' })} />}
        {!ofPull && <Acts secondary act={say.stop} onAct={() => onAct({ act: 'stop' })} />}
      </Stack>
      <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
        {ofPull ? say.ofPull.pauseOnly : canPause ? say.pauseOrStop : say.stopOnly}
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
  return (
    <Step title={runTitle(words, run)}>
      {now.is === 'held' && <Held {...props} trouble={now.trouble} />}
      {now.is === 'ready' && (
        <Text maxWidth="72ch" render={<p />}>
          {ofPull ? say.ofPull.readyText : say.readyText}
        </Text>
      )}
      {now.is === 'ready' && isMoved && !ofPull && (
        <Text maxWidth="72ch" render={<p />}>
          {isDone('solve') ? say.solvedText : say.movedText}
        </Text>
      )}
      {now.is === 'ready' && run.out && <Send {...{ out: run.out, ofPull, onAct }} />}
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
      {WORKS.includes(now.is) && <AtWork {...props} />}
    </Step>
  );
}

/** Changes when it goes on to something else, and what was said of the one before goes away. */
const placeOf = ({ now }: RunState): string => (now.is === 'question' ? now.question.id : now.is);

/** An issue that Claude does: what is happening, and what the person can read, answer and stop. */
export function RunPage(props: RunPageProps) {
  const { run, name, told, onLines, onAct, onBack } = props;
  const words = useWords();
  const { run: say, next } = words;
  const [throwing, setThrowing] = useState(false);
  const isStill = STILL.includes(run.now.is);
  return (
    <WholePage
      title={visible(run.title)}
      sentence={say.sentence(runName(name, run))}
      beside={<Limits />}
      actions={
        <Stack direction="row" columnGap="s" rowGap="s" wrap>
          <ButtonLink variant="secondary" href={run.url} target="_blank" rel="noreferrer">
            {next.onGitHub}
          </ButtonLink>
          {isStill && (
            <Button
              variant="secondary"
              onClick={() => {
                setThrowing(true);
              }}
            >
              {say.throwAway}
            </Button>
          )}
          <Sure
            title={say.throwAwayTitle}
            text={
              run.now.is === 'stopped'
                ? say.throwAwayText
                : `${say.throwAwayText} ${run.ofPull ? say.ofPull.thrown : say.andToTriage}`
            }
            act={say.throwAwayAct}
            open={throwing && isStill}
            onOpen={setThrowing}
            onAct={() => onAct({ act: 'throw-away' })}
          />
        </Stack>
      }
      onBack={onBack}
    >
      <Stack rowGap="xl">
        <Now key={placeOf(run)} {...props} />
        <Leave run={run} onAct={onAct} />
        {isStill && run.isOld && (
          <Text maxWidth="72ch" render={<p />}>
            {say.filesOld}
          </Text>
        )}
        {run.solved && <SolvedWords solved={run.solved} />}
        {run.review && <Found review={run.review} />}
        {run.pull && !run.ofPull && <PullWords pull={run.pull} />}
        <ChangedFiles files={run.files} told={told} onLines={onLines} />
        {run.steps.length > 0 && (
          <Stack rowGap="m" render={<section aria-label={say.steps} />}>
            <Title size="5" render={<h2 />}>
              {say.steps}
            </Title>
            <Stack rowGap="s" render={<ol />}>
              {run.steps.map((step) => (
                <OneStep
                  key={`${step.what} ${step.name ?? ''}`}
                  name={runStepName(words, step)}
                  isCheck={CHECKS.includes(step.what)}
                  {...(step.is === 'not run' ? { how: say.notNeeded } : {})}
                  step={step}
                />
              ))}
            </Stack>
          </Stack>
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
