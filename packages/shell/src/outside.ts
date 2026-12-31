/** The address as it can be opened outside the window: of GitHub's own site, and of no other. */
export function gitHubAddress(text: string): string | undefined {
  if (!URL.canParse(text)) return undefined;
  const { origin, username, password, href } = new URL(text);
  return origin === 'https://github.com' && username === '' && password === '' ? href : undefined;
}
