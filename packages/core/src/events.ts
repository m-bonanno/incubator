/** The events whose runs GitHub counts for a pull request (its docs on required status checks). */
export const COUNTED_EVENTS: ReadonlySet<string> = new Set([
  'push',
  'pull_request',
  'pull_request_review',
  'pull_request_target',
  'deployment',
  'deployment_status',
]);
