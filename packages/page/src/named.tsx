import { Stack, Text } from '@viraui/react';
import { useId, type ReactNode } from 'react';

/** A field under its name and over what helps, all from the same edge: ViraUI's own label is set in. */
export function Named({
  name,
  description,
  children,
}: {
  readonly name: string;
  readonly description?: string | undefined;
  readonly children: (nameId: string, helpId: string | undefined) => ReactNode;
}) {
  const id = useId();
  const helpId = description === undefined ? undefined : `${id}-help`;
  return (
    // Also in a large window a line is read whole.
    <Stack rowGap="s" maxWidth="72ch">
      <Text size="s" weight="semibold" lineHeight="m" render={<span id={id} />}>
        {name}
      </Text>
      {children(id, helpId)}
      {description !== undefined && (
        <Text size="s" tone="muted" lineHeight="m" render={<p id={helpId} />}>
          {description}
        </Text>
      )}
    </Stack>
  );
}
