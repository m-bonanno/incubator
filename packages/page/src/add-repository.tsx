import type { Change, Draft, Looked } from '@monster-oven/core';
import { Button, Stack, Text } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import { askMine, confirm, look } from './ask.ts';
import { ChooseRepository, type Mine } from './choose-repository.tsx';
import { choicesOf, draftOf, redraft } from './draft.ts';
import { useWords } from './languages/speak.tsx';
import { headOf, ProfileForm, type OwnOfProfile } from './profile-form.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

export interface One {
  readonly id: number;
  readonly name: string;
  /** It was so when its profile was opened. */
  readonly toConfirm?: boolean;
}

export function ProfilePage({
  one: { id, name, toConfirm = false },
  added,
  own,
  onBack,
  onConfirmed,
}: {
  readonly one: One;
  readonly added: boolean;
  readonly own?: OwnOfProfile;
  readonly onBack: () => void;
  readonly onConfirmed: () => void;
}) {
  const words = useWords();
  const [read, setRead] = useState<{ readonly looked: Looked; readonly draft: Draft }>();
  const [changes, setChanges] = useState<readonly Change[]>();
  const [base, setBase] = useState<string>();
  const [busy, setBusy] = useState<'reading' | 'sending' | undefined>('reading');
  const [problem, setProblem] = useState<Problem>();
  const [again, setAgain] = useState(false);
  const latest = useRef(0);

  /** Only the last one that was asked for is shown. */
  async function readRules(asked: string | undefined, why?: Problem) {
    latest.current += 1;
    const turn = latest.current;
    setBase(asked);
    setBusy('reading');
    setProblem(undefined);
    setAgain(false);
    const answer = await look(id, asked);
    if (turn !== latest.current) return;
    setBusy(undefined);
    if ('problem' in answer) {
      setProblem(answer.problem);
      setAgain(true);
      return;
    }
    const looked = answer.value;
    setRead((before) => ({
      looked,
      draft: before ? redraft(before.draft, before.looked, looked) : draftOf(looked),
    }));
    // A look at another base says nothing of what was confirmed.
    if (asked === undefined || asked === looked.choices?.base) setChanges(looked.changes);
    setBase(looked.facts.base.name);
    setProblem(why);
  }

  async function send({ looked, draft }: NonNullable<typeof read>) {
    const choices = choicesOf(draft, looked);
    if (!choices) return;
    setBusy('sending');
    setProblem(undefined);
    const answer = await confirm({ id, seen: looked.seen, choices });
    setBusy(undefined);
    if (!('problem' in answer)) onConfirmed();
    else if (answer.problem.kind === 'look again') await readRules(base, answer.problem);
    else setProblem(answer.problem);
  }

  useEffect(() => {
    void readRules(undefined);
    // Once, when the page opens: later reads are asked for by the person.
  }, []);

  const retry = () => void readRules(base);
  if (!read) {
    return (
      <WholePage {...headOf(words, name, { added, changed: toConfirm })} onBack={onBack}>
        <Stack rowGap="m" hAlign="start">
          <Text render={<p role="status" />}>
            {problem ? wordsOf(words, problem) : words.form.readingRepository}
          </Text>
          {again && <Button onClick={retry}>{words.page.again}</Button>}
        </Stack>
      </WholePage>
    );
  }
  return (
    <ProfileForm
      looked={read.looked}
      changes={changes}
      toConfirm={toConfirm}
      own={own}
      draft={read.draft}
      base={base ?? read.looked.facts.base.name}
      reading={busy === 'reading'}
      sending={busy === 'sending'}
      problem={problem}
      onRetry={again ? retry : undefined}
      onBase={(asked) => void readRules(asked)}
      onDraft={(draft) => {
        setRead({ ...read, draft });
        setProblem(undefined);
      }}
      onConfirm={() => void send(read)}
      onBack={onBack}
    />
  );
}

export function AddRepository({
  onLeave,
  onAdded,
}: {
  readonly onLeave: () => void;
  readonly onAdded: (id: number) => void;
}) {
  const [mine, setMine] = useState<Mine>();
  const [problem, setProblem] = useState<Problem>();
  const [one, setOne] = useState<One>();

  async function readThem() {
    setProblem(undefined);
    const answer = await askMine();
    if ('problem' in answer) setProblem(answer.problem);
    else setMine(answer.value);
  }

  useEffect(() => {
    void readThem();
  }, []);

  if (one) {
    return (
      <ProfilePage
        one={one}
        added={false}
        onBack={() => {
          setOne(undefined);
        }}
        onConfirmed={() => {
          onAdded(one.id);
        }}
      />
    );
  }
  return (
    <ChooseRepository
      mine={mine}
      problem={problem}
      onChoose={setOne}
      onRetry={() => void readThem()}
      onBack={onLeave}
    />
  );
}
