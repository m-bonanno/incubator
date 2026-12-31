import { Field } from '@base-ui/react/field';
import {
  originOf,
  whyNotConfirm,
  workflowsOn,
  type Draft,
  type Facts,
  type Looked,
  type Origin,
  type Release,
  type RequiredCheck,
  type Way,
} from '@monster-oven/core';
import {
  Button,
  Checkbox,
  CheckboxGroup,
  Chip,
  Combobox,
  Disclosure,
  Grid,
  Select,
  Separator,
  Stack,
  Surface,
  Text,
  Title,
} from '@viraui/react';
import { useId, type ReactNode } from 'react';
import { WholePage } from './whole-page.tsx';
import {
  ACCOUNTS,
  fileOf,
  NOT_YET,
  notHandled,
  problem as wordsOf,
  protectionMissing,
  RELEASES,
  signsOf,
  WAYS,
  type Problem,
} from './words.ts';

export interface ProfileFormProps {
  readonly looked: Looked;
  /** The branch that was asked for: until it is read, `looked` is of the one before. */
  readonly base: string;
  readonly draft: Draft;
  readonly reading: boolean;
  readonly sending: boolean;
  readonly problem?: Problem | undefined;
  /** There only when the rules have to be read again. */
  readonly onRetry?: (() => void) | undefined;
  readonly onBase: (name: string) => void;
  readonly onDraft: (draft: Draft) => void;
  readonly onConfirm: () => void;
  readonly onBack: () => void;
}

const ORIGINS: Readonly<Record<Origin, string>> = {
  'to choose': 'Scegli tu',
  supposed: 'Supposto',
  chosen: 'Scelto da te',
};

const entriesOf = <T extends string>(words: Readonly<Record<T, string>>, only: readonly T[]) =>
  only.map((value) => ({ value, label: words[value] }));

export const titleOf = (name: string, added: boolean): string =>
  added ? `Il profilo di ${name}` : `Aggiungi ${name}`;

export const SENTENCE = 'Controlla come funziona, poi confermi tutto insieme.';

/** All those of the branch: one that is off is shown, and cannot be chosen. */
export const workflowsToChoose = ({ workflows }: Facts) =>
  (workflows.told ? workflows.value : []).map((one) => ({
    value: one.path,
    label: one.off ? `${fileOf(one)}, spento` : fileOf(one),
    disabled: one.off,
  }));

function Row({
  name,
  origin,
  optional = false,
  line,
  children,
}: {
  readonly name: string;
  readonly origin: Origin;
  /** Nothing has to be chosen: it does not ask for attention. */
  readonly optional?: boolean;
  readonly line?: string | undefined;
  readonly children: (nameId: string) => ReactNode;
}) {
  const nameId = useId();
  return (
    <Grid colMinWidth="220px" columnGap="m" rowGap="s">
      <Grid.Item column="1 / -2">
        <Stack rowGap="s">
          <Stack direction="row" columnGap="s" rowGap="s" vAlign="safe center" wrap>
            <Title size="6" render={<h3 id={nameId} />}>
              {name}
            </Title>
            <Chip variant={origin === 'to choose' && !optional ? 'yellow' : 'outline'}>
              {ORIGINS[origin]}
            </Chip>
          </Stack>
          {line !== undefined && (
            <Text size="s" tone="muted" render={<p />}>
              {line}
            </Text>
          )}
        </Stack>
      </Grid.Item>
      <Grid.Item column="-2 / -1">{children(nameId)}</Grid.Item>
    </Grid>
  );
}

function Group({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <Stack rowGap="l" render={<section />}>
      <Title size="5" render={<h2 />}>
        {title}
      </Title>
      {children}
    </Stack>
  );
}

