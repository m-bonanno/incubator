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

export interface Choice {
  readonly size: Size;
  readonly after: IssueRef | null;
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
  /** Undefined when it was done. */
  readonly onChoose: (
    what: Choice & { readonly seen: string; readonly allTheSame: boolean },
  ) => Promise<Problem | undefined>;
  readonly onAgain: () => void;
  readonly onBack: () => void;
}

const FIRST = 'first';
/** The only one that can start until Preparation is there (issue 15). */
const AT_FIRST: Size = 'short';

function Chosen({
  read,
  next,
  changed,
  names,
  onChoose,
}: Pick<IssuePageProps, 'next' | 'changed' | 'names' | 'onChoose'> & {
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

  // Where it is now, or last. Also when the one that was picked is not there any more.
  const now = marked ? before(next, marked) : (others.at(-1) ?? null);
  const after = picked === FIRST ? null : (others.find((one) => keyOf(one) === picked) ?? now);
  const places = [
    { value: FIRST, label: say.first },
    ...others.map((one, at) => ({
      value: keyOf(one),
      label: say.after(at + 2, `${nameOf(names.get(one.repository), one.number)} «${one.title}»`),
    })),
  ];

  const closed = closedByWords(words, read.closedBy ?? []);
  // Of one that is there it was asked when it was put there.
  const allTheSame = closed !== undefined && !marked;

  async function choose() {
    setSending(true);
    const chosen = { seen: read.seen, size: sizeOf(size, read.mine), after, allTheSame };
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
              {(['full', 'short'] as const).map((one) => (
                <Radio
                  key={one}
                  vPadding="s"
                  value={one}
                  label={one === 'full' ? say.fullWaits : say.size[one]}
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
          <Button loading={sending} onClick={() => void choose()}>
            {marked ? say.save : allTheSame ? say.putAllTheSame : say.put}
          </Button>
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
