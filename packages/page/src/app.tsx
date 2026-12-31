import { isToConfirm, type State } from '@monster-oven/core';
import { useBreakpoints } from '@viraui/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AddRepository, ProfilePage, type One } from './add-repository.tsx';
import { remove, retryJournal, setJournalAside } from './ask.ts';
import { Factory } from './factory.tsx';
import { readState } from './read-state.ts';

const EVERY_MS = 2_000;

type Shown =
  | { readonly page: 'stations'; readonly back?: number | 'add' }
  | { readonly page: 'adding' }
  | { readonly page: 'profile'; readonly one: One };

export function App({ first }: { readonly first: State | undefined }) {
  const [state, setState] = useState(first);
  const [shown, setShown] = useState<Shown>({ page: 'stations' });
  const [chosen, setChosen] = useState<number>();
  const wide = useBreakpoints('wide');
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    latest.current += 1;
    const turn = latest.current;
    const next = await readState();
    // One that was asked for before an act does not hide what the act did.
    if (turn === latest.current)
      setState((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    return next;
  }, []);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), EVERY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refresh]);

  async function leave(back: number | 'add') {
    await refresh();
    setShown({ page: 'stations', back });
  }

  if (shown.page === 'adding') {
    return (
      <AddRepository
        onLeave={() => {
          setShown({ page: 'stations', back: 'add' });
        }}
        onAdded={(id) => {
          setChosen(id);
          void leave('add');
        }}
      />
    );
  }
  if (shown.page === 'profile') {
    const { one } = shown;
    return (
      <ProfilePage
        one={one}
        added
        onBack={() => {
          setShown({ page: 'stations', back: one.id });
        }}
        onConfirmed={() => void leave(one.id)}
      />
    );
  }
  return (
    <Factory
      state={state}
      wide={wide}
      chosen={chosen}
      onChoose={(id) => {
        setChosen(id);
        // Or the focus would go back to its menu each time it is chosen.
        setShown({ page: 'stations' });
      }}
      back={shown.back}
      onAdd={() => {
        setShown({ page: 'adding' });
      }}
      onProfile={(repository) => {
        const { id, name } = repository;
        setShown({ page: 'profile', one: { id, name, toConfirm: isToConfirm(repository) } });
      }}
      onRemove={async (id) => {
        const answer = await remove(id);
        await refresh();
        return 'problem' in answer ? answer.problem : undefined;
      }}
      onJournal={async (act) => {
        await (act === 'set aside' ? setJournalAside() : retryJournal());
        // Not the answer: it can have been well before the press.
        return (await refresh())?.journal === 'usable';
      }}
    />
  );
}
