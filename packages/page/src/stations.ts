/** The stations of docs/product/flow.md, in their order. */
export const STATIONS = ['issues', 'preparation', 'work', 'checks', 'your ok', 'merged'] as const;

export type StationName = (typeof STATIONS)[number];
