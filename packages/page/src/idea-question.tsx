import { Field } from '@base-ui/react/field';
import type { IdeaQuestion, Unsent } from '@monster-oven/core';
import { Button, Radio, RadioGroup, Separator, Stack, Text } from '@viraui/react';
import { useState } from 'react';
import { useWords } from './languages/speak.tsx';
import { isSendable, OwnWords } from './own-words.tsx';
import { Step } from './step.tsx';

/** What is sent: the option, the person's own words, or both. Nothing is no answer. */
export const answerOf = (option: string | undefined, text: string): string =>
  [option, text.trim()].filter(Boolean).join('\n\n');

const OTHER = 'other';

export function Question({
  question,
  above,
  unsent,
  held = false,
  onUnsent,
  onAnswer,
  onEnough,
}: {
  readonly question: IdeaQuestion;
  readonly above: string;
  readonly unsent?: Unsent | undefined;
  /** It cannot be answered now: the page says why. */
  readonly held?: boolean;
  readonly onUnsent?: (unsent: Unsent) => void;
  readonly onAnswer: (text: string) => Promise<void>;
  /** Not there where a question cannot be left without an answer. */
  readonly onEnough?: () => Promise<void>;
}) {
  const { idea } = useWords();
  const [chosen, setChosen] = useState(unsent?.chosen);
  const [text, setText] = useState(unsent?.text ?? '');
  const [sending, setSending] = useState<'answer' | 'enough'>();
  const option = chosen === undefined ? undefined : question.options[Number(chosen)];
  const answer = answerOf(option?.label, text);

  function write(next: { readonly chosen: string | undefined; readonly text: string }) {
    setChosen(next.chosen);
    setText(next.text);
    const { chosen: now } = next;
    onUnsent?.({ at: question.id, text: next.text, ...(now === undefined ? {} : { chosen: now }) });
  }

  async function send(what: 'answer' | 'enough', act: () => Promise<void>) {
    setSending(what);
    await act();
    setSending(undefined);
  }

  return (
    <Stack rowGap="l">
      <Step above={above} title={question.question}>
        <Text tone="muted" maxWidth="72ch" render={<p />}>
          {idea.why(question.why)}
        </Text>
      </Step>
      <Field.Root>
        <RadioGroup
          aria-label={question.question}
          value={chosen ?? null}
          onValueChange={(value) => {
            if (value !== null) write({ chosen: value, text });
          }}
        >
          {question.options.map(({ label, description }, place) => (
            <Radio
              // Two options can have the same words.
              key={String(place)}
              vPadding="s"
              value={String(place)}
              label={place === 0 ? idea.recommended(label) : label}
              description={description === '' ? undefined : description}
            />
          ))}
          <Radio vPadding="s" value={OTHER} label={idea.other} description={idea.otherText} />
        </RadioGroup>
      </Field.Root>
      <OwnWords
        label={idea.answer}
        description={idea.answerText}
        rows={2}
        value={text}
        sent={answer}
        onValue={(next) => {
          // Words alone are an answer of their own.
          write({ chosen: chosen ?? OTHER, text: next });
        }}
      />
      <Stack direction="row">
        <Button
          disabled={held || !isSendable(answer) || sending === 'enough'}
          loading={sending === 'answer'}
          onClick={() => void send('answer', () => onAnswer(answer))}
        >
          {idea.send}
        </Button>
      </Stack>
      {onEnough && (
        <>
          <Separator />
          <Stack rowGap="m" hAlign="start">
            <Text tone="muted" maxWidth="72ch" render={<p />}>
              {idea.enoughText}
            </Text>
            <Button
              variant="secondary"
              disabled={held || sending === 'answer'}
              loading={sending === 'enough'}
              onClick={() => void send('enough', onEnough)}
            >
              {idea.enough}
            </Button>
          </Stack>
        </>
      )}
    </Stack>
  );
}
