import {
  isSameIssue,
  type IssueRef,
  type OpenPull,
  type RepositoryState,
  type RunState,
} from '@monster-oven/core';
import { Button, ButtonLink, Stack, Surface, Text, Title } from '@viraui/react';
import { ArrowDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { MOST, Rest } from './card-list.tsx';
import { nameOf, pullName, pullSaid } from './cards.tsx';
import { Diamond } from './drawn.tsx';
import { isAtYourOk, lookOfPull, type Glance, type How, type Yours } from './glance.ts';
import { ideaName, lineOfIdea, troubleOf } from './idea-words.ts';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { mergedWords } from './merged-card.tsx';
import { visible } from './next-order.ts';
import { brief } from './open-words.ts';
import { runLine, runState } from './run-words.ts';
import { Chips, HowChip } from './signs.tsx';
import { placeOf } from './stations.ts';
import { trialNow } from './trial-words.ts';

export interface YourTurnProps {
  readonly glance: Glance;
  /** When more than one repository is shown. */
  readonly names: ReadonlyMap<number, string> | undefined;
  /** One that was taken off is not: what is left of it still has to say whose it is. */
  readonly isListed: (repository: number) => boolean;
  /** At an issue or an idea, also of a repository that is not shown. */
  readonly isClaudeAtWork: boolean;
  /** Of all, also of those that are not shown. */
  readonly nameOfTrial: string;
  readonly wide: boolean;
  /** Whether there is an issue to read, when Claude does nothing. */
  readonly canStart: boolean;
  /** The one that the person comes back from: the focus goes to its button. */
  readonly focused: {
    readonly run?: IssueRef | undefined;
    readonly pull?: IssueRef | undefined;
    readonly trial?: boolean;
  };
  readonly onRun: (run: RunState) => void;
  readonly onPull: (pull: IssueRef) => void;
  readonly onIdea: (id: string) => void;
  readonly onRules: (repository: RepositoryState) => void;
  readonly onTrial: () => void;
}

interface Item {
  readonly key: string;
  readonly how: How;
  /** Not there when the title says it already. */
  readonly label?: string;
  readonly title: string;
  readonly why?: string | undefined;
  /** Which one it is, and where its card is. */
  readonly line: string;
  readonly act: string;
  /** For who hears the button alone. */
  readonly actOf: string;
  /** What can only be done on GitHub. */
  readonly href?: string;
  readonly onAct?: () => void;
  readonly focused?: boolean;
}

const A_QUESTION = 400;
const NAMES = 3;

function failedText({ glance: say }: Words, { state }: OpenPull): string {
  const names = state?.is === 'red' ? state.failed.map(({ name }) => visible(name)) : [];
  const [one] = names;
  if (one === undefined) return say.failsText;
  if (names.length === 1) return say.fails(one);
  return say.failMany(names.slice(0, NAMES).join(', '), Math.max(0, names.length - NAMES));
}

type OfPull = Extract<Yours, { what: 'pull' }>;

/** What is missing, and where it is done. */
function pullAct(words: Words, { pull, solving }: OfPull) {
  const { glance: say, merge, run } = words;
  const { card } = merge;
  const said = pullSaid(words, pull, solving).why ?? '';
  if (pull.merge) return { why: said, act: card.read };
  if (pull.conflict === 'yes') {
    return solving === 'can'
      ? { why: say.canSolveText, act: run.ofPull.toSolve }
      : { why: say.conflictText, act: merge.seeGitHub, href: pull.url };
  }
  if (pull.state?.is === 'red') {
    return { why: failedText(words, pull), act: say.seeFailed, href: `${pull.url}/checks` };
  }
  if (pull.waits === 'your approval') return { why: said, act: card.approve, href: pull.url };
  return { why: pull.waits === 'your ok' ? say.readMergeText : said, act: card.read };
}

function itemOf(words: Words, props: YourTurnProps, one: Yours): Item {
  const { glance: say, merge, run: ofRun, changed, idea: ofIdea } = words;
  const { names, focused, isListed } = props;
  const whose = ({ repository, name }: { readonly repository: number; readonly name: string }) =>
    names?.get(repository) ?? (names || !isListed(repository) ? name : undefined);
  const lineOf = (...parts: readonly (string | undefined)[]) =>
    parts.filter((part) => part !== undefined).join(', ');
  switch (one.what) {
    case 'run': {
      const { run } = one;
      const its = whose(run);
      const ref = run.ofPull ? lineOf(its, pullName(run.number)) : nameOf(its, run.number);
      const why = runLine(words, run) ?? '';
      const isReady = run.now.is === 'ready';
      const act = isReady ? say.readSend : run.now.is === 'question' ? say.answer : ofRun.open;
      return {
        ...{ key: run.id, title: run.title, line: lineOf(ref, say.in.work), act },
        how: isReady ? 'well' : run.now.is === 'question' ? 'still' : 'broken',
        label: runState(words, run),
        why: isReady
          ? say.readSendText
          : run.now.is === 'question'
            ? say.asked(brief(why, A_QUESTION))
            : why,
        actOf: run.now.is === 'held' ? ofRun.openOf(run.title) : `${act}: ${run.title}`,
        focused: focused.run !== undefined && isSameIssue(focused.run, run),
        onAct: () => {
          props.onRun(run);
        },
      };
    }
    case 'pull': {
      const { pull, solving } = one;
      const ref = { repository: pull.in.id, number: pull.number };
      const { why, act, href } = { href: undefined, ...pullAct(words, one) };
      const station = isAtYourOk(pull) ? 'your ok' : 'checks';
      return {
        ...{ key: pull.url, title: pull.title, why, act },
        line: lineOf(names?.get(pull.in.id), pullName(pull.number), say.in[station]),
        how: lookOfPull(pull, solving).how,
        label: pullSaid(words, pull, solving).label,
        actOf: `${act}: ${pullName(pull.number)}`,
        focused: focused.pull !== undefined && isSameIssue(focused.pull, ref),
        ...(href !== undefined && { href }),
        onAct: () => {
          props.onPull(ref);
        },
      };
    }
    case 'release': {
      const { pull } = one;
      const { label, why } = mergedWords(words, pull);
      const ref = { repository: pull.in.id, number: pull.number };
      const { seeFailed: act } = merge.merged;
      return {
        ...{ key: `release ${pull.url}`, how: 'broken', label, title: pull.title, why, act },
        line: lineOf(names?.get(pull.in.id), pullName(pull.number), say.in.merged),
        actOf: `${act}: ${pullName(pull.number)}`,
        focused: focused.pull !== undefined && isSameIssue(focused.pull, ref),
        onAct: () => {
          props.onPull(ref);
        },
      };
    }
    case 'rules': {
      const { repository } = one;
      const name = names?.get(repository.id) ?? repository.name.replace(/^.*\//, '');
      return {
        ...{ key: `rules ${String(repository.id)}`, how: 'still', title: changed.toConfirm },
        why: changed.held(repository.changes?.length ?? 0),
        ...{ line: name, act: changed.see, actOf: `${changed.see}: ${name}` },
        onAct: () => {
          props.onRules(repository);
        },
      };
    }
    case 'idea': {
      const { idea } = one;
      const { now, trouble } = idea;
      const title = ideaName(idea);
      const isAsked = now.is === 'question' && trouble?.why !== 'not listed';
      const isToRead = now.is === 'to read' && trouble?.why !== 'not listed';
      const act = isAsked ? say.answer : isToRead ? say.readIdea : ofIdea.open;
      const line = lineOfIdea(words, idea);
      const held = trouble ? troubleOf(words, trouble) : line;
      return {
        ...{ key: idea.id, title, act, actOf: `${act}: ${title}` },
        how: isAsked ? 'still' : isToRead ? 'well' : 'broken',
        label: isAsked ? say.asks : isToRead ? say.finished : line,
        why: isAsked
          ? say.asked(brief(visible(now.question.question), A_QUESTION))
          : isToRead
            ? line
            : held === line
              ? undefined
              : held,
        line: lineOf(whose(idea), say.idea),
        onAct: () => {
          props.onIdea(idea.id);
        },
      };
    }
  }
}

function Waits({ item, wide }: { readonly item: Item; readonly wide: boolean }) {
  const { how, label, title, why, line, act, actOf, href, onAct, focused } = item;
  return (
    <Surface color={2} radius="m" hPadding="m" vPadding="m" render={<Stack render={<li />} />}>
      <Stack
        direction={wide ? 'row' : 'column'}
        columnGap="m"
        rowGap="m"
        hAlign={wide ? 'space-between' : 'start'}
        vAlign={wide ? 'safe center' : 'start'}
      >
        <Stack rowGap="s" minWidth="0">
          {label !== undefined && (
            <Chips>
              <HowChip how={how}>{label}</HowChip>
            </Chips>
          )}
          <Text weight="semibold" lineHeight="m" render={<p />}>
            {title}
          </Text>
          {why !== undefined && (
            <Text size="s" lineHeight="m" maxWidth="72ch" render={<p />}>
              {why}
            </Text>
          )}
          <Text size="s" tone="muted" lineHeight="m" render={<p />}>
            {line}
          </Text>
        </Stack>
        {href === undefined ? (
          <Button size="s" aria-label={actOf} autoFocus={focused === true} onClick={onAct}>
            {act}
          </Button>
        ) : (
          <ButtonLink size="s" href={href} target="_blank" rel="noreferrer" aria-label={actOf}>
            {act}
          </ButtonLink>
        )}
      </Stack>
    </Surface>
  );
}

const Line = ({ children }: { readonly children: ReactNode }) => (
  <Text size="s" lineHeight="m" render={<p />}>
    {children}
  </Text>
);

/** One that goes on, with the way to it. */
function Goes({
  title,
  act,
  actOf,
  focused,
  onAct,
}: {
  readonly title: string;
  readonly act: string;
  readonly actOf: string;
  readonly focused?: boolean | undefined;
  readonly onAct: () => void;
}) {
  const { glance: say } = useWords();
  return (
    <Stack direction="row" columnGap="s" rowGap="s" vAlign="safe center" wrap render={<li />}>
      <HowChip how="going">{say.atWork}</HowChip>
      <Line>{title}</Line>
      <Button
        size="s"
        variant="secondary"
        aria-label={actOf}
        autoFocus={focused === true}
        onClick={onAct}
      >
        {act}
      </Button>
    </Stack>
  );
}

const MEANWHILE = 'meanwhile';

/** How many things go on by themselves. */
const goingOf = ({ meanwhile: { runs, ideas, trial }, stations }: Glance): number =>
  runs.length +
  ideas.length +
  (trial ? 1 : 0) +
  stations.checks.going +
  stations['your ok'].going +
  stations.merged.going;

/** What goes on by itself, said once. */
function Meanwhile({
  glance,
  nameOfTrial,
  canStart,
  isClaudeAtWork,
  focused,
  ...acts
}: YourTurnProps) {
  const words = useWords();
  const { glance: say, run: ofRun, idea: ofIdea, trial: ofTrial } = words;
  const { runs, ideas, trial } = glance.meanwhile;
  const { stations } = glance;
  const counted = [
    { station: 'checks', many: stations.checks.going, of: say.checksGoing },
    { station: 'your ok', many: stations['your ok'].going, of: say.mergesGoing },
    { station: 'merged', many: stations.merged.going, of: say.releasesGoing },
  ] as const;
  // What waits for the person comes first.
  const isFree = canStart && glance.turns.length === 0;
  const some = counted.filter(({ many }) => many > 0);
  if (goingOf(glance) === 0) {
    // What cannot be read can be at work.
    if (!glance.isWhole) return null;
    return (
      <Text size="s" tone="muted" lineHeight="m" render={<p />}>
        {isClaudeAtWork ? say.elsewhere : isFree ? `${say.idle} ${say.toStart}` : say.idle}
      </Text>
    );
  }
  return (
    <Stack rowGap="s" render={<div id={MEANWHILE} />}>
      <Title size="6" render={<h3 />}>
        {say.meanwhile}
      </Title>
      <Stack rowGap="s" hPadding={[0, 0]} render={<ul aria-label={say.meanwhile} />}>
        {runs.map((run) => (
          <Goes
            key={run.id}
            title={run.title}
            act={ofRun.open}
            actOf={ofRun.openOf(run.title)}
            focused={focused.run !== undefined && isSameIssue(focused.run, run)}
            onAct={() => {
              acts.onRun(run);
            }}
          />
        ))}
        {ideas.map((idea) => (
          <Goes
            key={idea.id}
            title={`${say.idea}: ${ideaName(idea)}`}
            act={ofIdea.open}
            actOf={`${ofIdea.open}: ${ideaName(idea)}`}
            onAct={() => {
              acts.onIdea(idea.id);
            }}
          />
        ))}
        {trial && (
          <Goes
            title={[ofTrial.title(nameOfTrial), trialNow(words, trial)].filter(Boolean).join('. ')}
            act={ofTrial.see}
            actOf={`${ofTrial.see}: ${ofTrial.title(nameOfTrial)}`}
            focused={focused.trial}
            onAct={acts.onTrial}
          />
        )}
        {some.length > 0 && (
          <Stack direction="row" columnGap="s" rowGap="s" wrap render={<li />}>
            {some.map(({ station, many, of }) => (
              <ButtonLink
                key={station}
                size="s"
                variant="secondary"
                addon={<ArrowDown />}
                href={`#${placeOf(station)}`}
              >
                {of(many)}
              </ButtonLink>
            ))}
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}

/** What waits for the person. Always at the same place, also when it is empty. */
export function YourTurn(props: YourTurnProps) {
  const { glance, wide } = props;
  const words = useWords();
  const { glance: say } = words;
  const items = glance.turns.map((one) => itemOf(words, props, one));
  const many = items.length;
  const going = goingOf(glance);
  const none = glance.isWhole ? say.none : say.noneRead;
  return (
    <Surface
      border="all"
      color={1}
      radius="l"
      hPadding={wide ? 'l' : 'm'}
      vPadding={wide ? 'l' : 'm'}
      render={<section aria-label={say.yours} />}
    >
      <Stack rowGap="m">
        <Stack rowGap="s">
          <Stack direction="row" columnGap="m" rowGap="s" vAlign="safe center" wrap>
            {/* Told also to who does not look at the page when it changes. */}
            <Stack
              direction="row"
              columnGap="s"
              vAlign="safe center"
              render={<div role="status" />}
            >
              <Diamond isEmpty={many === 0} />
              <Title size="4" render={<h2 />}>
                {many === 0 ? none : say.title(many)}
              </Title>
            </Stack>
            {/* What waits comes before it, and can fill the first screen. */}
            {many > 0 && going > 0 && (
              <ButtonLink size="s" variant="secondary" addon={<ArrowDown />} href={`#${MEANWHILE}`}>
                {say.going(going)}
              </ButtonLink>
            )}
          </Stack>
          {many === 0 && (
            <Text size="s" tone="muted" lineHeight="m" render={<p />}>
              {glance.isWhole ? say.noneText : say.noneReadText}
            </Text>
          )}
        </Stack>
        {many > 0 && (
          <Stack rowGap="s" hPadding={[0, 0]} render={<ul aria-label={say.yours} />}>
            {items.slice(0, MOST).map((item) => (
              <Waits key={item.key} item={item} wide={wide} />
            ))}
          </Stack>
        )}
        {many > MOST && (
          <Rest many={many - MOST} title={say.title(many)}>
            <Stack rowGap="s" hPadding={[0, 0]} render={<ul aria-label={say.yours} />}>
              {items.map((item) => (
                <Waits key={item.key} item={item} wide={false} />
              ))}
            </Stack>
          </Rest>
        )}
        <Meanwhile {...props} />
      </Stack>
    </Surface>
  );
}
