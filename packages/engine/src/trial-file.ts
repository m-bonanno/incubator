import { join } from 'node:path';
import type { CutTrial } from '@monster-oven/core';
import { fields, id, oneOf, time, type Shape } from './shapes.ts';
import { openWhole, type WholeFile } from './whole-file.ts';

/** That a trial runs, and nothing of how it goes: so that one that was cut can be told. */
export interface KeptTrial {
  readonly version: 1;
  readonly running?: CutTrial;
}

export const NO_TRIAL: KeptTrial = { version: 1 };

const isOurs = fields(
  { version: oneOf(NO_TRIAL.version) },
  { running: fields({ repository: id, at: time }) },
) as Shape<KeptTrial>;

export const openTrialFile = (dataDir: string): Promise<WholeFile<KeptTrial>> =>
  openWhole(join(dataDir, 'trial.json'), isOurs, NO_TRIAL);
