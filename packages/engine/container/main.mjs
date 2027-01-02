import { createInterface } from 'node:readline';
import { createSdkMcpServer, query, tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { createInterview, withMaterial } from './interview.ts';
import { createLead } from './lead.ts';
import { LIMITS } from './limits.ts';
import { PULL_TEXT } from './pull-text.ts';
import { REVIEW, REVIEWER } from './review.ts';
import { SMALL_ISSUE } from './small-issue.ts';
import { WHY } from './why.ts';

// The engine is at the other end. When it ends, however it ends, so does all that is in here:
// nothing uses the person's plan with nobody there.
const lines = createInterface({ input: process.stdin });
lines.on('close', () => process.exit(0));
const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);

const text = (most) => z.string().trim().min(1).max(most);
const place = z.number().int().min(1);
const interview = createInterview(tell);
const title = (what) => text(LIMITS.title).describe(what);
const IDEA =
  'The name of the whole idea, in two to six words of the language that the program names. Always the same: not the subject of this question';
const ask = (named) =>
  tool(
    'ask',
    'Shows one question to the person, on their page. Then end the turn.',
    {
      title: title(named),
      question: text(LIMITS.question).describe('One question, in plain words'),
      why: text(LIMITS.why).describe('Why you recommend the first option'),
      options: z
        .array(
          z.object({
            label: text(LIMITS.option),
            description: z.string().trim().max(LIMITS.description).default(''),
          }),
        )
        .min(1)
        .max(LIMITS.options)
        .describe('The answers to choose from, the one you recommend first'),
    },
    async (what) => interview.ask(what),
  );
const proposeIssues = tool(
  'propose_issues',
  'Shows the issues to the person, to read before they are created. Then end the turn.',
  {
    title: title(IDEA),
    issues: z
      .array(
        z.object({
          title: text(LIMITS.issueTitle),
          body: text(LIMITS.body).describe('GitHub Markdown'),
          after: z
            .array(place)
            .max(LIMITS.issues)
            .default([])
            .describe('The places in this list, from 1, of the issues that it comes after'),
        }),
      )
      .max(LIMITS.issues),
    existing: z
      .array(z.object({ number: place, why: text(LIMITS.why) }))
      .max(LIMITS.existing)
      .default([])
      .describe('Issues of the repository that cover the idea already, or a part of it'),
    none: z
      .string()
      .trim()
      .max(LIMITS.why)
      .default('')
      .describe('Why there is nothing to create, only when there is not'),
  },
  async (what) => interview.propose(what),
);
const giveUp = tool(
  'give_up',
  'Tells the person why you do not go on with the issue. Then end the turn.',
  {
    why: z.enum(['no test', 'larger', 'blocked']),
    words: text(LIMITS.why).describe(
      'What stops you and what can be done, in the language that the program names and in plain words',
    ),
  },
  async (what) => interview.giveUp(what),
);

const giveSolution = tool(
  'give_solution',
  'For task 1.3 alone: tells the person how you put the change on the repository as it is now.',
  {
    words: text(LIMITS.why).describe(
      'What the two had changed both and what you kept of each, in the language that the program names and in plain words',
    ),
  },
  async ({ words }) => interview.solve(words),
);

const giveAnswer = tool(
  'give_answer',
  'For task 1.4 alone: answers the person, who has asked for a change of the finished work.',
  {
    words: text(LIMITS.why).describe(
      'What you changed for what they asked, or why you changed nothing, in the language that the program names and in plain words. They know nothing of what the program told you',
    ),
    notTried: z
      .string()
      .trim()
      .max(LIMITS.why)
      .default('')
      .describe('What you could not try of what you changed. Empty when nothing was left out'),
    notTriedInPull: z
      .string()
      .trim()
      .max(LIMITS.why)
      .default('')
      .describe('`notTried` in the language of the repository, for the pull request'),
  },
  async (what) => interview.answer(what),
);

