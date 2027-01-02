import { Field } from '@base-ui/react/field';
import {
  isSameIssue,
  sizeOf,
  type IssueRef,
  type IssueToRead,
  type NextIssue,
  type Size,
} from '@monster-oven/core';
import {
  Button,
  ButtonLink,
  Fieldset,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Surface,
  Text,
  Title,
} from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import type { Answer } from './ask.ts';
import { nameOf } from './cards.tsx';
import type { Issue } from './issue-lists.tsx';
import { useWords } from './languages/speak.tsx';
import { Named } from './named.tsx';
import { before, keyOf, visible } from './next-order.ts';
import { closedByWords } from './open-words.ts';
import { WholePage } from './whole-page.tsx';
import { Written } from './written.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** What the person chose for the text that they have read. */
export interface Choice {
  readonly seen: string;
  readonly size: Size;
  readonly after: IssueRef | null;
  readonly allTheSame: boolean;
}

interface IssuePageProps {
  readonly issue: Issue;
  /** Undefined while it is read. */
  readonly told: Answer<IssueToRead> | undefined;
  /** All those that wait, of any repository. */
  readonly next: readonly NextIssue[];
  /** Those that left it because their text changed. */
  readonly changed: readonly NextIssue[];
  readonly names: ReadonlyMap<number, string>;
  /** The issue that Claude does now, by its title: then none other can start. */
  readonly atWork: string | undefined;
  /** Opens the page from which it starts. Nothing is done yet. */
  readonly onStart: (issue: NextIssue, what: Choice) => void;
  /** Undefined when it was done. */
  readonly onChoose: (what: Choice) => Promise<Problem | undefined>;
  readonly onAgain: () => void;
  readonly onBack: () => void;
}

const FIRST = 'first';
/** The only one that can start until Preparation is there (issue 15). */
const AT_FIRST: Size = 'short';

/** Before those at the end that wait for a plan: behind one of them it would look blocked. */
function proposed(others: readonly NextIssue[], size: Size): NextIssue | null {
  const before = size === 'short' ? others.findLast((one) => one.size === 'short') : others.at(-1);
  return before ?? null;
}

function Chosen({
  read,
  next,
  changed,
  names,
  atWork,
  onStart,
  onChoose,
}: Pick<IssuePageProps, 'next' | 'changed' | 'names' | 'atWork' | 'onStart' | 'onChoose'> & {
  readonly read: IssueToRead;
}) {
  const words = useWords();
  const { next: say } = words;
  const marked = next.find((one) => isSameIssue(one, read));
  const others = next.filter((one) => one !== marked);
  const was = marked ?? changed.find((one) => isSameIssue(one, read));
  const [size, setSize] = useState<Size>(was?.size ?? AT_FIRST);
  const [picked, setPicked] = useState<string>();
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);

  // Where it is now, or where it is proposed. Also when the one that was picked is not there any more.
  const its = sizeOf(size, read.mine);
  const now = marked ? before(next, marked) : proposed(others, its);
  const after = picked === FIRST ? null : (others.find((one) => keyOf(one) === picked) ?? now);
  const places = [
    { value: FIRST, label: say.first },
    ...others.map((one) => ({
      value: keyOf(one),
      // The title first, so that it is read also when the rest is cut.
      label:
        say.after(one.title) +
        (names.size > 1 ? `, ${nameOf(names.get(one.repository), one.number)}` : ''),
    })),
  ];

  const closed = closedByWords(words, read.closedBy ?? []);
  // Of one that is there it was asked when it was put there.
  const allTheSame = closed !== undefined && !marked;

  const chosen: Choice = { seen: read.seen, size: its, after, allTheSame };
  const canStart = its === 'short' && atWork === undefined;

  async function choose() {
    setSending(true);
    setProblem(await onChoose(chosen));
    setSending(false);
  }

  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l">
      <Stack rowGap="l">
        <Title size="5" render={<h2 />}>
          {say.choice}
        </Title>
        {closed !== undefined && (
          <Text lineHeight="m" render={<p role="status" />}>
            {closed}.{allTheSame && ` ${say.twice}`}
          </Text>
        )}
        {read.mine ? (
          <Field.Root>
            <Fieldset
              label={say.sizeLabel}
              render={<RadioGroup<Size> value={size} onValueChange={setSize} />}
            >
              {(['short', 'full'] as const).map((one) => (
                <Radio
                  key={one}
                  vPadding="s"
                  value={one}
                  label={say.size[one]}
                  description={say.sizeText[one]}
                />
              ))}
            </Fieldset>
          </Field.Root>
        ) : (
          <Text lineHeight="m" render={<p />}>
            {say.alwaysFull}
          </Text>
        )}
        {its === 'short' && atWork !== undefined && (
          <Text lineHeight="m" render={<p role="status" />}>
            {say.oneAtWork(atWork)}
          </Text>
        )}
        {canStart && (
          <Stack rowGap="s" hAlign="start">
            <Button
              onClick={() => {
                const { repository, number, title, url } = read;
                onStart({ repository, number, title, url, size: its }, chosen);
              }}
            >
              {words.run.start}
            </Button>
            <Text size="s" tone="muted" lineHeight="m" render={<p />}>
              {say.startText}
            </Text>
          </Stack>
        )}
        <Stack rowGap="m">
          {canStart && (
            <Title size="6" render={<h3 />}>
              {say.orLater}
            </Title>
          )}
          {others.length > 0 && (
            <Named name={say.placeLabel}>
              {(nameId) => (
                <Select
                  aria-labelledby={nameId}
                  items={places}
                  value={after ? keyOf(after) : FIRST}
                  onValueChange={(value) => {
                    setPicked(value ?? undefined);
                  }}
                >
                  {places.map(({ value, label }) => (
                    <Select.Option key={value} value={value}>
                      {label}
                    </Select.Option>
                  ))}
                </Select>
              )}
            </Named>
          )}
          {problem && <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>}
          <Stack direction="row">
            <Button
              variant={canStart ? 'secondary' : 'primary'}
              loading={sending}
              onClick={() => void choose()}
            >
              {marked ? say.save : allTheSame ? say.putAllTheSame : say.put}
            </Button>
          </Stack>
        </Stack>
        <Text size="s" tone="muted" lineHeight="m" render={<p />}>
          {say.keeps}
        </Text>
      </Stack>
    </Surface>
  );
}

