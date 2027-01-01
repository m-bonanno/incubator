import type { IdeaNow, IdeaState, Proposal } from '@monster-oven/core';

export const question = {
  id: 'made-up-question',
  title: 'TITLE',
  question: 'ASKED <b>now</b>',
  why: 'BECAUSE',
  options: [
    { label: 'FIRST', description: 'DESCRIBED' },
    { label: 'SECOND', description: '' },
  ],
};

export const proposal: Proposal = {
  id: 'made-up-proposal',
  issues: [
    { id: 'a', title: 'LIST', body: 'BODY <script>x</script>', after: [] },
    { id: 'b', title: 'BUTTON', body: 'NEEDS #{1}', after: [1] },
  ],
  existing: [
    {
      ...{ number: 41, title: 'THERE', open: false, why: 'COVERS' },
      url: 'https://github.com/acme/shop/issues/41',
    },
  ],
  none: '',
};
const createdAs = (number: number) => ({
  number,
  url: `https://github.com/acme/shop/issues/${String(number)}`,
});
export const halfCreated: Proposal = {
  ...proposal,
  issues: proposal.issues.map((one, at) => (at === 0 ? { ...one, created: createdAs(69) } : one)),
};
export const allCreated: Proposal = {
  ...proposal,
  issues: proposal.issues.map((one, at) => ({ ...one, created: createdAs(69 + at) })),
};

export const ideaIn = (now: IdeaNow, more: Partial<IdeaState> = {}): IdeaState => ({
  ...{ id: 'made-up-idea', repository: 1, name: 'acme/orto', text: 'WRITTEN', title: 'TITLE', now },
  decided: [{ question: 'BEFORE', answer: 'ANSWERED' }],
  ...more,
});
