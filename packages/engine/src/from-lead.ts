import type { Ended, FromLead } from '@monster-oven/core';
import { fields, time, oneOf, type Shape } from './shapes.ts';

const HOW: readonly Ended[] = [
  ...(['done', 'stopped', 'signed out', 'limit', 'no model'] as const),
  ...(['unreachable', 'no session', 'too long', 'unexpected'] as const),
];
const SHAPES: readonly ((value: unknown) => boolean)[] = [
  fields({ is: oneOf('ready') }),
  fields({ is: oneOf('refused'), why: oneOf('no skill', 'unexpected') }),
  fields({ is: oneOf('ended'), how: oneOf(...HOW) }, { until: time }),
];
const isSaid = ((value) => SHAPES.some((shape) => shape(value))) as Shape<FromLead>;

/** More than any line that is meant: what comes from a session is not believed. */
const LONGEST = 1024 * 1024;

/** Cuts in lines what the container writes, and drops what is not one of the things it can say. */
export function fromLead(hear: (said: FromLead) => void): (part: Buffer) => void {
  let parts: Buffer[] = [];
  let length = 0;
  let isTooLong = false;

  function takeLine(): void {
    const line = Buffer.concat(parts).toString();
    const isWhole = !isTooLong;
    [parts, length, isTooLong] = [[], 0, false];
    if (!isWhole) return;
    try {
      const said: unknown = JSON.parse(line);
      if (isSaid(said)) hear(said);
    } catch {
      // Not ours: a program in there wrote it.
    }
  }

  function add(part: Buffer): void {
    length += part.length;
    isTooLong ||= length > LONGEST;
    if (isTooLong) parts = [];
    else parts.push(part);
  }

  return (part) => {
    let from = 0;
    for (;;) {
      const end = part.indexOf('\n', from);
      if (end === -1) break;
      add(part.subarray(from, end));
      takeLine();
      from = end + 1;
    }
    add(part.subarray(from));
  };
}
