/** Why GitHub was not read. The last one is told by the answer for one repository. */
export type FailureKind =
  | 'missing'
  | 'signed out'
  | 'refused'
  | 'bad configuration'
  | 'no network'
  | 'limit'
  | 'no answer'
  | 'unexpected'
  | 'not found';

/** `until`, for a limit: when GitHub can be asked again, in milliseconds. */
export interface Failure {
  readonly kind: FailureKind;
  readonly until?: number;
}
