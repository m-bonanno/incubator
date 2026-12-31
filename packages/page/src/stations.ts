/** The stations of docs/product/flow.md, in their order. */
export const STATIONS = [
  'Issue',
  'Preparazione',
  'Lavoro',
  'Controlli',
  'Il tuo OK',
  'Unite e rilasciate',
] as const;

export type StationName = (typeof STATIONS)[number];
