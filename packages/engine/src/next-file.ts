import { join } from 'node:path';
import type { IssueRef, NextIssue, OpenIssue } from '@monster-oven/core';
import { fields, flag, id, list, oneOf, text, type Shape } from './shapes.ts';
import { openWhole, type WholeFile } from './whole-file.ts';

/** An issue that was marked, with the text that the person read: a session has this one alone. */
export interface KeptNext extends NextIssue {
  /** GitHub's own id, by which it is asked for again. */
  readonly nodeId: string;
  readonly body: string;
  readonly mine: boolean;
}

/** One whose text changed while it waited. */
export interface KeptChanged extends OpenIssue, IssueRef {
  readonly nodeId: string;
}

export interface KeptOrder {
  readonly version: 1;
  /** In the person's order. */
  readonly next: readonly KeptNext[];
  readonly changed: readonly KeptChanged[];
}

export const NO_ORDER: KeptOrder = { version: 1, next: [], changed: [] };

const isOurs = fields({
  version: oneOf(NO_ORDER.version),
  next: list(
    fields({
      ...{ repository: id, number: id, nodeId: text, title: text, url: text, body: text },
      ...{ size: oneOf('full', 'short'), mine: flag },
    }),
  ),
  changed: list(fields({ repository: id, number: id, nodeId: text, title: text, url: text })),
}) as Shape<KeptOrder>;

/** Apart from the journal, which never holds a text. */
export const openNextFile = (dataDir: string): Promise<WholeFile<KeptOrder>> =>
  openWhole(join(dataDir, 'next.json'), isOurs, NO_ORDER);
