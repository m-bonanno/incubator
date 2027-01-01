import type { Facts, Looked } from '@monster-oven/core';
import { facts } from '../../../core/src/fixtures/facts.ts';

/** What the engine tells of a made-up repository: each test changes what it speaks of. */
export function looked(change: Partial<Facts> = {}, more: Partial<Looked> = {}): Looked {
  return {
    seen: 'made-up',
    id: 7,
    name: 'acme/shop',
    facts: facts(change),
    supposed: { base: 'main', release: { how: 'never' }, names: 'free' },
    offered: ['Build', 'Lint', 'Tests'],
    apps: {},
    branches: ['dev', 'main'],
    ...more,
  };
}
