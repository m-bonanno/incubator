import { Field } from '@base-ui/react/field';
import type { IdeaQuestion, Unsent } from '@monster-oven/core';
import { Button, Radio, RadioGroup, Separator, Stack, Text } from '@viraui/react';
import { useState } from 'react';
import type { IdeaAct } from './ask.ts';
import { useWords } from './languages/speak.tsx';
import { isSendable, OwnWords } from './own-words.tsx';
import { Step } from './step.tsx';

/** What is sent: the option, the person's own words, or both. Nothing is no answer. */
export const answerOf = (option: string | undefined, text: string): string =>
  [option, text.trim()].filter(Boolean).join('\n\n');

const OTHER = 'other';

export function Question({
  question,
  at,
  unsent,
  held,
  onUnsent,
  onAct,
}: {
  readonly question: IdeaQuestion;
  readonly at: number;
  readonly unsent: Unsent | undefined;
  /** It cannot be answered now: the page says why. */
  readonly held: boolean;
  readonly onUnsent: (unsent: Unsent) => void;
  readonly onAct: (act: IdeaAct) => Promise<void>;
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
    onUnsent({ at: question.id, text: next.text, ...(now === undefined ? {} : { chosen: now }) });
  }

  async function send(act: IdeaAct & { readonly act: 'answer' | 'enough' }) {
    setSending(act.act);
    await onAct(act);
    setSending(undefined);
  }

  return (
    <Stack rowGap="l">
      <Step above={idea.question(at)} title={question.question}>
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
          onClick={() => void send({ act: 'answer', question: question.id, text: answer })}
        >
          {idea.send}
        </Button>
      </Stack>
      <Separator />
      <Stack rowGap="m" hAlign="start">
        <Text tone="muted" maxWidth="72ch" render={<p />}>
          {idea.enoughText}
        </Text>
        <Button
          variant="secondary"
          disabled={held || sending === 'answer'}
          loading={sending === 'enough'}
          onClick={() => void send({ act: 'enough', question: question.id })}
        >
          {idea.enough}
        </Button>
      </Stack>
    </Stack>
  );
}
