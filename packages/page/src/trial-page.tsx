import { Field } from '@base-ui/react/field';
import {
  resultOf,
  type Closed,
  type CutTrial,
  type OwnChecks,
  type RepositoryState,
  type Trial,
  type TrialStep,
} from '@monster-oven/core';
import {
  Button,
  Checkbox,
  CheckboxGroup,
  Chip,
  Disclosure,
  Fieldset,
  Stack,
  Surface,
  Text,
  Title,
} from '@viraui/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Answer, EnvironmentAct } from './ask.ts';
import { Environment } from './environment.tsx';
import type { Words } from './languages/english.ts';
import { upperFirst } from './languages/formats.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Step } from './step.tsx';
import { stepName, trialNow, trialTitle, whenOf } from './trial-words.ts';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** Undefined when it was done. */
type Act = () => Promise<Problem | undefined>;

export interface TrialPageProps {
  readonly repository: Pick<RepositoryState, 'id' | 'ownChecks'>;
  readonly name: string;
  /** Of any repository. */
  readonly trial: Trial | undefined;
  /** Of any repository too. */
  readonly cut?: CutTrial | undefined;
  readonly environment: Closed;
  /** The person came from an issue, and goes back to it. */
  readonly ofIssue?: boolean;
  /** What the person asked to see: otherwise it is the trial, or what comes before it. */
  readonly view?: 'choice' | 'ready' | undefined;
  /** Undefined while they are read. */
  readonly told: Answer<OwnChecks> | undefined;
  readonly onLook: () => void;
  readonly onConfirm: (names: readonly string[]) => Promise<Problem | undefined>;
  readonly onTry: Act;
  readonly onStop: Act;
  readonly onChange: () => void;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  readonly onBack: () => void;
}

/** The act of a view, what it was refused for, and the other way on. */
export function Acts({
  act,
  onAct,
  secondary = false,
  disabled = false,
  children,
}: {
  readonly act: string;
  readonly onAct: Act;
  readonly secondary?: boolean;
  readonly disabled?: boolean;
  readonly children?: ReactNode;
}) {
  const words = useWords();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  async function send() {
    setSending(true);
    setProblem(await onAct());
    setSending(false);
  }
  return (
    <Stack rowGap="m">
      {problem && <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>}
      <Stack direction="row" columnGap="m" rowGap="s" wrap>
        <Button
          variant={secondary ? 'secondary' : 'primary'}
          loading={sending}
          disabled={disabled}
          onClick={() => void send()}
        >
          {act}
        </Button>
        {children}
      </Stack>
    </Stack>
  );
}

function Choice({
  own,
  confirmed,
  onConfirm,
}: Pick<TrialPageProps, 'onConfirm'> & {
  readonly own: Extract<OwnChecks, { is: 'there' }>;
  readonly confirmed: readonly string[] | undefined;
}) {
  const { trial: say } = useWords();
  const names = own.scripts.map(({ name }) => name);
  const [picked, setPicked] = useState(
    (confirmed ?? own.supposed).filter((name) => names.includes(name)),
  );
  if (names.length === 0) return <Text render={<p />}>{say.noScripts}</Text>;
  return (
    <Step title={say.choose}>
      <Text maxWidth="72ch" render={<p />}>
        {confirmed ? say.chooseAgain : say.chooseText}
      </Text>
      <Field.Root>
        <Fieldset
          label={say.chooseLabel}
          render={<CheckboxGroup value={picked} onValueChange={setPicked} />}
        >
          {own.scripts.map(({ name, runs }) => (
            <Checkbox
              key={name}
              vPadding="s"
              value={name}
              label={name}
              description={visible(runs)}
            />
          ))}
        </Fieldset>
      </Field.Root>
      {picked.length === 0 && (
        <Text size="s" tone="muted" render={<p role="status" />}>
          {say.chooseNone}
        </Text>
      )}
      <Acts
        act={say.confirm}
        disabled={picked.length === 0}
        onAct={() => onConfirm(names.filter((name) => picked.includes(name)))}
      />
    </Step>
  );
}

function ToChoose({ repository, told, onLook, onConfirm }: TrialPageProps) {
  const words = useWords();
  const { trial: say, page } = words;
  if (!told) return <Text render={<p role="status" />}>{say.reading}</Text>;
  if ('problem' in told) {
    return (
      <Stack rowGap="m" hAlign="start">
        <Text render={<p role="alert" />}>{wordsOf(words, told.problem)}</Text>
        <Button onClick={onLook}>{page.again}</Button>
      </Stack>
    );
  }
  const own = told.value;
  if (own.is !== 'there') {
    return (
      <Text maxWidth="72ch" render={<p role="status" />}>
        {say.cannot[own.is]}
      </Text>
    );
  }
  return <Choice own={own} confirmed={repository.ownChecks} onConfirm={onConfirm} />;
}

