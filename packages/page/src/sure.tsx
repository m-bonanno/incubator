import { Button, Dialog, Stack, Text } from '@viraui/react';
import { useState } from 'react';
import { useWords } from './languages/speak.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** Asks once more before something that cannot be undone here. */
export function Sure({
  title,
  text,
  act,
  open,
  onOpen,
  onAct,
}: {
  readonly title: string;
  readonly text: string;
  readonly act: string;
  readonly open: boolean;
  readonly onOpen: (open: boolean) => void;
  /** Undefined when it was done. */
  readonly onAct: () => Promise<Problem | undefined>;
}) {
  const words = useWords();
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    setProblem(await onAct());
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
      <Dialog.Sheet title={title} description={text} maxContentWidth="480px" fitContent>
        <Stack rowGap="m" hPadding="l">
          {problem && <Text render={<p role="status" />}>{wordsOf(words, problem)}</Text>}
          <Stack direction="row" columnGap="s" rowGap="s" wrap>
            <Button variant="destructive" loading={sending} onClick={() => void send()}>
              {act}
            </Button>
            <Dialog.Close render={<Button variant="secondary">{words.page.cancel}</Button>} />
          </Stack>
        </Stack>
      </Dialog.Sheet>
    </Dialog>
  );
}