function BaseRow({ looked, base, draft, onBase }: ProfileFormProps) {
  const { facts, renamed, supposed, branches } = looked;
  const read = facts.base.name === base;
  let line: string | undefined;
  if (base === facts.defaultBranch) line = 'È quello predefinito su GitHub.';
  if (read && facts.base.is === 'gone') line = `Il ramo «${base}» non è più su GitHub.`;
  if (read && renamed) line = `Su GitHub «${renamed.from}» ora si chiama «${renamed.to}».`;
  const value = read ? (draft.base ?? null) : base;
  return (
    <Row name="Ramo di base" origin={originOf(value ?? undefined, supposed.base)} line={line}>
      {(nameId) => (
        <Combobox
          aria-labelledby={nameId}
          items={branches}
          autoHighlight
          value={value}
          onValueChange={(name: string | null) => {
            if (name !== null && name !== base) onBase(name);
          }}
        >
          <Combobox.Input placeholder="Cerca un ramo" />
          <Combobox.Popup>
            <Combobox.Empty>Nessun ramo con questo nome.</Combobox.Empty>
            <Combobox.List>
              {(name: string) => (
                <Combobox.Item key={name} value={name}>
                  {name}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox>
      )}
    </Row>
  );
}

function WayRow({ looked, draft, onDraft }: ProfileFormProps) {
  const { list, whole } = looked.facts.ways;
  const count = String(list.length);
  const items = entriesOf(WAYS, list);
  return (
    <Row
      name="Come si unisce"
      origin={originOf(draft.way, undefined)}
      line={
        whole
          ? `GitHub permette ${count} modi.`
          : `Il repository permette ${count} modi, ma questo ramo potrebbe vietarne qualcuno.`
      }
    >
      {(nameId) => (
        <Select
          aria-labelledby={nameId}
          placeholder="Scegli"
          items={items}
          value={draft.way ?? null}
          onValueChange={(way) => {
            onDraft({ ...draft, way: way as Way });
          }}
        >
          {items.map(({ value, label }) => (
            <Select.Option key={value} value={value}>
              {label}
            </Select.Option>
          ))}
        </Select>
      )}
    </Row>
  );
}

function ReleaseRow({ looked: { facts, supposed }, draft, onDraft }: ProfileFormProps) {
  const { release } = draft;
  const flows = workflowsToChoose(facts);
  const items = entriesOf(RELEASES, ['by itself', 'by hand', 'never']);

  function choose(how: Release['how']) {
    // The one that was supposed comes back; any other is for the person to say.
    const again = supposed.release?.how === how ? supposed.release : { how };
    onDraft({ ...draft, release: again as NonNullable<Draft['release']> });
  }

  return (
    <Row
      name="Quando esce una versione"
      origin={originOf(release, supposed.release)}
      line={signsOf(facts)}
    >
      {(nameId) => (
        <Stack rowGap="s">
          <Select
            aria-labelledby={nameId}
            placeholder="Scegli"
            items={items}
            value={release?.how ?? null}
            onValueChange={(how) => {
              choose(how as Release['how']);
            }}
          >
            {items.map(({ value, label }) => (
              <Select.Option
                key={value}
                value={value}
                disabled={value === 'by itself' && workflowsOn(facts).length === 0}
              >
                {label}
              </Select.Option>
            ))}
          </Select>
          {release?.how === 'by itself' && (
            <Select
              aria-label="Workflow che rilascia"
              placeholder="Scegli il workflow"
              items={flows}
              value={'workflow' in release ? release.workflow : null}
              onValueChange={(workflow) => {
                if (workflow !== null) {
                  onDraft({ ...draft, release: { how: 'by itself', workflow } });
                }
              }}
            >
              {flows.map(({ value, label, disabled }) => (
                <Select.Option key={value} value={value} disabled={disabled}>
                  {label}
                </Select.Option>
              ))}
            </Select>
          )}
        </Stack>
      )}
    </Row>
  );
}

function ChecksRow({ looked, draft, onDraft }: ProfileFormProps) {
  const { list, whole } = looked.facts.checks;
  const required = new Set(list.map(({ name }) => name));
  const names = looked.offered.filter((name) => !required.has(name));
  if (names.length === 0) return null;

  const none = whole && list.length === 0;
  let line = 'Contano come quelli di GitHub.';
  if (none) line = 'GitHub non ne richiede. Questi si sono visti sulle ultime PR.';
  if (!whole) line = 'GitHub potrebbe richiederne altri: per ora non si sa.';
  return (
    <Row
      name={none ? 'Controlli che contano' : 'Altri controlli'}
      origin={draft.checks.length === 0 ? 'to choose' : 'chosen'}
      optional
      line={line}
    >
      {(nameId) => (
        <Disclosure defaultOpen={list.length === 0}>
          <Disclosure.Trigger radius="m">Aggiungi un controllo</Disclosure.Trigger>
          <Disclosure.Panel keepMounted>
            <Field.Root>
              <CheckboxGroup
                aria-labelledby={nameId}
                value={[...draft.checks]}
                onValueChange={(checks) => {
                  onDraft({ ...draft, checks });
                }}
              >
                <Stack rowGap="m" hPadding="m" vPadding="m">
                  {names.map((name) => (
                    <Checkbox key={name} value={name} label={name} />
                  ))}
                </Stack>
              </CheckboxGroup>
            </Field.Root>
          </Disclosure.Panel>
        </Disclosure>
      )}
    </Row>
  );
}

function Told({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <Stack direction="row" columnGap="m" rowGap="s" hAlign="space-between" wrap render={<div />}>
      <Text render={<dt />}>{name}</Text>
      <Stack rowGap="s" hAlign="end" render={<dd />}>
        {children}
      </Stack>
    </Stack>
  );
}

/** A number that GitHub told, or as much of it as is known. */
function atLeast(
  { count, whole }: { readonly count: number; readonly whole: boolean },
  none: string,
) {
  if (count === 0) return whole ? none : 'Non si sa';
  return whole ? String(count) : `Almeno ${String(count)}`;
}

function RequiredChecks({ looked: { facts, apps } }: { readonly looked: Looked }) {
  const { list, whole } = facts.checks;
  const count = list.length;
  const appOf = ({ app }: RequiredCheck) =>
    app === undefined ? undefined : (apps[app] ?? `App numero ${String(app)}`);
  return (
    <Told name="Controlli richiesti">
      <Text>{atLeast({ count, whole }, 'Nessuno')}</Text>
      {count > 0 && (
        <Disclosure>
          <Disclosure.Trigger radius="m">
            {count === 1 ? 'Vedi il controllo' : `Vedi i ${String(count)} controlli`}
          </Disclosure.Trigger>
          <Disclosure.Panel keepMounted>
            <Stack rowGap="s" hPadding="m" vPadding="m" render={<ul />}>
              {list.map((check) => (
                <li key={`${check.name} ${String(check.app)}`}>
                  <Text size="s">{check.name}</Text>{' '}
                  <Text size="s" tone="muted">
                    {appOf(check)}
                  </Text>
                </li>
              ))}
            </Stack>
          </Disclosure.Panel>
        </Disclosure>
      )}
    </Told>
  );
}

function ToldByGitHub({ looked, draft }: ProfileFormProps) {
  const { facts } = looked;
  const { ways, checks, approvals, upToDate, account, unhandled } = facts;
  const missing = protectionMissing(facts.protection);
  const neverGreen = checks.whole && checks.list.length + draft.checks.length === 0;
  const [only] = ways.list;
  const lines = notHandled(unhandled.list);
  return (
    <Group title="Dette da GitHub">
      {(missing !== undefined || neverGreen) && (
        <Stack rowGap="s">
          {missing !== undefined && <Text render={<p />}>{missing}</Text>}
          {neverGreen && (
            <Text render={<p />}>Nessuna PR di questo repository sarà detta verde.</Text>
          )}
        </Stack>
      )}
      <Stack rowGap="m" render={<dl />}>
        {ways.list.length < 2 && (
          <Told name="Come si unisce">
            <Text>{only === undefined ? 'Nessuno' : WAYS[only]}</Text>
            {only !== undefined && !ways.whole && (
              <Text size="s" tone="muted">
                Questo ramo potrebbe vietarlo: non si sa.
              </Text>
            )}
          </Told>
        )}
        <RequiredChecks looked={looked} />
        <Told name="Approvazioni richieste">
          <Text>{atLeast(approvals, 'Nessuna')}</Text>
        </Told>
        <Told name="Da aggiornare prima di unire">
          <Text>{upToDate.told ? (upToDate.value ? 'Sì' : 'No') : 'Non si sa'}</Text>
        </Told>
        <Told name="Cosa puoi fare tu">
          <Text>{ACCOUNTS[account]}</Text>
        </Told>
      </Stack>
      {lines.length > 0 && (
        <Surface color={2} radius="m" hPadding="m" vPadding="m">
          <Stack rowGap="s">
            <Title size="6" render={<h3 />}>
              Presente, ma non gestito
            </Title>
            {lines.map((line) => (
              <Text key={line} size="s" render={<p />}>
                {line}
              </Text>
            ))}
          </Stack>
        </Surface>
      )}
    </Group>
  );
}

function Confirm({ looked, base, draft, reading, sending, problem, ...acts }: ProfileFormProps) {
  const reasonId = useId();
  const [first] = whyNotConfirm(looked.facts, draft, looked.offered);
  const stale = reading || acts.onRetry !== undefined || base !== looked.facts.base.name;
  let reason: string | undefined;
  if (first !== undefined) reason = NOT_YET[first];
  if (problem) reason = wordsOf(problem);
  if (reading) reason = 'Leggo le regole di questo ramo';
  return (
    <Stack direction="row" columnGap="m" rowGap="m" vAlign="safe center" wrap>
      <Button
        disabled={stale || first !== undefined}
        loading={sending}
        aria-describedby={reasonId}
        onClick={acts.onConfirm}
      >
        {looked.choices ? 'Conferma' : 'Conferma e aggiungi'}
      </Button>
      {acts.onRetry && !reading && (
        <Button variant="secondary" onClick={acts.onRetry}>
          Riprova
        </Button>
      )}
      <Text size="s" tone="muted" render={<p id={reasonId} role="status" />}>
        {reason}
      </Text>
    </Stack>
  );
}

function Beside({ added }: { readonly added: boolean }) {
  return (
    <Stack rowGap="l">
      <Stack rowGap="s">
        <Title size="6" render={<h2 />}>
          Cosa succede dopo
        </Title>
        <Text size="s" render={<p />}>
          Monster Oven per ora legge soltanto: non avvia e non unisce niente.
        </Text>
      </Stack>
      <Stack rowGap="s">
        <Title size="6" render={<h2 />}>
          Se esci adesso
        </Title>
        <Text size="s" render={<p />}>
          {added
            ? 'Resta il profilo che hai confermato.'
            : 'Non si aggiunge niente. Su GitHub non cambia nulla.'}
        </Text>
      </Stack>
    </Stack>
  );
}

export function ProfileForm(props: ProfileFormProps) {
  const { looked, base, reading, onBack } = props;
  const { facts } = looked;
  const added = looked.choices !== undefined;
  // What is of another branch, or of none, is not shown as if it were of this one.
  const known = !reading && facts.base.name === base && facts.base.is === 'there';
  return (
    <WholePage
      title={titleOf(looked.name, added)}
      sentence={SENTENCE}
      beside={<Beside added={added} />}
      onBack={onBack}
    >
      <Stack rowGap="l">
        <Group title="Da controllare">
          <BaseRow {...props} />
          {known && facts.ways.list.length > 1 && <WayRow {...props} />}
          {known && <ReleaseRow {...props} />}
          {known && <ChecksRow {...props} />}
        </Group>
        <Separator />
        {known && (
          <>
            <ToldByGitHub {...props} />
            <Separator />
          </>
        )}
        <Confirm {...props} />
      </Stack>
    </WholePage>
  );
}