const CHIPS: Readonly<
  Record<TrialStep['is'], 'green' | 'red' | 'yellow' | 'outline' | 'secondary'>
> = {
  waiting: 'outline',
  running: 'secondary',
  green: 'green',
  red: 'red',
  'too long': 'red',
  stopped: 'yellow',
  unclear: 'yellow',
  'not run': 'outline',
};

function stepIs({ trial }: Words, isCheck: boolean, is: TrialStep['is']): string {
  if (!isCheck && is === 'green') return trial.done;
  if (!isCheck && is === 'red') return trial.failed;
  return trial.is[is];
}

/** It opens at its end, where the reason is. */
function Printed({ printed }: { readonly printed: string }) {
  const { trial: say } = useWords();
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, []);
  return (
    <Surface
      ref={box}
      overflow="auto"
      hPadding="m"
      vPadding="m"
      className="printed"
      render={<div role="group" aria-label={say.printed} tabIndex={0} />}
    >
      {/* Never HTML: the code of the repository has written it. */}
      <Text family="mono" size="s" whiteSpace="pre-wrap" render={<div />}>
        {visible(printed)}
      </Text>
    </Surface>
  );
}

/** Of a trial, or of an issue at work. */
export function OneStep({
  name,
  isCheck,
  step: { is, ms, printed },
  how,
}: {
  readonly name: string;
  readonly isCheck: boolean;
  /** In place of the word that its state has. */
  readonly how?: string;
  readonly step: Pick<TrialStep, 'is' | 'ms' | 'printed'>;
}) {
  const words = useWords();
  const { trial: say } = words;
  const isBad = is === 'red' || is === 'too long' || is === 'unclear';
  return (
    <Surface
      border="all"
      color={2}
      radius="m"
      hPadding="m"
      vPadding="m"
      // The number of its place would be outside the box, and the order is seen.
      render={<Stack render={<li />} />}
    >
      <Stack rowGap="m">
        <Stack
          direction="row"
          columnGap="m"
          rowGap="s"
          hAlign="space-between"
          vAlign="safe center"
          wrap
        >
          <Text weight="semibold">{name}</Text>
          <Stack direction="row" columnGap="s" vAlign="safe center">
            {ms !== undefined && (
              <Text size="s" tone="muted">
                {say.took(ms)}
              </Text>
            )}
            {/* Nothing that moves: a small animation here took a third of a processor. */}
            <Chip variant={CHIPS[is]}>{how ?? stepIs(words, isCheck, is)}</Chip>
          </Stack>
        </Stack>
        {is === 'red' && isCheck && (
          <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
            {say.maybeClosed}
          </Text>
        )}
        {printed !== undefined && (
          <Disclosure defaultOpen={isBad}>
            <Disclosure.Trigger radius="m">{say.printed}</Disclosure.Trigger>
            <Disclosure.Panel>
              <Printed printed={printed} />
            </Disclosure.Panel>
          </Disclosure>
        )}
        {printed === undefined && isBad && isCheck && (
          <Text size="s" tone="muted" render={<p />}>
            {say.printedNothing}
          </Text>
        )}
      </Stack>
    </Surface>
  );
}

function Run({
  trial,
  ofIssue = false,
  onTry,
  onStop,
  onChange,
  onBack,
}: Pick<TrialPageProps, 'ofIssue' | 'onTry' | 'onStop' | 'onChange' | 'onBack'> & {
  readonly trial: Trial;
}) {
  const words = useWords();
  const { trial: say } = words;
  const { is, steps, trouble, commit, base, at } = trial;
  const on = commit === undefined ? undefined : say.onCommit(commit.slice(0, 7), base);
  const started = on === undefined ? undefined : `${upperFirst(on)}.`;
  const where = resultOf(trial) ? say.tried(whenOf(words, at), on) : started;
  const goesBack = ofIssue && resultOf(trial) === 'green';
  let line = trialNow(words, trial);
  if (trouble) {
    line = trouble.why === 'github' ? wordsOf(words, trouble.failure) : say.trouble[trouble.why];
  }
  return (
    <Step key={is} title={trialTitle(words, trial)}>
      {line !== undefined && (
        <Text maxWidth="72ch" render={<p role="status" />}>
          {line}
        </Text>
      )}
      {where !== undefined && (
        <Text size="s" tone="muted" maxWidth="72ch" render={<p role="status" />}>
          {where}
        </Text>
      )}
      <Stack rowGap="s" hPadding={[0, 0]} render={<ol />}>
        {steps.map((step) => (
          <OneStep
            key={`${step.what} ${step.name ?? ''}`}
            name={stepName(words, step)}
            isCheck={step.what === 'check'}
            step={step}
          />
        ))}
      </Stack>
      {is === 'running' && (
        <>
          <Text size="s" tone="muted" render={<p />}>
            {say.goesOn}
          </Text>
          <Acts key="stop" secondary act={say.stop} onAct={onStop} />
        </>
      )}
      {goesBack && (
        <Stack hAlign="start">
          <Button onClick={onBack}>{say.toIssue}</Button>
        </Stack>
      )}
      {is === 'over' && (
        <Acts key="again" secondary={goesBack} act={say.again} onAct={onTry}>
          <Button variant="secondary" onClick={onChange}>
            {say.change}
          </Button>
        </Acts>
      )}
    </Step>
  );
}

