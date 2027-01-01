import { LONGEST_TEXT } from '@monster-oven/core';
import { Textarea } from '@viraui/react';
import { useWords } from './languages/speak.tsx';

/** Where a person writes. It says when it is too long, and never cuts what they wrote. */
export function OwnWords({
  label,
  description,
  rows,
  value,
  sent = value,
  onValue,
}: {
  readonly label: string;
  readonly description?: string;
  readonly rows: number;
  readonly value: string;
  /** What goes to the engine, when it is more than these words. */
  readonly sent?: string;
  readonly onValue: (value: string) => void;
}) {
  const { idea } = useWords();
  return (
    <Textarea
      label={label}
      rows={rows}
      fitContent
      value={value}
      onChange={(event) => {
        onValue((event.target as HTMLTextAreaElement).value);
      }}
      description={
        sent.length > LONGEST_TEXT ? idea.tooLong(sent.length, LONGEST_TEXT) : description
      }
    />
  );
}

export const isSendable = (text: string): boolean =>
  text.trim() !== '' && text.length <= LONGEST_TEXT;
