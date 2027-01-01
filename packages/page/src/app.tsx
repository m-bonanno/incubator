import { isToConfirm, type State } from '@monster-oven/core';
import { useBreakpoints } from '@viraui/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AddRepository, ProfilePage, type One } from './add-repository.tsx';
import {
  beginIdea,
  remove,
  retryJournal,
  setJournalAside,
  toEnvironment,
  toIdea,
  type EnvironmentAct,
} from './ask.ts';
import { Factory } from './factory.tsx';
import { IdeaPage } from './idea-page.tsx';
import { NewIdea, type IdeaDraft } from './new-idea.tsx';
import { readState } from './read-state.ts';
import { namesOf } from './shown-repositories.ts';

const EVERY_MS = 2_000;

type Shown =
  | { readonly page: 'stations'; readonly back?: number | 'add' | 'idea' }
  | { readonly page: 'adding' }
  | { readonly page: 'profile'; readonly one: One }
  | { readonly page: 'new idea' }
  | { readonly page: 'idea'; readonly id: string };

const emptyDraft = (): IdeaDraft => ({ id: crypto.randomUUID(), text: '' });

export function App({ first }: { readonly first: State | undefined }) {
  const [state, setState] = useState(first);
  const [shown, setShown] = useState<Shown>({ page: 'stations' });
  const [chosen, setChosen] = useState<number>();
  // Here, so that it is still there when the person leaves its page and comes back.
  const [draft, setDraft] = useState(emptyDraft);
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

  const onEnvironment = (act: EnvironmentAct) => {
    void toEnvironment(act).then(refresh);
  };
  const toStations = (back: 'idea') => {
    setShown({ page: 'stations', back });
  };

  if (shown.page === 'new idea' && state) {
    const { repositories, environment } = state;
    return (
      <NewIdea
        repositories={repositories}
        names={namesOf(repositories)}
        environment={environment}
        draft={draft}
        onDraft={setDraft}
        onEnvironment={onEnvironment}
        onBegin={async () => {
          const { id, repository, text } = draft;
          if (repository === undefined) return undefined;
          const answer = await beginIdea({ id, repository, text });
          await refresh();
          if ('problem' in answer) return answer.problem;
          setDraft(emptyDraft());
          setShown({ page: 'idea', id });
          return undefined;
        }}
        onBack={() => {
          toStations('idea');
        }}
      />
    );
  }
  const idea = shown.page === 'idea' && state?.ideas.find(({ id }) => id === shown.id);
  if (idea && state) {
    return (
      <IdeaPage
        idea={idea}
        name={namesOf(state.repositories).get(idea.repository) ?? '?'}
        environment={state.environment}
        onEnvironment={onEnvironment}
        onAct={async (act) => {
          const answer = await toIdea(idea.id, act);
          await refresh();
          return 'problem' in answer ? answer.problem : undefined;
        }}
        onBack={() => {
          toStations('idea');
        }}
      />
    );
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
      // Also where the page of an idea goes when the idea is not there any more.
      back={shown.page === 'stations' ? shown.back : 'idea'}
      onNewIdea={() => {
        const one =
          chosen ?? (state?.repositories.length === 1 ? state.repositories[0]?.id : undefined);
        if (draft.repository === undefined) setDraft({ ...draft, repository: one });
        setShown({ page: 'new idea' });
      }}
      onIdea={(id) => {
        setShown({ page: 'idea', id });
      }}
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
