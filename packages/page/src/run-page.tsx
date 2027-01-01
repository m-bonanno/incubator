import { canGoOn, type ChangedFile, type Closed, type RunState } from '@monster-oven/core';
import { Button, ButtonLink, Spinner, Stack, Text, Title } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import type { Answer, EnvironmentAct, RunAct } from './ask.ts';
import { nameOf } from './cards.tsx';
import { ChangedFiles, type Lines } from './changed-files.tsx';
import { Environment } from './environment.tsx';
import { Question } from './idea-question.tsx';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { runStepName, runTrouble } from './run-words.ts';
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

type NowProps = Pick<RunPageProps, 'run' | 'environment' | 'onEnvironment' | 'onAct'>;

function AtWork({ run: { now, steps, again }, onAct }: NowProps) {
  const words = useWords();
  const { run: say, trial, idea } = words;
  const step = steps.find(({ is }) => is === 'running');
  const doing = step ? trial.now(runStepName(words, step)) : say.looks;
  return (
    <>
      {now.is !== 'stopping' && (
        <Stack direction="row" columnGap="s" vAlign="safe center">
          {now.is === 'at work' && <Spinner size="s" aria-hidden />}
          <Text maxWidth="72ch" render={<p role="status" />}>
            {now.is === 'waiting' ? say.waitsLong : doing}
          </Text>
        </Stack>
      )}
      {again && <Text render={<p />}>{say.again}</Text>}
      {now.is !== 'stopping' && (
        <>
          <Text size="s" tone="muted" render={<p />}>
            {idea.goesOn}
          </Text>
          <Acts secondary act={trial.stop} onAct={() => onAct({ act: 'stop' })} />
        </>
      )}
    </>
  );
}

function Held({
  trouble,
  environment,
  onEnvironment,
  onAct,
}: Omit<NowProps, 'run'> & {
  readonly trouble: Extract<RunState['now'], { is: 'held' }>['trouble'];
}) {
  const words = useWords();
  const { run: say, idea } = words;
  const claude = trouble.why === 'gave up' ? trouble.gaveUp.words.trim() : '';
  const isMissing = canGoOn(trouble) && environment !== 'ready';
  return (
    <>
      <Text maxWidth="72ch" render={<p role="alert" />}>
        {runTrouble(words, trouble)}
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
      {!isMissing && canGoOn(trouble) && (
        <Acts act={idea.resume} onAct={() => onAct({ act: 'again' })} />
      )}
    </>
  );
}

function Now(props: NowProps) {
  const { run, environment, onEnvironment, onAct } = props;
  const { now } = run;
  const words = useWords();
  const { run: say } = words;
  const [problem, setProblem] = useState<Problem>();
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
          onAnswer={async (text) => {
            setProblem(await onAct({ act: 'answer', question: question.id, text }));
          }}
        />
      </Stack>
    );
  }
  return (
    <Step title={say.is[now.is]}>
      {now.is === 'held' && <Held {...props} trouble={now.trouble} />}
      {now.is === 'ready' &&
        [say.readyText, say.readyNext].map((line) => (
          <Text key={line} maxWidth="72ch" render={<p />}>
            {line}
          </Text>
        ))}
      {now.is !== 'held' && now.is !== 'ready' && <AtWork {...props} />}
    </Step>
  );
}

/** Changes when it goes on to something else, and what was said of the one before goes away. */
const placeOf = ({ now }: RunState): string => (now.is === 'question' ? now.question.id : now.is);

/** The issue that Claude does: what is happening, and what the person can read, answer and stop. */
export function RunPage(props: RunPageProps) {
  const { run, name, told, onLines, onAct, onBack } = props;
  const words = useWords();
  const { run: say, next } = words;
  const [throwing, setThrowing] = useState(false);
  const isStill = ['held', 'question', 'ready'].includes(run.now.is);
  return (
    <WholePage
      title={visible(run.title)}
      sentence={say.sentence(nameOf(name, run.number))}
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
            text={say.throwAwayText}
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
                  isCheck={step.what === 'before' || step.what === 'after'}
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
