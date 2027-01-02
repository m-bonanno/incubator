import { Chip, Stack, type ChipProps, type SurfaceProps } from '@viraui/react';
import { Check, Clock, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Diamond } from './drawn.tsx';
import type { Counts, How } from './glance.ts';
import { useWords } from './languages/speak.tsx';

const VARIANTS = {
  broken: 'red',
  going: 'yellow',
  well: 'green',
  still: 'outline',
} as const satisfies Readonly<Record<How, ChipProps['variant']>>;

/** Who does not tell the colours apart sees these. */
const ICONS: Readonly<Partial<Record<How, ReactNode>>> = {
  broken: <TriangleAlert />,
  going: <Clock />,
  well: <Check />,
};

/** Thin enough for the words on them: the 30 of each, or in the light theme yellow is like red. */
export const TINTS = {
  broken: 'color-mix(in oklab, var(--color-red-30) 16%, var(--base-1))',
  going: 'color-mix(in oklab, var(--color-yellow-30) 16%, var(--base-1))',
  well: 'color-mix(in oklab, var(--color-green-30) 14%, var(--base-1))',
} as const;

export const tintOf = ({ colour }: Counts): NonNullable<SurfaceProps['color']> =>
  colour ? TINTS[colour] : 1;

/** How it goes: a colour, its icon, and always the words. */
export const HowChip = ({ how, children }: { readonly how: How; readonly children: string }) => (
  <Chip variant={VARIANTS[how]} addon={ICONS[how]}>
    {children}
  </Chip>
);

/** It waits for the person, however it goes: no colour. */
export const YoursChip = ({ children }: { readonly children: string }) => (
  <Chip addon={<Diamond />}>{children}</Chip>
);

export const Chips = ({ children }: { readonly children: ReactNode }) => (
  <Stack direction="row" columnGap="xs" rowGap="xs" wrap>
    {children}
  </Stack>
);

/** What is in a station, before its cards. Nothing when there is nothing to count. */
export function CountChips({ counts }: { readonly counts: Counts }) {
  const { glance: say } = useWords();
  const { yours } = counts;
  const all = (['broken', 'going', 'well'] as const).filter((how) => counts[how] > 0);
  if (yours === 0 && all.length === 0) return null;
  return (
    <Chips>
      {yours > 0 && <YoursChip>{say.forYou(yours)}</YoursChip>}
      {all.map((how) => (
        <HowChip key={how} how={how}>
          {say[how](counts[how])}
        </HowChip>
      ))}
    </Chips>
  );
}
