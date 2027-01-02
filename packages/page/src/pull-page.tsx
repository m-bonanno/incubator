import {
  isSameIssue,
  type Closed,
  type MergeState,
  type MergeTrouble,
  type PullLook,
  type RepositoryState,
  type Updated,
  type Way,
} from '@monster-oven/core';
import { Button, ButtonLink, Chip, Disclosure, Stack, Surface, Text, Title } from '@viraui/react';
import { Lock } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Answer, EnvironmentAct } from './ask.ts';
import { pullLine, pullName } from './cards.tsx';
import { Environment } from './environment.tsx';
import { howOf } from './glance.ts';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { stateWords } from './open-words.ts';
import { ReleasePage } from './release-page.tsx';
import { forAllOf, lastFailed, otherMerge, shortOf } from './releases.ts';
import { Part, Said, SolvedWords } from './review-found.tsx';
import { HowChip } from './signs.tsx';
import { stopOf, type Solving, type Stop } from './stop-words.ts';
import { Acts } from './trial-page.tsx';
import { WholePage } from './whole-page.tsx';
import { fileOf, problem as wordsOf, type Problem } from './words.ts';
import { Written } from './written.tsx';

/** As GitHub's own button calls them. */
const WAYS = {
  squash: 'Squash and merge',
  merge: 'Create a merge commit',
  rebase: 'Rebase and merge',
} as const satisfies Readonly<Record<Way, string>>;

export interface PullPageProps {
  readonly repository: RepositoryState;
  /** Of its repository. */
  readonly name: string;
  readonly number: number;
  /** Undefined while it is read. */
  readonly told: Answer<PullLook> | undefined;
  /** Why the yes that was given here merged nothing. */
  readonly trouble?: MergeTrouble | undefined;
  /** Another one that is being merged now. */
  readonly other?: string | undefined;
  /** What can be done of its conflict, when it is in one. */
  readonly solving: Solving;
  readonly environment: Closed;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  /** Undefined when Claude begins. `account`: that the page has shown. */
  readonly onSolve: (account: string) => Promise<Problem | undefined>;
  /** Undefined when it was asked for, and the state says so. */
  readonly onMerge: (look: PullLook) => Promise<Problem | undefined>;
  readonly onAgain: () => void;
  readonly onRules: () => void;
  readonly onBack: () => void;
}

/** What the page says at the side: the yes, or why there is none. */
function Panel({ children }: { readonly children: ReactNode }) {
  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l" render={<section />}>
      <Stack rowGap="m">{children}</Stack>
    </Surface>
  );
}

const Line = ({ children }: { readonly children: string }) => (
  <Text size="s" lineHeight="m" render={<p />}>
    {children}
  </Text>
);
const Aside = ({ children }: { readonly children: string }) => (
  <Text size="s" tone="muted" lineHeight="m" maxWidth="72ch" render={<p />}>
    {children}
  </Text>
);

function Contains({ look, had }: { readonly look: PullLook; readonly had: boolean }) {
  const { before: say } = useWords().merge;
  const { pull, toRead, way } = look;
  const { closing, files, changedAt, body } = toRead;
  const closes = closing.map((one) => say.closes(one.number, visible(one.title)));
  return (
    <Stack rowGap="m" render={<section />}>
      <Title size="5" render={<h2 />}>
        {had ? say.hadRead : say.contains}
      </Title>
      <Stack rowGap="s">
        {(closes.length === 0 ? [say.closesNone] : closes).map((line) => (
          <Line key={line}>{line}</Line>
        ))}
        <Line>{say.files(files)}</Line>
        <Line>{say.lastChange(changedAt)}</Line>
        <Aside>{say.git(pull.commit.slice(0, 7), pull.base, way && WAYS[way])}</Aside>
      </Stack>
      <Disclosure defaultOpen={!had}>
        <Disclosure.Trigger radius="m">{say.text}</Disclosure.Trigger>
        <Disclosure.Panel>
          <Stack hPadding="m" vPadding="m">
            {body.trim() === '' ? <Aside>{say.noText}</Aside> : <Written text={body} under={2} />}
          </Stack>
        </Disclosure.Panel>
      </Disclosure>
      <Stack direction="row">
        <ButtonLink
          size="s"
          variant="secondary"
          href={`${pull.url}/files`}
          target="_blank"
          rel="noreferrer"
        >
          {say.seeChanges}
        </ButtonLink>
      </Stack>
    </Stack>
  );
}

