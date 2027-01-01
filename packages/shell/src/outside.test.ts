import { expect, it } from 'vitest';
import { outsideAddress } from './outside.ts';

it.each([
  ['https://github.com/acme/shop/issues/25', 'https://github.com/acme/shop/issues/25'],
  ['HTTPS://GITHUB.COM:443/acme/shop/pull/62', 'https://github.com/acme/shop/pull/62'],
  ['https://github.com/a b"&calc', 'https://github.com/a%20b%22&calc'],
  ['https://example.com/a', 'https://example.com/a'],
  // In its plain form, which is the one that the page shows.
  ['https://ехаmple.com', 'https://xn--mple-43d3a6i.com/'],
])('lets out %s', (text, address) => {
  expect(outsideAddress(text)).toBe(address);
});

it.each([
  'http://github.com/acme/shop',
  'https://github.com@example.com/',
  'https://person:made-up@github.com/',
  'https://person@github.com/',
  'javascript:alert(1)',
  'ms-settings:privacy',
  'mailto:somebody@example.com',
  'file:///C:/Windows/System32/calc.exe',
  '//github.com/acme',
  'github.com',
  '',
])('does not let out %s', (text) => {
  expect(outsideAddress(text)).toBeUndefined();
});
