import { expect, it } from 'vitest';
import { gitHubAddress } from './outside.ts';

it.each([
  ['https://github.com/acme/shop/issues/25', 'https://github.com/acme/shop/issues/25'],
  ['HTTPS://GITHUB.COM:443/acme/shop/pull/62', 'https://github.com/acme/shop/pull/62'],
  ['https://github.com/a b"&calc', 'https://github.com/a%20b%22&calc'],
])('lets out %s', (text, address) => {
  expect(gitHubAddress(text)).toBe(address);
});

it.each([
  'http://github.com/acme/shop',
  'https://github.com.example.com/',
  'https://github.com@example.com/',
  'https://person:made-up@github.com/',
  'https://person@github.com/',
  'https://gist.github.com/',
  'https://github.com:8443/',
  'https://example.com/https://github.com/',
  'javascript:alert(1)',
  'file:///C:/Windows/System32/calc.exe',
  '//github.com/acme',
  'github.com',
  '',
])('does not let out %s', (text) => {
  expect(gitHubAddress(text)).toBeUndefined();
});