/** What the person has not read: it was done after their last yes. */
function UpdatedAfter({
  updated: { at, solved, left },
  base,
}: {
  readonly updated: Updated;
  readonly base: string;
}) {
  const { before: say } = useWords().merge;
  return (
    <>
      <Part title={say.updated}>
        <Line>{say.updatedText(at, base)}</Line>
        {solved.length === 0 && <Line>{say.noneSolved}</Line>}
      </Part>
      {solved.length > 0 && <SolvedWords solved={solved} />}
      {left.length > 0 && (
        <Part title={say.left}>
          {left.map((one, at) => (
            <Said key={String(at)}>{one}</Said>
          ))}
        </Part>
      )}
    </>
  );
}

const CHECKS = { passed: 'green', skipped: 'secondary', notPassed: 'red' } as const;

/** What is known of each: of one that is red GitHub tells only which did not pass. */
function Checks({ look }: { readonly look: PullLook }) {
  const words = useWords();
  const { before: say, card } = words.merge;
  const { pull, required, round } = look;
  const { state } = pull;
  const skipped = state?.is === 'green' ? state.skipped : [];
  const failed = state?.is === 'red' ? state.failed.map(({ name }) => name) : [];
  const many = required.length;
  const { label, why } = state
    ? stateWords(words.pull, state)
    : { label: words.pull.otherBranch, why: undefined };
  const isOf = (name: string): keyof typeof CHECKS | undefined => {
    if (failed.includes(name)) return 'notPassed';
    if (skipped.includes(name)) return 'skipped';
    return state?.is === 'green' ? 'passed' : undefined;
  };
  const line = () => {
    if (state?.is === 'no required check') return say.noCheck;
    if (state?.is === 'green') {
      return skipped.length === 0 ? say.allPassed(many) : say.somePassed(many, skipped.length);
    }
    if (failed.length > 0) return say.someFailed(many, failed.join(', '));
    return why === undefined ? say.required(many) : `${say.required(many)}. ${why}`;
  };
  return (
    <>
      <Stack rowGap="m" render={<section />}>
        <Title size="5" render={<h2 />}>
          {say.checks}
        </Title>
        <Stack direction="row" columnGap="s" rowGap="s" vAlign="safe center" wrap>
          <HowChip how={howOf(state)}>{label}</HowChip>
          {round && !pull.mine && <Chip variant="outline">{card.noApproval}</Chip>}
          <Line>{line()}</Line>
        </Stack>
        {many > 0 && (
          <Disclosure>
            <Disclosure.Trigger radius="m">{say.seeChecks(many)}</Disclosure.Trigger>
            <Disclosure.Panel>
              <Stack rowGap="s" hPadding="m" vPadding="m" render={<ul />}>
                {required.map((name) => {
                  const is = isOf(name);
                  return (
                    <Stack
                      key={name}
                      direction="row"
                      columnGap="m"
                      hAlign="space-between"
                      vAlign="safe center"
                      wrap
                      render={<li />}
                    >
                      <Text size="s">{visible(name)}</Text>
                      {is && <Chip variant={CHECKS[is]}>{say[is]}</Chip>}
                    </Stack>
                  );
                })}
              </Stack>
            </Disclosure.Panel>
          </Disclosure>
        )}
      </Stack>
      <Stack rowGap="m" render={<section />}>
        <Title size="5" render={<h2 />}>
          {skipped.length > 0 ? say.notTried : say.toKnow}
        </Title>
        {skipped.length > 0 && (
          <Text size="s" weight="semibold" lineHeight="m" maxWidth="72ch" render={<p />}>
            {say.wereSkipped(skipped.length, skipped.map(visible).join(', '))}
          </Text>
        )}
        <Aside>{say.onlyChecks}</Aside>
      </Stack>
    </>
  );
}

function outWords(
  say: ReturnType<typeof useWords>['merge']['out'],
  { comesOut }: PullLook,
  repository: RepositoryState,
  name: string,
): { readonly title: string; readonly lines: readonly string[]; readonly isUsual: boolean } {
  const { versions = {} } = repository;
  const all = versions.all && shortOf(versions.all.name);
  const beta = versions.beta && shortOf(versions.beta.name);
  const { release } = repository.profile.choices;
  switch (comesOut) {
    case 'beta':
      return {
        title: say.beta,
        lines: [say.betaFor(forAllOf(repository)), say.byGitHub(beta)],
        isUsual: true,
      };
    case 'version':
      return {
        title: say.version,
        lines: [say.versionFor(name, all), say.byGitHub(undefined)],
        isUsual: true,
      };
    case 'nothing':
      return { title: say.nothing, lines: [say.nothingFor(beta ?? all)], isUsual: true };
    case 'not known': {
      const file = release.how === 'by itself' ? fileOf({ path: release.workflow }) : '';
      return { title: say.notKnown, lines: [say.notKnownFor(name, file)], isUsual: false };
    }
    case 'by hand':
      return { title: say.byHand, lines: [say.byHandFor(name)], isUsual: false };
    case 'never':
      return { title: say.never, lines: [say.neverFor(name)], isUsual: false };
  }
}

