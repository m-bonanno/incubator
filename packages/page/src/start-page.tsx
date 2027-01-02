import type { Closed, NextIssue, RunState, StartFrom, WhyNotStart } from '@monster-oven/core';
import { Button, ButtonLink, Stack, Text, Title } from '@viraui/react';
import { useState } from 'react';
import type { EnvironmentAct } from './ask.ts';
import { nameOf } from './cards.tsx';
import { Environment } from './environment.tsx';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { closedByWords } from './open-words.ts';
import { Step } from './step.tsx';
import { Sure } from './sure.tsx';
import { Acts } from './trial-page.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** With these the way on is the page of the checks. */
const OF_CHECKS: ReadonlySet<WhyNotStart> = new Set(['no checks', 'no test', 'already trying']);

/** And with these it is the profile. */
const OF_PROFILE: ReadonlySet<WhyNotStart> = new Set(['no names', 'to confirm']);

/** Nothing starts until the person has read it once more. */
export const TO_READ_AGAIN: ReadonlySet<Problem['kind']> = new Set([
  // The place that they chose is not there any more, and it is chosen where the issue is read.
  'other order',
  'has pull',
  'text changed',
  'read again',
]);

const PARTS = ['before', 'test', 'change', 'review', 'text'] as const;

/** What Claude can reach, and, once it is at work, what is left after. */
export function Limits({
  of = ['reach', 'stays'],
}: {
  readonly of?: readonly ('reach' | 'stays')[];
}) {
  const { run } = useWords();
  return (
    <Stack rowGap="l">
      {of.map((one) => (
        <Stack key={one} rowGap="s">
          <Title size="6" render={<h2 />}>
            {run[one]}
          </Title>
          <Text size="s" render={<p />}>
            {run[`${one}Text`]}
          </Text>
        </Stack>
      ))}
    </Stack>
  );
}

export interface StartPageProps {
  readonly issue: NextIssue;
  /** Of its repository. */
  readonly name: string;
  /** Whether it still waits: its text can have changed. */
  readonly isNext: boolean;
  /** The person has just read it: with their yes it is marked, and then it starts. */
  readonly isRead?: boolean;
  readonly whyNot: WhyNotStart | undefined;
  /** The open PRs that close it already. One that still waits is wanted all the same. */
  readonly closedBy: readonly number[];
  readonly environment: Closed;
  /** What was done for it before it was stopped. */
  readonly there: RunState | undefined;
  /** Undefined when it started. `from` only when there is work already. */
  readonly onBegin: (from?: StartFrom) => Promise<Problem | undefined>;
  /** Where it can be put back. */
  readonly onRead: () => void;
  readonly onChecks: () => void;
  readonly onProfile: () => void;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  readonly onBack: () => void;
}

/** What starting an issue does, before the button that does it. */
export function StartPage(props: StartPageProps) {
  const { issue, name, whyNot, environment, there, onBegin, onEnvironment } = props;
  const words = useWords();
  const { run: say, next } = words;
  const [problem, setProblem] = useState<Problem>();
  const [asking, setAsking] = useState(false);
  const begin = async (from?: StartFrom) => {
    setProblem(undefined);
    setProblem(await onBegin(from));
    return undefined;
  };
  const { cannot, onGitHub } = there?.now.is === 'stopped' ? there.now : {};
  const fromZero = (
    <Button
      variant="secondary"
      onClick={() => {
        setAsking(true);
      }}
    >
      {say.fromZero}
    </Button>
  );
  const closed = closedByWords(words, props.closedBy);
  const isOld = problem !== undefined && TO_READ_AGAIN.has(problem.kind);
  const isNext = (props.isNext || props.isRead === true) && !isOld;
  const canBegin = isNext && whyNot === undefined && onGitHub !== 'asked';
  return (
    <WholePage
      title={visible(issue.title)}
      sentence={say.startSentence(nameOf(name, issue.number))}
      beside={<Limits of={['reach']} />}
      actions={
        <ButtonLink variant="secondary" href={issue.url} target="_blank" rel="noreferrer">
          {next.onGitHub}
        </ButtonLink>
      }
      onBack={props.onBack}
    >
      <Step title={there ? say.there : say.happens}>
        {there ? (
          [
            there.isOld ? say.thereNotKnown : say.thereText(there.files.length),
            ...(cannot ? [say.cannot[cannot]] : []),
            ...(onGitHub ? [say.stoppedOnGitHub[onGitHub]] : []),
          ].map((line) => (
            <Text key={line} maxWidth="72ch" render={<p />}>
              {line}
            </Text>
          ))
        ) : (
          <Stack rowGap="m" maxWidth="72ch" hPadding={[0, 0]} vPadding={[0, 'm']} render={<ol />}>
            {PARTS.map((part) => (
              <Stack key={part} rowGap="s" render={<li />}>
                <Text weight="semibold" render={<h3 />}>
                  {say.parts[part]}
                </Text>
                <Text tone="muted" render={<p />}>
                  {say.partsText[part]}
                </Text>
              </Stack>
            ))}
          </Stack>
        )}
        {closed !== undefined && (
          <Text maxWidth="72ch" render={<p role="status" />}>
            {closed}.
          </Text>
        )}
        {problem && (
          <Text maxWidth="72ch" render={<p role="alert" />}>
            {wordsOf(words, problem)}
          </Text>
        )}
        {!isNext && !problem && <Text render={<p role="status" />}>{say.gone}</Text>}
        {(isOld || (!isNext && closed !== undefined)) && (
          <Stack hAlign="start">
            <Button onClick={props.onRead}>{say.readAgain}</Button>
          </Stack>
        )}
        {isNext && whyNot === 'not ready' && (
          <Environment environment={environment} words={say.environment} onAct={onEnvironment} />
        )}
        {isNext && whyNot !== undefined && whyNot !== 'not ready' && (
          <Stack rowGap="m" hAlign="start">
            <Text maxWidth="72ch" render={<p role="status" />}>
              {wordsOf(words, { kind: whyNot })}
            </Text>
            {OF_CHECKS.has(whyNot) && <Button onClick={props.onChecks}>{say.toChecks}</Button>}
            {OF_PROFILE.has(whyNot) && <Button onClick={props.onProfile}>{say.toProfile}</Button>}
          </Stack>
        )}
        {canBegin && !there && <Acts act={say.begin} onAct={() => begin()} />}
        {canBegin && there && !cannot && (
          <Acts act={say.fromThere} onAct={() => begin('there')}>
            {fromZero}
          </Acts>
        )}
        {canBegin && cannot && <Stack hAlign="start">{fromZero}</Stack>}
        {canBegin && (
          <Text size="s" tone="muted" render={<p />}>
            {say.uses}
          </Text>
        )}
        <Sure
          title={say.fromZeroTitle}
          text={say.fromZeroText}
          act={say.fromZeroAct}
          open={asking && canBegin}
          onOpen={setAsking}
          onAct={() => onBegin('zero')}
        />
      </Step>
    </WholePage>
  );
}
