import { Field } from '@base-ui/react/field';
import {
  resultOf,
  type Closed,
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
  Spinner,
  Stack,
  Surface,
  Text,
  Title,
} from '@viraui/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Answer, EnvironmentAct } from './ask.ts';
import { Environment } from './environment.tsx';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Step } from './step.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** Undefined when it was done. */
type Act = () => Promise<Problem | undefined>;

export interface TrialPageProps {
  readonly repository: Pick<RepositoryState, 'id' | 'ownChecks'>;
  readonly name: string;
  /** Of any repository. */
  readonly trial: Trial | undefined;
  readonly environment: Closed;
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
  Record<Exclude<TrialStep['is'], 'running'>, 'green' | 'red' | 'yellow' | 'outline'>
> = {
  waiting: 'outline',
  green: 'green',
  red: 'red',
  'too long': 'red',
  stopped: 'yellow',
  unclear: 'yellow',
  'not run': 'outline',
};

export const stepName = ({ trial }: Words, { what, name }: TrialStep): string =>
  what === 'check' ? (name ?? '') : trial[what];

function stepIs({ trial }: Words, isCheck: boolean, is: TrialStep['is']): string {
  if (!isCheck && is === 'green') return trial.done;
  if (!isCheck && is === 'red') return trial.failed;
  return trial.is[is];
}

/** Of a trial, or of an issue at work. */
export function OneStep({
  name,
  isCheck,
  step: { is, ms, printed },
}: {
  readonly name: string;
  readonly isCheck: boolean;
  readonly step: Pick<TrialStep, 'is' | 'ms' | 'printed'>;
}) {
  const words = useWords();
  const { trial: say } = words;
  const how = stepIs(words, isCheck, is);
  const isBad = is === 'red' || is === 'too long' || is === 'unclear';
  return (
    <Surface border="all" color={2} radius="m" hPadding="m" vPadding="m" render={<li />}>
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
            {is === 'running' ? (
              <>
                <Spinner size="s" aria-hidden />
                <Text size="s">{how}</Text>
              </>
            ) : (
              <Chip variant={CHIPS[is]}>{how}</Chip>
            )}
          </Stack>
        </Stack>
        {printed !== undefined && (
          <Disclosure defaultOpen={isBad}>
            <Disclosure.Trigger radius="m">{say.printed}</Disclosure.Trigger>
            <Disclosure.Panel>
              {/* Never HTML: the code of the repository has written it. */}
              <Text
                family="mono"
                size="s"
                whiteSpace="pre-wrap"
                hPadding="m"
                vPadding="m"
                render={<div />}
              >
                {visible(printed)}
              </Text>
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
  onTry,
  onStop,
  onChange,
}: Pick<TrialPageProps, 'onTry' | 'onStop' | 'onChange'> & { readonly trial: Trial }) {
  const words = useWords();
  const { trial: say } = words;
  const { is, steps, trouble, commit, base } = trial;
  const result = resultOf(trial);
  const now = steps.find((step) => step.is === 'running');
  let title = is === 'stopping' ? say.stopping : say.running;
  if (result) title = say.result[result];
  return (
    <Step key={is} title={title}>
      <Text maxWidth="72ch" render={<p role="status" />}>
        {now && say.now(stepName(words, now))}
        {trouble &&
          (trouble.why === 'github' ? wordsOf(words, trouble.failure) : say.trouble[trouble.why])}
        {result && !trouble && commit !== undefined && say.tried(commit.slice(0, 7), base)}
      </Text>
      <Stack rowGap="s" render={<ol />}>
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
      {is === 'over' && (
        <Acts key="again" act={say.again} onAct={onTry}>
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
  environment,
  onTry,
  onChange,
  onEnvironment,
}: Pick<TrialPageProps, 'environment' | 'onTry' | 'onChange' | 'onEnvironment'> & {
  readonly names: readonly string[];
}) {
  const { trial: say } = useWords();
  // The checks have no use for a sign-in to Claude.
  const canRun = ['ready', 'signed out', 'signing in'].includes(environment);
  return (
    <Step title={say.ready}>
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
  const { repository, name, trial, view, onBack } = props;
  const { ownChecks = [] } = repository;
  const own = trial?.repository === repository.id ? trial : undefined;
  let shown: ReactNode;
  if (own && (own.is !== 'over' || view === undefined)) shown = <Run {...props} trial={own} />;
  else if (view === 'choice' || ownChecks.length === 0) shown = <ToChoose {...props} />;
  else shown = <Ready {...props} names={ownChecks} />;
  return (
    <WholePage
      title={say.title(name)}
      sentence={say.sentence}
      beside={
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
