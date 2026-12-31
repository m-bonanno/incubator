import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** The exact address, never `localhost`: another site's name can be made to lead to this computer. */
export function hasEngineHost(headers: IncomingHttpHeaders, port: number): boolean {
  return headers.host === `127.0.0.1:${String(port)}`;
}

export function isAllowed(
  headers: IncomingHttpHeaders,
  engine: { readonly port: number; readonly secret: string },
): boolean {
  if (!hasEngineHost(headers, engine.port)) return false;
  if (
    headers.origin !== undefined &&
    headers.origin !== `http://127.0.0.1:${String(engine.port)}`
  ) {
    return false;
  }
  // Digests have one length, so the time taken says nothing about the secret's.
  return timingSafeEqual(digest(headers.authorization ?? ''), digest(`Bearer ${engine.secret}`));
}
