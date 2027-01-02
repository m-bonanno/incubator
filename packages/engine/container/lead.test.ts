import type { FromLead } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { createLead, type Message, type Said } from './lead.ts';

const BEGIN = {
  do: 'begin',
  does: 'interview',
  session: '00000000-0000-4000-8000-000000000001',
  resume: false,
  model: 'made-up',
  skill: 'grill-me',
  material: '',
} as const;
const done: Message = { type: 'result', is_error: false, terminal_reason: 'completed' };

/** A made-up run of the Agent SDK, which says what the test tells it. */
function made(commands: readonly string[] | Error = ['grill-me', 'other']) {
  const told: FromLead[] = [];
  const heard: string[] = [];
  const waiting: (Message | 'end' | Error)[] = [];
  let wake: () => void = () => undefined;
  const interrupt = vi.fn(() => Promise.resolve());
  async function* messages() {
    for (;;) {
      for (const one of waiting.splice(0)) {
        if (one === 'end') return;
        if (one instanceof Error) throw one;
        yield one;
      }
      await new Promise<void>((resolve) => (wake = resolve));
    }
  }
  async function listen(said: AsyncIterable<Said>) {
    for await (const { message } of said) heard.push(message.content);
  }
  const start = vi.fn((_begin: unknown, said: AsyncIterable<Said>) => {
    void listen(said);
    return Object.assign(messages(), {
      interrupt,
      supportedCommands: () =>
        commands instanceof Error
          ? Promise.reject(commands)
          : Promise.resolve(commands.map((name) => ({ name }))),
    });
  });
  const lead = createLead({ start, tell: (what) => told.push(what) });
  return {
    lead,
    told,
    heard,
    start,
    interrupt,
    says: (...what: (Message | 'end' | Error)[]) => {
      waiting.push(...what);
      wake();
    },
  };
}

const ends = (...messages: Message[]) => [...messages, done];

describe('the program that leads a session', () => {
  it('is ready once the skill is found, before anything is said to Claude', async () => {
    const { lead, told, heard } = made();
    lead.hear(BEGIN);
    await vi.waitFor(() => {
      expect(told).toEqual([{ is: 'ready' }]);
    });
    expect(heard).toEqual([]);
  });

  it('refuses when the skill is not there, or Claude Code does not start', async () => {
    for (const [commands, why] of [
      [['other'], 'no skill'],
      [new Error('made-up'), 'unexpected'],
    ] as const) {
      const { lead, told } = made(commands);
      lead.hear(BEGIN);
      await vi.waitFor(() => {
        expect(told).toEqual([{ is: 'refused', why }]);
      });
    }
  });

  it('says to Claude what it is told, in order, and starts only once', async () => {
    const { lead, heard, start } = made();
    lead.hear(BEGIN);
    lead.hear(BEGIN);
    lead.hear({ do: 'say', text: '/grill-me one' });
    lead.hear({ do: 'say', text: 'two' });
    await vi.waitFor(() => {
      expect(heard).toEqual(['/grill-me one', 'two']);
    });
    expect(start).toHaveBeenCalledOnce();
  });

  it('tells Claude at each turn the language of the person, when there is one', async () => {
    const { lead, heard } = made();
    lead.hear(BEGIN);
    lead.hear({ do: 'say', text: '/grill-me Un’idea', language: 'en' });
    lead.hear({ do: 'say', text: 'due', language: 'it' });
    lead.hear({ do: 'say', text: '/handover' });
    await vi.waitFor(() => {
      expect(heard).toHaveLength(3);
    });
    expect(heard[0]).toMatch(/^\/grill-me Un’idea\n\n.*\bin English\b/);
    expect(heard[0]).not.toContain('Italian');
    expect(heard[1]).toMatch(/^due\n\n.*\bin Italian\b/);
    expect(heard[2]).toBe('/handover');
  });

  const signedOut = { type: 'assistant', error: 'authentication_failed' };
  const failed = { type: 'result', is_error: true };
  const rejected = { type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } };
  it.each<[string, Message[], object]>([
    ['done', [done], { how: 'done' }],
    ['signed out', ends(signedOut), { how: 'signed out' }],
    ['a missing model', ends({ type: 'assistant', error: 'model_not_found' }), { how: 'no model' }],
    ['no network', ends({ type: 'assistant', error: 'server_error' }), { how: 'unreachable' }],
    ['a word not known', ends({ type: 'assistant', error: 'new word' }), { how: 'unexpected' }],
    ['stopped', [{ ...failed, terminal_reason: 'aborted_tools' }], { how: 'stopped' }],
    ['too many turns', [{ ...failed, terminal_reason: 'max_turns' }], { how: 'too long' }],
    [
      'a session that is not there',
      [{ ...failed, startup_failure_reason: 'resume_target_not_found' }],
      { how: 'no session' },
    ],
    ['an error with no reason', [failed], { how: 'unexpected' }],
    [
      'the limit of the plan, with its end',
      ends({
        type: 'rate_limit_event',
        rate_limit_info: { status: 'rejected', resetsAt: 1_800_000_000 },
      }),
      { how: 'limit', until: 1_800_000_000_000 },
    ],
    ['the limit, when its end is not told', ends(rejected), { how: 'limit' }],
    [
      'a limit that is only near',
      ends({
        type: 'rate_limit_event',
        rate_limit_info: { status: 'allowed_warning', resetsAt: 1 },
      }),
      { how: 'done' },
    ],
  ])('tells how a turn ended: %s', async (_, messages, ended) => {
    const { lead, told, says } = made();
    lead.hear(BEGIN);
    says(...messages);
    await vi.waitFor(() => {
      expect(told).toContainEqual({ is: 'ended', ...ended });
    });
  });

  it('forgets the problem of a turn at the next one', async () => {
    const { lead, told, says } = made();
    lead.hear(BEGIN);
    says(rejected, failed, done);
    await vi.waitFor(() => {
      expect(told.filter(({ is }) => is === 'ended')).toEqual([
        { is: 'ended', how: 'limit' },
        { is: 'ended', how: 'done' },
      ]);
    });
  });

  it('stops at once when Claude would be paid beside the plan', async () => {
    const { lead, told, says, interrupt } = made();
    lead.hear(BEGIN);
    says({
      type: 'rate_limit_event',
      rate_limit_info: { status: 'allowed', isUsingOverage: true },
    });
    await vi.waitFor(() => {
      expect(interrupt).toHaveBeenCalledOnce();
    });
    says({ ...failed, terminal_reason: 'aborted_streaming' });
    await vi.waitFor(() => {
      expect(told).toContainEqual({ is: 'ended', how: 'limit' });
    });
  });

  it.each(['end', new Error('made-up')] as const)(
    'says so when Claude Code ends by itself (%s)',
    async (end) => {
      const { lead, told, says } = made();
      lead.hear(BEGIN);
      await vi.waitFor(() => {
        expect(told).toEqual([{ is: 'ready' }]);
      });
      says(end);
      await vi.waitFor(() => {
        expect(told).toEqual([{ is: 'ready' }, { is: 'ended', how: 'unexpected' }]);
      });
    },
  );
});
