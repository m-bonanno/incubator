import { Stack, Text } from '@viraui/react';

/** What ViraUI does not have: the diamond of the gate, and the lines between the boxes. */

const FORWARD = 'var(--global-foreground)';
const BACK = 'var(--global-muted)';

/** Full, it waits for the person. Empty, nothing does. */
export function Diamond({ isEmpty = false }: { readonly isEmpty?: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      {isEmpty ? (
        <path d="M12 3 21 12 12 21 3 12Z" fill="none" stroke={BACK} strokeWidth="2" />
      ) : (
        <path d="M12 1 23 12 12 23 1 12Z" fill="currentColor" />
      )}
    </svg>
  );
}

const TURNS = { right: 0, down: 90, left: 180, up: 270 } as const;

function Line({
  to,
  length,
  back = false,
  head = true,
}: {
  readonly to: keyof typeof TURNS;
  readonly length: number;
  readonly back?: boolean;
  readonly head?: boolean;
}) {
  const across = to === 'left' || to === 'right';
  const [width, height] = across ? [length, 16] : [16, length];
  return (
    <svg width={width} height={height} aria-hidden="true">
      <g
        transform={`translate(${String(width / 2)} ${String(height / 2)}) rotate(${String(TURNS[to])}) translate(${String(-length / 2)} 0)`}
        fill="none"
        stroke={back ? BACK : FORWARD}
        strokeWidth="1.75"
      >
        <path d={`M1 0H${String(length - 1)}`} {...(back && { strokeDasharray: '4 4' })} />
        {head && (
          <path d={`M${String(length - 8)} -5 ${String(length - 1)} 0 ${String(length - 8)} 5`} />
        )}
      </g>
    </svg>
  );
}

export const Forward = ({
  to,
  length = 48,
}: {
  readonly to: 'left' | 'right' | 'down';
  readonly length?: number;
}) => <Line to={to} length={length} />;

/** The way back, with what sends the work there. */
export function Back({ why }: { readonly why: string }) {
  return (
    <Stack rowGap="xs" hAlign="center">
      <Line to="up" length={20} back />
      <Text size="xs" tone="muted" whiteSpace="nowrap">
        {why}
      </Text>
      <Line to="up" length={16} back head={false} />
    </Stack>
  );
}
