import { Field } from '@base-ui/react/field';
import {
  originOf,
  whyNotConfirm,
  workflowsOn,
  type Change,
  type Choices,
  type Draft,
  type Facts,
  type Looked,
  type Names,
  type Origin,
  type Release,
  type RequiredCheck,
  type Way,
} from '@monster-oven/core';
import {
  Button,
  ButtonLink,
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
import { BeforeAndNow, UntilConfirmed } from './changed-rules.tsx';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';
import { WholePage } from './whole-page.tsx';
import {
  atLeast,
  fileOf,
  notHandled,
  problem as wordsOf,
  protectionMissing,
  signsOf,
  type Problem,
} from './words.ts';

/** The checks that the repository has written itself. */
export interface OwnOfProfile {
  /** Those that run here, when the person has confirmed them. */
  readonly names: readonly string[];
  readonly onOpen: () => void;
}

export interface ProfileFormProps {
  readonly looked: Looked;
  /** Those of the base that was confirmed, also while another one is looked at. */
  readonly changes?: readonly Change[] | undefined;
  /** The page was opened to confirm again: GitHub can have gone back meanwhile. */
  readonly toConfirm?: boolean;
  /** The branch that was asked for: until it is read, `looked` is of the one before. */
  readonly base: string;
  readonly draft: Draft;
  readonly reading: boolean;
  readonly sending: boolean;
  readonly problem?: Problem | undefined;
  /** Only of a repository that was added. */
  readonly own?: OwnOfProfile | undefined;
  /** There only when the rules have to be read again. */
  readonly onRetry?: (() => void) | undefined;
  readonly onBase: (name: string) => void;
  readonly onDraft: (draft: Draft) => void;
  readonly onConfirm: () => void;
  readonly onBack: () => void;
}

const entriesOf = <T extends string>(words: Readonly<Record<T, string>>, only: readonly T[]) =>
  only.map((value) => ({ value, label: words[value] }));

/** What was confirmed for this base, without the rules that have changed since. */
function confirmedOf({
  looked,
  changes = looked.changes ?? [],
}: ProfileFormProps): Partial<Choices> | undefined {
  const { choices, facts, renamed } = looked;
  if (choices?.base !== (renamed?.from ?? facts.base.name)) return undefined;
  const points: Partial<Record<Change['point'], string>> = { ways: 'way', release: 'release' };
  const old = new Set(changes.map(({ point }) => points[point]));
  return Object.fromEntries(Object.entries(choices).filter(([name]) => !old.has(name)));
}

/** The title of the page, and the sentence under it. */
export function headOf(
  { form, changed }: Words,
  name: string,
  is: { readonly added: boolean; readonly changed: boolean; readonly asBefore?: boolean },
): { readonly title: string; readonly sentence: string } {
  if (is.changed) return { title: changed.title(name), sentence: changed.sentence };
  return {
    title: is.added ? form.titleAdded(name) : form.titleNew(name),
    sentence: is.asBefore ? changed.asBefore : is.added ? form.sentenceAdded : form.sentence,
  };
}

/** All those of the branch: one that is off is shown, and cannot be chosen. */
export const workflowsToChoose = ({ form }: Words, { workflows }: Facts) =>
  (workflows.told ? workflows.value : []).map((one) => ({
    value: one.path,
    label: one.off ? form.workflowOff(fileOf(one)) : fileOf(one),
    disabled: one.off,
  }));

function Row({
  name,
  origin,
  optional = false,
  line,
  more = [],
  children,
}: {
  readonly name: string;
  readonly origin: Origin;
  /** Nothing has to be chosen: it does not ask for attention. */
  readonly optional?: boolean;
  readonly line?: string | undefined;
  /** What each of the choices does. */
  readonly more?: readonly string[];
  readonly children: (nameId: string) => ReactNode;
}) {
  const { form } = useWords();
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
              {form.origin[origin]}
            </Chip>
          </Stack>
          {[...(line === undefined ? [] : [line]), ...more].map((one) => (
            <Text key={one} size="s" tone="muted" render={<p />}>
              {one}
            </Text>
          ))}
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
  const { form } = useWords();
  const { facts, renamed, supposed, branches } = looked;
  const read = facts.base.name === base;
  let line: string | undefined;
  if (base === facts.defaultBranch) line = form.baseDefault;
  if (read && facts.base.is === 'gone') line = form.baseGone(base);
  if (read && renamed) line = form.baseRenamed(renamed.from, renamed.to);
  const value = read ? (draft.base ?? null) : base;
  const confirmed = looked.choices?.base;
  const proposed = confirmed === undefined || renamed ? supposed.base : undefined;
  return (
    <Row name={form.base} origin={originOf(value ?? undefined, proposed, confirmed)} line={line}>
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
          <Combobox.Input placeholder={form.searchBranch} />
          <Combobox.Popup>
            <Combobox.Empty>{form.noBranch}</Combobox.Empty>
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

function WayRow(props: ProfileFormProps) {
  const { looked, draft, onDraft } = props;
  const { form } = useWords();
  const { list, whole } = looked.facts.ways;
  const items = entriesOf(form.ways, list);
  return (
    <Row
      name={form.way}
      origin={originOf(draft.way, undefined, confirmedOf(props)?.way)}
      line={whole ? form.waysAllowed(list.length) : form.waysPerhaps(list.length)}
      more={list.map((way) => form.wayDoes(form.ways[way], form.waysDo[way]))}
    >
      {(nameId) => (
        <Select
          aria-labelledby={nameId}
          placeholder={form.pick}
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

function ReleaseRow(props: ProfileFormProps) {
  const {
    looked: { facts, supposed },
    draft,
    onDraft,
  } = props;
  const words = useWords();
  const confirmed = confirmedOf(props);
  const { form } = words;
  const { release } = draft;
  const flows = workflowsToChoose(words, facts);
  const items = entriesOf(form.releases, ['by itself', 'by hand', 'never']);

  function choose(how: Release['how']) {
    // The one that was supposed comes back; any other is for the person to say.
    const again = supposed.release?.how === how ? supposed.release : { how };
    onDraft({ ...draft, release: again as NonNullable<Draft['release']> });
  }

  return (
    <Row
      name={form.release}
      origin={originOf(release, confirmed ? undefined : supposed.release, confirmed?.release)}
      line={signsOf(words, facts)}
    >
      {(nameId) => (
        <Stack rowGap="s">
          <Select
            aria-labelledby={nameId}
            placeholder={form.pick}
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
              aria-label={form.workflow}
              placeholder={form.pickWorkflow}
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

function NamesRow(props: ProfileFormProps) {
  const { looked, draft, onDraft } = props;
  const { form } = useWords();
  const items = entriesOf(form.namesAre, ['conventional', 'free']);
  const { names } = draft;
  const confirmed = confirmedOf(props)?.names;
  return (
    <Row
      name={form.names}
      origin={originOf(names, confirmed ? undefined : looked.supposed.names, confirmed)}
      line={names && form.namesLike[names]}
    >
      {(nameId) => (
        <Select
          aria-labelledby={nameId}
          placeholder={form.pick}
          items={items}
          value={names ?? null}
          onValueChange={(chosen) => {
            onDraft({ ...draft, names: chosen as Names });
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

function ChecksRow(props: ProfileFormProps) {
  const { looked, draft, onDraft } = props;
  const { form } = useWords();
  const confirmed = confirmedOf(props)?.checks;
  const isConfirmed =
    confirmed?.length === draft.checks.length &&
    draft.checks.every((name) => confirmed.includes(name));
  const { list, whole } = looked.facts.checks;
  const required = new Set(list.map(({ name }) => name));
  const names = looked.offered.filter((name) => !required.has(name));
  if (names.length === 0) return null;

  const none = whole && list.length === 0;
  let line = form.checksCount;
  if (none) line = form.checksNone;
  if (!whole) line = form.checksPerhaps;
  return (
    <Row
      name={none ? form.checksThatCount : form.otherChecks}
      origin={isConfirmed ? 'confirmed' : draft.checks.length === 0 ? 'to choose' : 'chosen'}
      optional
      line={line}
    >
      {(nameId) => (
        <Disclosure defaultOpen={list.length === 0}>
          <Disclosure.Trigger radius="m">{form.addCheck}</Disclosure.Trigger>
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

function OwnRow({ names, onOpen }: OwnOfProfile) {
  const { trial } = useWords();
  return (
    <Row
      name={trial.row}
      origin={names.length === 0 ? 'to choose' : 'chosen'}
      optional
      line={names.length === 0 ? trial.rowText : trial.rowChosen(names.join(', '))}
    >
      {() => (
        <Button variant="secondary" onClick={onOpen}>
          {trial.rowSee}
        </Button>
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

function RequiredChecks({ looked: { facts, apps } }: { readonly looked: Looked }) {
  const { form } = useWords();
  const { list, whole } = facts.checks;
  const count = list.length;
  const appOf = ({ app }: RequiredCheck) =>
    app === undefined ? undefined : (apps[app] ?? form.app(app));
  return (
    <Told name={form.requiredChecks}>
      <Text>{atLeast(form, { count, whole }, form.noChecks)}</Text>
      {count > 0 && (
        <Disclosure>
          <Disclosure.Trigger radius="m">{form.seeChecks(count)}</Disclosure.Trigger>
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
  const words = useWords();
  const { form } = words;
  const { facts } = looked;
  const { ways, checks, approvals, upToDate, account, unhandled } = facts;
  const missing = protectionMissing(words, facts.protection);
  const neverGreen = checks.whole && checks.list.length + draft.checks.length === 0;
  const [only] = ways.list;
  const lines = notHandled(words, unhandled.list);
  return (
    <Group title={form.toldByGitHub}>
      {(missing !== undefined || neverGreen) && (
        <Stack rowGap="s">
          {missing !== undefined && <Text render={<p />}>{missing}</Text>}
          {neverGreen && <Text render={<p />}>{form.neverGreen}</Text>}
        </Stack>
      )}
      <Stack rowGap="m" render={<dl />}>
        {ways.list.length < 2 && (
          <Told name={form.way}>
            <Text>{only === undefined ? form.noWay : form.ways[only]}</Text>
            {only !== undefined && !ways.whole && (
              <Text size="s" tone="muted">
                {form.wayPerhaps}
              </Text>
            )}
          </Told>
        )}
        <RequiredChecks looked={looked} />
        <Told name={form.approvals}>
          <Text>{atLeast(form, approvals, form.noApprovals)}</Text>
        </Told>
        <Told name={form.upToDate}>
          <Text>{upToDate.told ? (upToDate.value ? form.yes : form.no) : form.unknown}</Text>
        </Told>
        <Told name={form.account}>
          <Text>{form.accounts[account]}</Text>
        </Told>
      </Stack>
      {lines.length > 0 && (
        <Surface color={2} radius="m" hPadding="m" vPadding="m">
          <Stack rowGap="s">
            <Title size="6" render={<h3 />}>
              {form.notHandled}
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

function Confirm(props: ProfileFormProps & { readonly changed: boolean }) {
  const { looked, base, draft, reading, sending, problem, changed, ...acts } = props;
  const words = useWords();
  const { form } = words;
  const again = changed ? words.changed.confirm : form.confirm;
  const reasonId = useId();
  const [first] = whyNotConfirm(looked.facts, draft, looked.offered);
  const stale = reading || acts.onRetry !== undefined || base !== looked.facts.base.name;
  let reason: string | undefined;
  if (first !== undefined) reason = form.notYet[first];
  if (problem) reason = wordsOf(words, problem);
  if (reading) reason = form.readingBranch;
  return (
    <Stack direction="row" columnGap="m" rowGap="m" vAlign="safe center" wrap>
      <Button
        disabled={stale || first !== undefined}
        loading={sending}
        aria-describedby={reasonId}
        onClick={acts.onConfirm}
      >
        {looked.choices ? again : form.confirmNew}
      </Button>
      {changed && (
        <ButtonLink
          variant="secondary"
          href={`https://github.com/${looked.name}`}
          target="_blank"
          rel="noreferrer"
        >
          {words.changed.open}
        </ButtonLink>
      )}
      {acts.onRetry && !reading && (
        <Button variant="secondary" onClick={acts.onRetry}>
          {words.page.again}
        </Button>
      )}
      <Text size="s" tone="muted" render={<p id={reasonId} role="status" />}>
        {reason}
      </Text>
    </Stack>
  );
}

function Beside({ added, changed }: { readonly added: boolean; readonly changed: boolean }) {
  const { form } = useWords();
  return (
    <Stack rowGap="l">
      {changed ? (
        <UntilConfirmed />
      ) : (
        <Stack rowGap="s">
          <Title size="6" render={<h2 />}>
            {form.next}
          </Title>
          <Text size="s" render={<p />}>
            {form.nextText}
          </Text>
        </Stack>
      )}
      <Stack rowGap="s">
        <Title size="6" render={<h2 />}>
          {form.leave}
        </Title>
        <Text size="s" render={<p />}>
          {added ? form.leaveAdded : form.leaveNew}
        </Text>
      </Stack>
    </Stack>
  );
}

export function ProfileForm(props: ProfileFormProps) {
  const words = useWords();
  const { form } = words;
  const { looked, base, reading, toConfirm = false, own, onBack } = props;
  const { changes = looked.changes ?? [] } = props;
  const { facts } = looked;
  const added = looked.choices !== undefined;
  const changed = changes.length > 0;
  // What is of another branch, or of none, is not shown as if it were of this one.
  const known = !reading && facts.base.name === base && facts.base.is === 'there';
  return (
    <WholePage
      {...headOf(words, looked.name, { added, changed, asBefore: toConfirm })}
      beside={<Beside added={added} changed={changed} />}
      onBack={onBack}
    >
      <Stack rowGap="l">
        {changed && (
          <>
            <BeforeAndNow changes={changes} />
            <Separator />
          </>
        )}
        <Group title={added && !changed ? form.yourChoices : form.toCheck}>
          <BaseRow {...props} />
          {known && facts.ways.list.length > 1 && <WayRow {...props} />}
          {known && <ReleaseRow {...props} />}
          {known && <NamesRow {...props} />}
          {known && <ChecksRow {...props} />}
          {own && <OwnRow {...own} />}
        </Group>
        <Separator />
        {known && (
          <>
            <ToldByGitHub {...props} />
            <Separator />
          </>
        )}
        <Confirm {...props} changed={changed} />
      </Stack>
    </WholePage>
  );
}
