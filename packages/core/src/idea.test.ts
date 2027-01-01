import { expect, it } from 'vitest';
import { bodyOf, type IdeaIssue } from './idea.ts';

const issue = (more: Partial<IdeaIssue>): IdeaIssue => ({
  id: 'made-up',
  title: 'Made up',
  body: 'Words',
  after: [],
  ...more,
});
const two = [issue({ created: { number: 69, url: '' } }), issue({ title: 'Other' })];

it('names the issues that came before by their number', () => {
  const third = issue({ body: 'Comes after #{1} and #{2}, like #{1}. Not #{9}.', after: [1, 2] });
  expect(bodyOf(third, two)).toBe('Comes after #69 and «Other», like #69. Not #{9}.');
});

it('adds those that the text does not name', () => {
  expect(bodyOf(issue({ after: [1] }), two)).toBe('Words\n\nAfter #69.');
});