function Ready({
  names,
  cut,
  environment,
  onTry,
  onChange,
  onEnvironment,
}: Pick<TrialPageProps, 'environment' | 'onTry' | 'onChange' | 'onEnvironment'> & {
  readonly names: readonly string[];
  /** When the last one began, if the end of the program cut it. */
  readonly cut: number | undefined;
}) {
  const words = useWords();
  const { trial: say } = words;
  // The checks have no use for a sign-in to Claude.
  const canRun = ['ready', 'signed out', 'signing in'].includes(environment);
  return (
    <Step title={say.ready}>
      {cut !== undefined && (
        <Text maxWidth="72ch" render={<p role="status" />}>
          {say.cut(upperFirst(whenOf(words, cut)))}
        </Text>
      )}
      <Text maxWidth="72ch" render={<p />}>
        {say.readyText(names.join(', '))}
      </Text>
      <Environment
        environment={canRun ? 'ready' : environment}
        words={say.environment}
        onAct={onEnvironment}
      />
      <Acts act={say.try} disabled={!canRun} onAct={onTry}>
        <Button variant="secondary" onClick={onChange}>
          {say.change}
        </Button>
      </Acts>
    </Step>
  );
}

/** The checks that a repository has written: which ones run here, and how they go. */
export function TrialPage(props: TrialPageProps) {
  const { trial: say } = useWords();
  const { repository, name, trial, cut, view, told, onBack } = props;
  const { ownChecks = [] } = repository;
  const own = trial?.repository === repository.id ? trial : undefined;
  const isToChoose = !own && (view === 'choice' || ownChecks.length === 0);
  // Of what the checks can reach there is nothing to say when none can run.
  const canRun =
    !isToChoose ||
    !told ||
    'problem' in told ||
    (told.value.is === 'there' && told.value.scripts.length > 0);
  let shown: ReactNode;
  if (own && (own.is !== 'over' || view === undefined)) shown = <Run {...props} trial={own} />;
  else if (view === 'choice' || ownChecks.length === 0) shown = <ToChoose {...props} />;
  else {
    const when = cut?.repository === repository.id ? cut.at : undefined;
    shown = <Ready {...props} names={ownChecks} cut={when} />;
  }
  return (
    <WholePage
      title={say.title(name)}
      sentence={say.sentence}
      beside={
        canRun && (
          <Stack rowGap="l">
            {(['safe', 'stays'] as const).map((one) => (
              <Stack key={one} rowGap="s">
                <Title size="6" render={<h2 />}>
                  {say[one]}
                </Title>
                <Text size="s" render={<p />}>
                  {say[`${one}Text`]}
                </Text>
              </Stack>
            ))}
          </Stack>
        )
      }
      onBack={onBack}
    >
      {shown}
    </WholePage>
  );
}

/** Reads them only when the person has to choose. */
export function TrialReader({
  onLook,
  onConfirm,
  onTry,
  ...page
}: Omit<TrialPageProps, 'view' | 'told' | 'onLook' | 'onChange'> & {
  readonly onLook: () => Promise<Answer<OwnChecks>>;
}) {
  const [view, setView] = useState<TrialPageProps['view']>();
  const [told, setTold] = useState<Answer<OwnChecks>>();
  const look = useRef(onLook);
  const { repository, trial } = page;
  const isToChoose =
    view === 'choice' || (!repository.ownChecks?.length && trial?.repository !== repository.id);
  async function read() {
    setTold(undefined);
    setTold(await look.current());
  }
  useEffect(() => {
    if (isToChoose) void read();
  }, [isToChoose]);
  return (
    <TrialPage
      {...page}
      view={view}
      told={told}
      onLook={() => void read()}
      onConfirm={async (names) => {
        const problem = await onConfirm(names);
        if (!problem) setView('ready');
        return problem;
      }}
      onTry={async () => {
        const problem = await onTry();
        if (!problem) setView(undefined);
        return problem;
      }}
      onChange={() => {
        setView('choice');
      }}
    />
  );
}
