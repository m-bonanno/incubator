import type { RunState, RunStep } from '@monster-oven/core';
import { Disclosure, Stack, Surface, Text } from '@viraui/react';
import { Fragment, useState } from 'react';
import type { How } from './glance.ts';
import { useWords } from './languages/speak.tsx';
import { Earlier, requestOf } from './run-asked.tsx';
import { partsOf, type PartIs, type RunPart } from './run-parts.ts';
import { runStepName } from './run-words.ts';
import { HowChip, TINTS } from './signs.tsx';
import { OneStep } from './trial-page.tsx';

const HOW: Readonly<Record<PartIs, How>> = {
  ...{ waiting: 'still', running: 'going', done: 'well', failed: 'broken', stopped: 'still' },
};
/** Those that run a check of the repository. */
const CHECKS: readonly RunStep['what'][] = ['before', 'after', 'last'];

function OnePart({
  part: { name, is, ms, steps },
  ofPull,
  isAsked,
}: {
  readonly part: RunPart;
  /** The person has read the work, and it is done again for what they want changed. */
  readonly isAsked: boolean;
  readonly ofPull: RunState['ofPull'];
}) {
  const words = useWords();
  const { run: say, trial } = words;
  // What the person has opened or closed holds until it goes otherwise.
  const [chosen, setChosen] = useState<{ readonly is: PartIs; readonly open: boolean }>();
  const open = chosen?.is === is ? chosen.open : is !== 'done';
  const own = ofPull ? say.ofPull : undefined;
  const title = { ...say.parts, ...own?.parts }[name];
  const text = { ...say.partsText, ...own?.partsText, ...(isAsked && say.asked.partsText) }[name];
  const checks = steps.filter(({ what }) => what === 'after').length;
  const head = (
    <Stack
      direction="row"
      columnGap="m"
      rowGap="s"
      hAlign="space-between"
      vAlign="safe center"
      wrap
      fullWidth
      render={<span />}
    >
      <Text weight="semibold" render={<span />}>
        {title}
      </Text>
      <Stack direction="row" columnGap="s" vAlign="safe center" render={<span />}>
        {ms !== undefined && (
          <Text size="s" tone="muted" render={<span />}>
            {trial.took(ms)}
          </Text>
        )}
        <HowChip how={HOW[is]}>{say.partIs[is]}</HowChip>
      </Stack>
    </Stack>
  );
  const about = (
    <Text size="s" tone="muted" maxWidth="72ch" render={<p />}>
      {text}
    </Text>
  );
  if (is === 'waiting') {
    return (
      <Surface
        border="all"
        color={2}
        radius="m"
        hPadding="m"
        vPadding="m"
        render={<Stack rowGap="s" render={<li />} />}
      >
        {head}
        {about}
      </Surface>
    );
  }
  const color = is === 'running' ? TINTS.going : is === 'failed' ? TINTS.broken : 2;
  return (
    <Surface border="all" color={color} radius="m" render={<Stack render={<li />} />}>
      <Disclosure
        open={open}
        onOpenChange={(now) => {
          setChosen({ is, open: now });
        }}
      >
        <Disclosure.Trigger radius="m" vPadding="m">
          {head}
        </Disclosure.Trigger>
        <Disclosure.Panel>
          <Stack rowGap="m" hPadding="m" vPadding={['s', 'm']}>
            {about}
            <Stack rowGap="m" hPadding={[0, 0]} render={<ul />}>
              {steps.map((step) => (
                <Fragment key={`${step.what} ${step.name ?? ''}`}>
                  {/* They have passed, or the person had nothing to read. */}
                  {step.what === 'asked' && checks > 0 && (
                    <Stack render={<li />}>
                      <OneStep
                        name={say.asked.checksBefore(checks)}
                        isCheck
                        step={{ is: 'green' }}
                      />
                    </Stack>
                  )}
                  <Stack render={<li />}>
                    <OneStep
                      name={runStepName(words, step)}
                      isCheck={CHECKS.includes(step.what)}
                      step={step}
                      noPrint={say.noPrint}
                    />
                  </Stack>
                </Fragment>
              ))}
            </Stack>
          </Stack>
        </Disclosure.Panel>
      </Disclosure>
    </Surface>
  );
}

/** What was done, what goes on and what is still to come. */
export function Parts({ run }: { readonly run: RunState }) {
  const { run: say } = useWords();
  const parts = partsOf(run);
  if (parts.length === 0) return null;
  return (
    <section aria-label={say.steps}>
      <Stack rowGap="s" hPadding={[0, 0]} render={<ol />}>
        {parts.map((part) => (
          <OnePart
            key={part.name}
            part={part}
            ofPull={run.ofPull}
            isAsked={requestOf(run)?.is === 'going'}
          />
        ))}
      </Stack>
    </section>
  );
}

/** Of one that has ended well: all of it, for who wants to see it. */
export function HowDone({ run }: { readonly run: RunState }) {
  const { run: say, trial } = useWords();
  return (
    <Disclosure>
      <Disclosure.Trigger color={2} radius="m" vPadding="m">
        {run.spent === undefined ? say.allWell : say.allWellIn(trial.took(run.spent))}
      </Disclosure.Trigger>
      <Disclosure.Panel>
        <Stack vPadding={['s', 0]}>
          <Stack rowGap="l">
            <Earlier run={run} />
            <Parts run={run} />
          </Stack>
        </Stack>
      </Disclosure.Panel>
    </Disclosure>
  );
}
