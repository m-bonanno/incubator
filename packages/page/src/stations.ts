/** The stations of docs/product/flow.md, in their order. */
export const STATIONS = ['issues', 'preparation', 'work', 'checks', 'your ok', 'merged'] as const;

export type StationName = (typeof STATIONS)[number];

/** Where the page goes to, from its title. */
export const YOUR_OK = 'your-ok';

export const NOT_THERE: ReadonlySet<StationName> = new Set(['preparation']);