const giveReason = tool(
  'give_reason',
  'Tells the person what does not go. Then end the turn.',
  {
    words: text(LIMITS.why).describe(
      'What does not go and what you tried, in the language that the program names and in plain words',
    ),
  },
  async ({ words }) => interview.reason(words),
);

const giveReview = tool(
  'give_review',
  'Gives all that the review found. Then end the turn.',
  {
    findings: z
      .array(
        z.object({
          where: text(LIMITS.where).describe(
            'The file in the repository, and its line: src/a.ts:12',
          ),
          what: text(LIMITS.why).describe('What goes wrong, and when'),
          inPull: z
            .string()
            .trim()
            .max(LIMITS.why)
            .default('')
            .describe(
              'For one that is left: `what` in the language of the repository, for the pull request',
            ),
          serious: z.boolean().describe('The change should not be merged with it'),
          is: z.enum(['fixed', 'left']).describe('`fixed` only when the files have the fix now'),
          why: text(LIMITS.why).describe('What you did about it, or why you left it'),
        }),
      )
      .max(LIMITS.findings),
    notTried: z
      .string()
      .trim()
      .max(LIMITS.why)
      .default('')
      .describe(
        'What you or the reviewer could not look at or try. Empty when nothing was left out',
      ),
    notTriedInPull: z
      .string()
      .trim()
      .max(LIMITS.why)
      .default('')
      .describe('`notTried` in the language of the repository, for the pull request'),
  },
  async (what) => interview.review(what),
);
const giveText = tool(
  'give_text',
  'Gives the title and the description of the pull request. Then end the turn.',
  {
    title: text(LIMITS.pullTitle).describe('One line, with no # before it'),
    body: text(LIMITS.body).describe('GitHub Markdown, without the title'),
    language: z.enum(['it', 'en', 'other']).describe('The language in which you wrote them'),
  },
  async (what) => interview.write(what),
);

/** What each kind of session can do. What is not here is refused without asking. */
const KINDS = {
  interview: {
    append: withMaterial,
    page: [ask(IDEA), proposeIssues],
    own: ['Read', 'Glob', 'Grep'],
  },
  issue: {
    append: () => SMALL_ISSUE,
    page: [
      ...[ask('The subject of the question, in two to six words'), giveUp],
      ...[giveSolution, giveAnswer],
    ],
    own: ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash'],
  },
  review: {
    append: () => REVIEW,
    page: [giveReview],
    own: ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash', 'Agent'],
    agents: { reviewer: REVIEWER },
  },
  // It goes on with the session of any of the others, and can change nothing of what that did.
  why: {
    append: () => WHY,
    page: [giveReason],
    own: ['Read', 'Glob', 'Grep'],
  },
  text: {
    append: () => PULL_TEXT,
    page: [giveText],
    // Its skill calls others, for the words.
    own: ['Read', 'Glob', 'Grep', 'Write', 'Bash', 'Skill'],
  },
};

const lead = createLead({
  tell,
  start: ({ session, does, resume, model, material }, prompt) => {
    const { append, page, own, agents } = KINDS[does];
    return query({
      prompt,
      options: {
        cwd: '/work/repository',
        pathToClaudeCodeExecutable: '/usr/local/bin/claude',
        model,
        ...(resume ? { resume: session } : { sessionId: session }),
        // Not the repository's own settings: its hooks would run.
        settingSources: ['user'],
        systemPrompt: { type: 'preset', preset: 'claude_code', append: append(material) },
        mcpServers: { page: createSdkMcpServer({ name: 'page', version: '1.0.0', tools: page }) },
        strictMcpConfig: true,
        tools: own,
        ...(agents && { agents }),
        // A turn ends only once all that it has started has ended.
        env: { ...process.env, CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' },
        allowedTools: [...own, ...page.map(({ name }) => `mcp__page__${name}`)],
        permissionMode: 'dontAsk',
        maxTurns: 100,
      },
    });
  },
});
lines.on('line', (line) => {
  const what = JSON.parse(line);
  if (what.do === 'say') interview.next();
  lead.hear(what);
});