function Approval({ mine, name }: { readonly mine: boolean; readonly name: string }) {
  const { out: say } = useWords().merge;
  return (
    <Surface color={2} radius="m" hPadding="m" vPadding="m">
      <Stack rowGap="s">
        <Stack direction="row" columnGap="s" vAlign="start">
          {!mine && <Lock size={16} aria-hidden="true" />}
          <Text size="s" weight="semibold" lineHeight="m">
            {mine ? say.yourYes : say.missing}
          </Text>
        </Stack>
        <Line>{mine ? say.yourYesText : say.missingText(name)}</Line>
      </Stack>
    </Surface>
  );
}

function Yes({
  look,
  repository,
  name,
  onMerge,
}: Pick<PullPageProps, 'repository' | 'name' | 'onMerge'> & { readonly look: PullLook }) {
  const words = useWords();
  const { out: say } = words.merge;
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);
  const { title, lines, isUsual } = outWords(say, look, repository, name);
  const { round, comesOut, pull, account } = look;
  const failed = repository.profile.choices.release.how === 'by itself' && lastFailed(repository);
  const toAll = comesOut === 'version' ? say.mergeForAll : say.merge;

  async function merge() {
    setSending(true);
    setProblem(await onMerge(look));
    setSending(false);
  }

  return (
    <Panel>
      <Title size="4" render={<h2 />}>
        {title}
      </Title>
      {lines.map((line) => (
        <Line key={line}>{line}</Line>
      ))}
      {failed && (
        <>
          <Line>
            {failed.release.version ? say.lastHalf(name) : say.lastFailed(name, failed.number)}
          </Line>
          <Stack direction="row">
            <ButtonLink
              size="s"
              variant="secondary"
              href={failed.release.url}
              target="_blank"
              rel="noreferrer"
            >
              {say.seeFailed}
            </ButtonLink>
          </Stack>
        </>
      )}
      {isUsual && <Aside>{say.usually(name)}</Aside>}
      {round && <Approval mine={pull.mine ?? false} name={name} />}
      <Text size="s" weight="semibold" lineHeight="m" render={<p />}>
        {say.noUndo}
      </Text>
      {problem && <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>}
      <Stack direction="row">
        <Button
          variant={round && !pull.mine ? 'secondary' : 'primary'}
          loading={sending}
          onClick={() => void merge()}
        >
          {round ? say.mergeWithout : toAll}
        </Button>
      </Stack>
      <Aside>{`${say.onlyThis} ${say.by(account)}`}</Aside>
    </Panel>
  );
}

/** The press that has Claude solve it, or what is missing first. */
function Solve({
  label,
  environment,
  onEnvironment,
  onSolve,
}: Pick<PullPageProps, 'environment' | 'onEnvironment'> & {
  readonly label: string;
  readonly onSolve: () => Promise<Problem | undefined>;
}) {
  const { run } = useWords();
  if (environment === 'ready') return <Acts act={label} onAct={onSolve} />;
  return <Environment environment={environment} words={run.environment} onAct={onEnvironment} />;
}

function Stopped({
  stop: { title, lines, button, link },
  isMerged = false,
  solve,
  onAgain,
  onRules,
}: Pick<PullPageProps, 'onAgain' | 'onRules'> & {
  readonly stop: Stop;
  readonly solve?: (label: string) => ReactNode;
  readonly isMerged?: boolean;
}) {
  const { stop: say } = useWords().merge;
  return (
    <Panel>
      <Stack direction="row" columnGap="s" vAlign="safe center" render={<div role="alert" />}>
        <span aria-hidden="true">
          <Lock size={20} />
        </span>
        <Title size="4" render={<h2 />}>
          {title}
        </Title>
      </Stack>
      {!isMerged && (
        <Text size="s" weight="semibold" lineHeight="m" render={<p />}>
          {say.nothing}
        </Text>
      )}
      {lines.map((line) => (
        <Line key={line}>{visible(line)}</Line>
      ))}
      {button?.does === 'solve' && solve?.(button.label)}
      {button?.does !== 'solve' && (button ?? link) && (
        <Stack direction="row" columnGap="s" rowGap="s" wrap>
          {button && (
            <Button onClick={button.does === 'rules' ? onRules : onAgain}>{button.label}</Button>
          )}
          {link && (
            <ButtonLink
              variant={button ? 'secondary' : 'primary'}
              href={link.href}
              target="_blank"
              rel="noreferrer"
            >
              {link.label}
            </ButtonLink>
          )}
        </Stack>
      )}
    </Panel>
  );
}

