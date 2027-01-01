export type Files = Readonly<
  Record<string, string | { readonly mode: string; readonly text: string }>
>;
export function blobOf(bytes: Buffer): string;
export function filesOf(
  files: Files,
): Record<string, { readonly mode: string; readonly sha: string }>;
export function toldOf(
  before: Files,
  after: Files,
): { tree: string; told: { base: string; objects: Record<string, string> } };
export function treeOf(files: Files): { name: string; objects: Record<string, string> };
