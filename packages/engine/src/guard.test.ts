import type { IncomingHttpHeaders } from 'node:http';
import { describe, expect, it } from 'vitest';
import { hasEngineHost, isAllowed } from './guard.ts';

const engine = { port: 4321, secret: 'made-up-secret' };
const right = { host: '127.0.0.1:4321', authorization: 'Bearer made-up-secret' };

describe('who may ask the engine', () => {
  it.each<[string, IncomingHttpHeaders]>([
    ['no Origin', right],
    ['the Origin of the page', { ...right, origin: 'http://127.0.0.1:4321' }],
  ])('lets in the right request with %s', (_, headers) => {
    expect(isAllowed(headers, engine)).toBe(true);
  });

  it.each<[string, IncomingHttpHeaders]>([
    ['another Host', { ...right, host: 'example.com' }],
    ['another port in the Host', { ...right, host: '127.0.0.1:4322' }],
    ['localhost as the Host', { ...right, host: 'localhost:4321' }],
    ['no Host', { authorization: right.authorization }],
    ['another Origin', { ...right, origin: 'https://example.com' }],
    ['the Origin null', { ...right, origin: 'null' }],
    ['an empty Origin', { ...right, origin: '' }],
    ['another secret', { ...right, authorization: 'Bearer another-secret' }],
    ['no secret', { host: right.host }],
    ['an empty secret', { ...right, authorization: 'Bearer ' }],
    ['a longer secret', { ...right, authorization: 'Bearer made-up-secret-and-more' }],
    ['the secret without its scheme', { ...right, authorization: 'made-up-secret' }],
  ])('refuses %s', (_, headers) => {
    expect(isAllowed(headers, engine)).toBe(false);
  });

  it('knows its own Host, whatever the secret', () => {
    expect(hasEngineHost({ host: right.host }, engine.port)).toBe(true);
    expect(hasEngineHost({ host: 'localhost:4321' }, engine.port)).toBe(false);
  });
});
