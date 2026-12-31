/** What the window's preload gives the page (packages/shell/src/preload.cjs). */
interface Window {
  readonly monsterOven: { readonly startEngine: () => Promise<void> };
}
