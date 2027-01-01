import { createInterface } from 'node:readline';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { createLead } from './lead.ts';

// The engine is at the other end. When it ends, however it ends, so does all that is in here:
// nothing uses the person's plan with nobody there.
const lines = createInterface({ input: process.stdin });
lines.on('close', () => process.exit(0));

const lead = createLead({
  tell: (what) => process.stdout.write(`${JSON.stringify(what)}\n`),
  start: ({ session, resume, model }, prompt) =>
    query({
      prompt,
      options: {
        cwd: '/work/repository',
        pathToClaudeCodeExecutable: '/usr/local/bin/claude',
        model,
        ...(resume ? { resume: session } : { sessionId: session }),
        // Not the repository's own settings: its hooks would run.
        settingSources: ['user'],
        strictMcpConfig: true,
        tools: ['Read', 'Glob', 'Grep'],
        permissionMode: 'dontAsk',
      },
    }),
});
lines.on('line', (line) => lead.hear(JSON.parse(line)));
