import type { RepositoryState } from '@monster-oven/core';
import {
  Button,
  Chip,
  Grid,
  IconButton,
  Select,
  SROnly,
  Stack,
  Surface,
  Text,
  Title,
} from '@viraui/react';
import { Plus, TriangleAlert } from 'lucide-react';
import type { Ref } from 'react';
import logo from '../../../docs/brand/logo.svg';
import { lookOfPulls, PAGE } from './page-words.ts';
import { countsOf } from './shown-repositories.ts';

export interface SidebarProps {
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string>;
  /** Undefined is all of them. */
  readonly chosen: number | undefined;
  readonly onChoose: (id: number | undefined) => void;
  readonly onAdd: () => void;
  readonly add: Ref<HTMLButtonElement>;
  readonly addFocused: boolean;
}

interface Row {
  readonly id: number | undefined;
  readonly name: string;
  readonly look: number;
  readonly unreadable: boolean;
}

function rowsOf({ repositories, names }: SidebarProps): readonly Row[] {
  const rows = repositories.map((one) => ({
    id: one.id,
    name: names.get(one.id) ?? one.name,
    look: countsOf([one]).look ?? 0,
    unreadable: one.failure !== undefined,
  }));
  const all = { id: undefined, name: PAGE.all, look: countsOf(repositories).look ?? 0 };
  return rows.length > 1 ? [{ ...all, unreadable: false }, ...rows] : rows;
}

const Logo = () => (
  <Stack minWidth="36px" maxWidth="36px">
    <img src={logo} alt="" />
  </Stack>
);

function Choice({
  row: { id, name, look, unreadable },
  current,
  onChoose,
}: {
  readonly row: Row;
  readonly current: boolean;
  readonly onChoose: SidebarProps['onChoose'];
}) {
  return (
    <Surface
      radius="m"
      hPadding="m"
      vPadding="s"
      hoverColor={2}
      {...(current && { color: 3 })}
      render={
        <Stack
          direction="row"
          columnGap="s"
          hAlign="space-between"
          vAlign="safe center"
          fullWidth
          render={
            <button
              type="button"
              className="choice"
              aria-current={current ? 'page' : undefined}
              onClick={() => {
                onChoose(id);
              }}
            />
          }
        />
      }
    >
      <Text lineHeight="m" align="start" {...(current && { weight: 'semibold' })}>
        {name}
      </Text>
      {unreadable && (
        <>
          <TriangleAlert size={16} aria-hidden="true" />
          <SROnly>, {PAGE.notReadable}</SROnly>
        </>
      )}
      {look > 0 && (
        <Chip variant="red">
          <span aria-hidden="true">{look}</span>
          <SROnly>, {lookOfPulls(look)}</SROnly>
        </Chip>
      )}
    </Surface>
  );
}

export function Sidebar(props: SidebarProps) {
  const { chosen, onChoose, onAdd, add, addFocused } = props;
  const rows = rowsOf(props);
  return (
    <Surface
      color={1}
      border="right"
      hPadding="m"
      vPadding="l"
      className="sidebar"
      render={<nav aria-label="Repository" />}
    >
      <Stack rowGap="l">
        <Stack direction="row" columnGap="s" vAlign="safe center">
          <Logo />
          <Title size="5" render={<span />}>
            Monster Oven
          </Title>
        </Stack>
        {rows.length > 0 && (
          <>
            <Stack rowGap="s" hPadding={[0, 0]} render={<ul aria-label="Repository" />}>
              {rows.map((row) => (
                <Stack key={row.id ?? 'all'} hAlign="stretch" render={<li />}>
                  <Choice row={row} current={row.id === chosen} onChoose={onChoose} />
                </Stack>
              ))}
            </Stack>
            <Stack direction="row">
              <Button
                ref={add}
                size="s"
                variant="flat"
                addon={<Plus />}
                autoFocus={addFocused}
                onClick={onAdd}
              >
                {PAGE.add}
              </Button>
            </Stack>
          </>
        )}
      </Stack>
    </Surface>
  );
}

const ALL = 'all';

/** In place of the sidebar, where there is no room for it. */
export function TopBar(props: SidebarProps) {
  const { chosen, onChoose, onAdd, add, addFocused } = props;
  const rows = rowsOf(props);
  const valueOf = (id: number | undefined) => (id === undefined ? ALL : String(id));
  const textOf = ({ name, look }: Row) => (look > 0 ? `${name}, ${lookOfPulls(look)}` : name);
  return (
    <Surface
      color={1}
      border="bottom"
      hPadding="m"
      vPadding="s"
      render={<nav aria-label="Repository" />}
    >
      <Stack direction="row" columnGap="m" hAlign="space-between" vAlign="safe center">
        <Stack direction="row" columnGap="s" vAlign="safe center" minWidth="0">
          <Logo />
          {rows.length > 0 && (
            <Grid templateColumns="minmax(0, auto)">
              <Select
                aria-label="Repository"
                value={valueOf(chosen)}
                items={rows.map((row) => ({ value: valueOf(row.id), label: textOf(row) }))}
                onValueChange={(value) => {
                  onChoose(value === ALL ? undefined : Number(value));
                }}
              >
                {rows.map((row) => (
                  <Select.Option key={valueOf(row.id)} value={valueOf(row.id)}>
                    {textOf(row)}
                  </Select.Option>
                ))}
              </Select>
            </Grid>
          )}
        </Stack>
        {rows.length > 0 && (
          <IconButton
            ref={add}
            variant="secondary"
            icon={<Plus />}
            aria-label={PAGE.add}
            autoFocus={addFocused}
            onClick={onAdd}
          />
        )}
      </Stack>
    </Surface>
  );
}