/** An issue as it is on GitHub, to be read before it is put among those that come next. */
export function IssuePage(props: IssuePageProps) {
  const { issue, told, names, onAgain, onBack } = props;
  const words = useWords();
  const { next: say, page } = words;
  const name = nameOf(names.get(issue.repository), issue.number);
  const read = told && 'value' in told ? told.value : undefined;
  const problem = told && 'problem' in told ? told.problem : undefined;
  const by =
    read &&
    (read.mine
      ? say.byYou(name)
      : read.author === undefined
        ? say.byNobody(name)
        : say.by(name, read.author));

  return (
    <WholePage
      title={visible(read?.title ?? issue.title)}
      sentence={by ?? name}
      actions={
        <ButtonLink variant="secondary" href={issue.url} target="_blank" rel="noreferrer">
          {say.onGitHub}
        </ButtonLink>
      }
      beside={read && <Chosen key={read.seen} {...props} read={read} />}
      onBack={onBack}
    >
      {!told && <Text render={<p role="status" />}>{say.reading}</Text>}
      {problem && (
        <Stack rowGap="m" hAlign="start">
          <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>
          <Button onClick={onAgain}>{page.again}</Button>
        </Stack>
      )}
      {read && (
        <Stack rowGap="l" render={<section aria-label={say.text} />}>
          {read.body.trim() === '' ? (
            <Text tone="muted" render={<p />}>
              {say.noText}
            </Text>
          ) : (
            <Written text={read.body} under={1} />
          )}
          <Text size="s" tone="muted" render={<p />}>
            {say.comments}
          </Text>
        </Stack>
      )}
    </WholePage>
  );
}

/** Reads it when it is opened. */
export function IssueReader({
  onLook,
  ...page
}: Omit<IssuePageProps, 'told' | 'onAgain'> & {
  readonly onLook: () => Promise<Answer<IssueToRead>>;
}) {
  const [told, setTold] = useState<Answer<IssueToRead>>();
  const look = useRef(onLook);
  async function read() {
    setTold(undefined);
    setTold(await look.current());
  }
  useEffect(() => {
    void read();
  }, []);
  return <IssuePage {...page} told={told} onAgain={() => void read()} />;
}
