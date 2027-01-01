import { createHash } from 'node:crypto';
import { addressOf, turnName } from '../turn.ts';

/** Of this checkout: another one has an app of its own. */
export const ACTS = addressOf(
  `${turnName()}-acts-${createHash('sha256')
    .update(import.meta.dirname)
    .digest('hex')
    .slice(0, 12)}`,
);

export interface Answer {
  readonly failed: boolean;
  readonly says: string;
}

/** What the one that keeps the app tells the one that started it. */
export type Told =
  | { readonly is: 'waiting' }
  | { readonly is: 'ready'; readonly usage: string }
  | { readonly is: 'failed'; readonly why: string };
