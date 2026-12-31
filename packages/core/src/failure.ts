/** Why GitHub was not read. */
export type FailureKind =
  | 'missing'
  | 'signed out'
  | 'refused'
  | 'bad configuration'
  | 'no network'
  | 'limit'
  | 'no answer'
  | 'unexpected';

/** `until`, for a limit: when GitHub can be asked again, in milliseconds. */
export interface Failure {
  readonly kind: FailureKind | 'not found';
  readonly until?: number;
}
