import { Stack, Text, Title } from '@viraui/react';
import { useEffect, useRef, type ReactNode } from 'react';

/** What an idea shows now. Each takes the place of the one before, with its buttons. */
export function Step({
  above,
  chips,
  title,
  isLive = false,
  children,
}: {
  readonly above?: string;
  readonly chips?: ReactNode;
  readonly title: string;
  /** It changes by itself, and is told to who listens to the page. */
  readonly isLive?: boolean;
  readonly children?: ReactNode;
}) {
  const heading = useRef<HTMLElement>(null);
  useEffect(() => {
    // The button that was pressed went away with the step before: who uses the keyboard goes on
    // from here. Never taken from where the person is.
    if (document.activeElement === document.body) heading.current?.focus();
  }, []);
  const named = (
    <Title size="4" trim="both" trimType="cap text" ref={heading} render={<h2 tabIndex={-1} />}>
      {title}
    </Title>
  );
  return (
    <Stack rowGap="m">
      {above !== undefined && (
        <Text size="s" tone="muted" render={<p />}>
          {above}
        </Text>
      )}
      {chips}
      {isLive ? <div role="status">{named}</div> : named}
      {children}
    </Stack>
  );
}
