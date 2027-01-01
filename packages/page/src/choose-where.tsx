import { isToConfirm, type RepositoryState } from '@monster-oven/core';
import { Select } from '@viraui/react';
import { useWords } from './languages/speak.tsx';
import { Named } from './named.tsx';

/** The repository that an idea is for. One with rules to confirm again cannot be chosen. */
export function ChooseWhere({
  repositories,
  names,
  chosen,
  onChoose,
}: {
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string>;
  readonly chosen: number | undefined;
  readonly onChoose: (id: number | undefined) => void;
}) {
  const { idea, page } = useWords();
  const nameOf = (one: RepositoryState) => {
    const name = names.get(one.id) ?? one.name;
    return isToConfirm(one) ? idea.toConfirm(name) : name;
  };
  return (
    <Named name={page.repository}>
      {(nameId) => (
        <Select
          aria-labelledby={nameId}
          placeholder={idea.pick}
          items={repositories.map((one) => ({ value: String(one.id), label: nameOf(one) }))}
          value={chosen === undefined ? null : String(chosen)}
          onValueChange={(value) => {
            onChoose(value === null ? undefined : Number(value));
          }}
        >
          {repositories.map((one) => (
            <Select.Option key={one.id} value={String(one.id)} disabled={isToConfirm(one)}>
              {nameOf(one)}
            </Select.Option>
          ))}
        </Select>
      )}
    </Named>
  );
}
