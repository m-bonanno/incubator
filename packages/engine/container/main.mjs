import { createInterface } from 'node:readline';
import { createSdkMcpServer, query, tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { createInterview, withMaterial } from './interview.ts';
import { createLead } from './lead.ts';
import { LIMITS } from './limits.ts';

// The engine is at the other end. When it ends, however it ends, so does all that is in here:
// nothing uses the person's plan with nobody there.
const lines = createInterface({ input: process.stdin });
lines.on('close', () => process.exit(0));
const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);

const text = (most) => z.string().trim().min(1).max(most);
const place = z.number().int().min(1);
const interview = createInterview(tell);
const tools = createSdkMcpServer({
  name: 'page',
  version: '1.0.0',
  tools: [
    tool(
      'ask',
      'Shows one question to the person, on their page. Then end the turn.',
      {
        title: text(LIMITS.title).describe(
          'The name of the whole idea, in two to six words of its own language. Always the same: not the subject of this question',
        ),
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
    ),
    tool(
      'propose_issues',
      'Shows the issues to the person, to read before they are created. Then end the turn.',
      {
        title: text(LIMITS.title).describe(
          'The name of the whole idea, in two to six words of its own language. Always the same: not the subject of this question',
        ),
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
    ),
  ],
});

const lead = createLead({
  tell,
  start: ({ session, resume, model, material }, prompt) =>
    query({
      prompt,
      options: {
        cwd: '/work/repository',
        pathToClaudeCodeExecutable: '/usr/local/bin/claude',
        model,
        ...(resume ? { resume: session } : { sessionId: session }),
        // Not the repository's own settings: its hooks would run.
        settingSources: ['user'],
        systemPrompt: { type: 'preset', preset: 'claude_code', append: withMaterial(material) },
        mcpServers: { page: tools },
        strictMcpConfig: true,
        tools: ['Read', 'Glob', 'Grep'],
        allowedTools: ['mcp__page__ask', 'mcp__page__propose_issues'],
        permissionMode: 'dontAsk',
        maxTurns: 100,
      },
    }),
});
lines.on('line', (line) => {
  const what = JSON.parse(line);
  if (what.do === 'say') interview.next();
  lead.hear(what);
});
