import { Button, Dialog, Stack, Text } from '@viraui/react';
import { useState } from 'react';
import { PAGE, takeOffTitle } from './page-words.ts';
import { problem as wordsOf, type Problem } from './words.ts';

/** Undefined when it was done. */
export type Remove = (id: number) => Promise<Problem | undefined>;

export function TakeOff({
  id,
  name,
  open,
  onOpen,
  onRemove,
}: {
  readonly id: number;
  readonly name: string;
  readonly open: boolean;
  readonly onOpen: (open: boolean) => void;
  readonly onRemove: Remove;
}) {
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);

  async function takeOff() {
    setSending(true);
    setProblem(await onRemove(id));
    setSending(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setProblem(undefined);
        onOpen(next);
      }}
    >
      <Dialog.Sheet
        title={takeOffTitle(name)}
        description={PAGE.takeOffText}
        maxContentWidth="480px"
        fitContent
      >
        <Stack rowGap="m" hPadding="l">
          {problem && <Text render={<p role="status" />}>{wordsOf(problem)}</Text>}
          <Stack direction="row" columnGap="s" rowGap="s" wrap>
            <Button variant="destructive" loading={sending} onClick={() => void takeOff()}>
              {PAGE.takeOff}
            </Button>
            <Dialog.Close render={<Button variant="secondary">{PAGE.cancel}</Button>} />
          </Stack>
        </Stack>
      </Dialog.Sheet>
    </Dialog>
  );
}