/** A pull request as it is now, to be read before the yes: and why there is none to give. */
export function PullPage(props: PullPageProps) {
  const { repository, name, number, told, trouble, other, onAgain, onRules, onBack } = props;
  const { solving, environment, onEnvironment, onSolve } = props;
  const words = useWords();
  const { merge: say, page } = words;
  const listed = repository.open?.pulls.list.find((one) => one.number === number);
  const look = told && 'value' in told ? told.value : undefined;
  const problem = told && 'problem' in told ? told.problem : undefined;
  const pull = look?.pull ?? listed;
  const url = pull?.url ?? `https://github.com/${repository.name}/pull/${String(number)}`;
  const why = trouble ?? (look?.whyNot === undefined ? undefined : { why: look.whyNot });
  const stop =
    why &&
    stopOf(words, why, {
      ...{ url, repository: name, base: pull?.base ?? repository.profile.choices.base },
      pull: trouble ? listed : look?.pull,
      ...{ solving, account: look?.account },
    });
  const wait = other !== undefined && {
    title: say.stop.oneAtATime,
    lines: [say.stop.oneText(other)],
  };

  function beside() {
    if (stop) {
      const isMerged = why.why === 'merged already';
      return (
        <Stopped
          {...{ stop, isMerged, onAgain, onRules }}
          solve={(label) =>
            look && (
              <Solve
                {...{ label, environment, onEnvironment }}
                onSolve={() => onSolve(look.account)}
              />
            )
          }
        />
      );
    }
    if (!look) return undefined;
    if (wait) return <Stopped stop={wait} isMerged onAgain={onAgain} onRules={onRules} />;
    return <Yes key={look.pull.commit} {...props} look={look} />;
  }

  return (
    <WholePage
      title={visible(pull?.title ?? pullName(number))}
      sentence={pull ? pullLine(words, name, pull) : `${name}, ${pullName(number)}`}
      actions={
        <ButtonLink variant="secondary" href={url} target="_blank" rel="noreferrer">
          {say.seeGitHub}
        </ButtonLink>
      }
      beside={beside()}
      onBack={onBack}
    >
      {!told && <Text render={<p role="status" />}>{say.before.reading}</Text>}
      {problem && (
        <Stack rowGap="m" hAlign="start">
          <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>
          <Button onClick={onAgain}>{page.again}</Button>
        </Stack>
      )}
      {look && (
        <Stack rowGap="l">
          {look.updated && <UpdatedAfter updated={look.updated} base={look.pull.base} />}
          <Contains look={look} had={trouble !== undefined} />
          <Checks look={look} />
        </Stack>
      )}
    </WholePage>
  );
}

/** Reads it when it is opened, and goes on to its release after the yes. */
export function PullReader({
  repository,
  name,
  names,
  number,
  merges,
  onLook,
  onIdea,
  ...page
}: Omit<PullPageProps, 'told' | 'trouble' | 'other' | 'onAgain'> & {
  readonly names: ReadonlyMap<number, string>;
  readonly merges: readonly MergeState[];
  readonly onLook: () => Promise<Answer<PullLook>>;
  readonly onIdea: (text: string) => void;
}) {
  const [told, setTold] = useState<Answer<PullLook>>();
  // Only what answers a yes that was given here: another reason is from before this reading.
  const [asked, setAsked] = useState(false);
  const look = useRef(onLook);
  const own = { repository: repository.id, number };
  const merge = merges.find((one) => isSameIssue(one, own));
  const other = otherMerge(merges, own);
  const merged = repository.merged?.find((one) => one.number === number);
  const isOver = merged !== undefined || merge?.is === 'merging' || merge?.is === 'merged';
  const isBusy = other !== undefined;

  async function read() {
    setTold(await look.current());
  }
  useEffect(() => {
    // Again when another one is over: meanwhile the base has moved.
    if (!isOver) void read();
  }, [isBusy]);

  if (isOver) {
    const pull =
      merged ??
      repository.open?.pulls.list.find((one) => one.number === number) ??
      (told && 'value' in told ? told.value.pull : undefined);
    if (pull) {
      return (
        <ReleasePage {...{ repository, name, pull, merged, merge, onIdea }} onBack={page.onBack} />
      );
    }
  }
  return (
    <PullPage
      {...page}
      {...{ repository, name, number, told }}
      trouble={asked && merge?.is === 'not merged' ? merge.trouble : undefined}
      other={
        other &&
        `${names.size > 1 ? `${names.get(other.repository) ?? ''}, ` : ''}${pullName(other.number)}`
      }
      onMerge={async (what) => {
        const problem = await page.onMerge(what);
        if (!problem) setAsked(true);
        return problem;
      }}
      onAgain={() => {
        setAsked(false);
        setTold(undefined);
        void read();
      }}
    />
  );
}
