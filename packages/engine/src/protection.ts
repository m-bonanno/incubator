import {
  checkKey,
  type Facts,
  type RequiredCheck,
  type Unhandled,
  type Way,
} from '@monster-oven/core';
import type { Answer } from './gh.ts';

type Settings = Readonly<Record<string, unknown>>;

/** What GraphQL tells of the classic protection to who is no administrator. */
export interface UpdateRule {
  readonly requiredApprovingReviewCount?: number | null;
  readonly requiresCodeOwnerReviews?: boolean;
  readonly requiresConversationResolution?: boolean;
  readonly requiresLinearHistory?: boolean;
  readonly requiresSignatures?: boolean;
  readonly requiredStatusCheckContexts?: readonly string[] | null;
}

type Rules = { readonly list: readonly unknown[] } | { readonly refused: Answer };

type Points = Pick<
  Facts,
  'protection' | 'ways' | 'checks' | 'approvals' | 'upToDate' | 'unhandled'
>;

/** The points that one source gives. */
interface Source {
  readonly checks: readonly RequiredCheck[];
  readonly approvals: number;
  readonly upToDate: boolean;
  readonly linear: boolean;
  readonly unhandled: readonly Unhandled[];
}

const isSettings = (value: unknown): value is Settings =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const settingsOf = (value: unknown): Settings => (isSettings(value) ? value : {});
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const numberOf = (value: unknown) => (typeof value === 'number' ? value : 0);

/** A message is matched by its beginning: a status alone says too little. */
const says = ({ status, body }: Answer, wanted: number, message: string) =>
  status === wanted && String(settingsOf(body).message).startsWith(message);

/** Left out: they do not bear on a merge. */
const NOT_OF_A_MERGE = new Set([
  'do_not_enforce_on_create',
  'allow_force_pushes',
  'allow_deletions',
  'allow_fork_syncing',
  'block_creations',
]);
const isAddress = (name: string) => name === 'url' || name.endsWith('_url');

/** Without the addresses, which say nothing of the rule and could change by themselves. */
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain);
  if (!isSettings(value)) return value;
  const kept = Object.entries(value).filter(([name]) => !isAddress(name));
  return Object.fromEntries(kept.map(([name, one]) => [name, plain(one)]));
}

function isOn(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (isSettings(value)) return value.enabled !== false;
  return ![undefined, null, false, 0, ''].includes(value as undefined);
}

/** `{ enabled: true }` says no more than `true`. */
function valueOf(value: unknown): unknown {
  const kept = plain(value);
  return isSettings(kept) && Object.keys(kept).join() === 'enabled' ? kept.enabled : kept;
}

function onAndNot(settings: Settings, handled: readonly string[]): [string, unknown][] {
  return Object.entries(settings)
    .filter(
      ([name, value]) =>
        !handled.includes(name) && !NOT_OF_A_MERGE.has(name) && !isAddress(name) && isOn(value),
    )
    .map(([name, value]) => [name, valueOf(value)]);
}

/** `null` and `-1` are "any App". */
function check(name: unknown, app: unknown): RequiredCheck {
  return typeof app === 'number' && app > 0 ? { name: String(name), app } : { name: String(name) };
}

function ofClassic(protection: Settings): Source {
  const checks = settingsOf(protection.required_status_checks);
  const reviews = settingsOf(protection.required_pull_request_reviews);
  const inside = (rule: string, settings: Settings, handled: readonly string[]) =>
    onAndNot(settings, handled).map(([setting, value]): Unhandled => ({
      source: 'classic',
      rule,
      setting,
      value,
    }));
  return {
    checks: listOf(checks.checks).map((one) => {
      const { context, app_id: app } = settingsOf(one);
      return check(context, app);
    }),
    approvals: numberOf(reviews.required_approving_review_count),
    upToDate: checks.strict === true,
    linear: settingsOf(protection.required_linear_history).enabled === true,
    unhandled: [
      ...inside('required_status_checks', checks, ['strict', 'contexts', 'checks']),
      ...inside('required_pull_request_reviews', reviews, ['required_approving_review_count']),
      ...onAndNot(protection, [
        'required_status_checks',
        'required_pull_request_reviews',
        'required_linear_history',
      ]).map(([rule, value]): Unhandled => ({ source: 'classic', rule, value })),
    ],
  };
}

/**
 * In place of the classic protection, for who may not read it. Its names have no App: one
 * that is `known` from a ruleset is not required twice.
 */
function ofUpdateRule(
  branch: unknown,
  rule: UpdateRule = {},
  known: readonly RequiredCheck[] = [],
): Source {
  const own = settingsOf(settingsOf(settingsOf(branch).protection).required_status_checks);
  const checks = listOf(own.checks).map((one) => {
    const { context, app_id: app } = settingsOf(one);
    return check(context, app);
  });
  const named = new Set([...checks, ...known].map(({ name }) => name));
  const more = (rule.requiredStatusCheckContexts ?? []).filter((name) => !named.has(name));
  const unhandled: [boolean | undefined, Unhandled][] = [
    [
      rule.requiresCodeOwnerReviews,
      {
        source: 'classic',
        rule: 'required_pull_request_reviews',
        setting: 'require_code_owner_reviews',
        value: true,
      },
    ],
    [
      rule.requiresConversationResolution,
      { source: 'classic', rule: 'required_conversation_resolution', value: true },
    ],
    [rule.requiresSignatures, { source: 'classic', rule: 'required_signatures', value: true }],
  ];
  return {
    checks: [...checks, ...more.map((name) => ({ name }))],
    approvals: rule.requiredApprovingReviewCount ?? 0,
    upToDate: false,
    linear: rule.requiresLinearHistory === true,
    unhandled: unhandled.filter(([on]) => on === true).map(([, one]) => one),
  };
}

const HANDLED: Readonly<Record<string, readonly string[]>> = {
  pull_request: ['required_approving_review_count', 'allowed_merge_methods'],
  required_status_checks: ['required_status_checks', 'strict_required_status_checks_policy'],
  required_linear_history: [],
};

function ofRule(rule: Settings): Source & { readonly allowed?: readonly unknown[] } {
  const type = String(rule.type);
  const parameters = settingsOf(rule.parameters);
  const handled = HANDLED[type];
  const whole = plain(parameters) as Settings;
  const allowed = parameters.allowed_merge_methods;
  return {
    checks:
      type === 'required_status_checks'
        ? listOf(parameters.required_status_checks).map((one) => {
            const { context, integration_id: app } = settingsOf(one);
            return check(context, app);
          })
        : [],
    approvals: type === 'pull_request' ? numberOf(parameters.required_approving_review_count) : 0,
    upToDate:
      type === 'required_status_checks' && parameters.strict_required_status_checks_policy === true,
    linear: type === 'required_linear_history',
    unhandled: handled
      ? onAndNot(parameters, handled).map(([setting, value]) => ({
          source: 'ruleset',
          rule: type,
          setting,
          value,
        }))
      : [
          {
            source: 'ruleset',
            rule: type,
            ...(Object.keys(whole).length === 0 ? {} : { value: whole }),
          },
        ],
    ...(type === 'pull_request' && Array.isArray(allowed) ? { allowed } : {}),
  };
}

/** The sets of rules that ask for an approval. */
export const rulesetsOf = (rules: Rules): readonly (number | undefined)[] => [
  ...new Set(
    ('list' in rules ? rules.list : [])
      .map(settingsOf)
      .filter(({ type }) => type === 'pull_request')
      .map(({ ruleset_id: id }) => (typeof id === 'number' && id > 0 ? id : undefined)),
  ),
];

const BYPASS: Readonly<Record<string, boolean>> = {
  always: true,
  pull_requests_only: true,
  exempt: true,
  never: false,
};

/**
 * Whether the account may merge without the approvals that are missing. Undefined when GitHub does
 * not tell it of all that asks for one, or when nothing does.
 */
export function mayGoRound(
  account: Facts['account'],
  classic: Answer,
  rulesets: readonly (Answer | undefined)[],
): boolean | undefined {
  const { required_pull_request_reviews: reviews, enforce_admins: admins } = settingsOf(
    classic.status === 200 ? classic.body : undefined,
  );
  const all = rulesets.map((answer) =>
    answer?.status === 200
      ? BYPASS[String(settingsOf(answer.body).current_user_can_bypass)]
      : undefined,
  );
  if (reviews !== undefined) {
    const isHeld = settingsOf(admins).enabled === true;
    // For another than an administrator it can have a list of names.
    all.push(isHeld ? false : account === 'administrator' || undefined);
  }
  if (all.includes(false)) return false;
  return all.length === 0 || all.includes(undefined) ? undefined : true;
}

const unique = <T>(list: readonly T[], key: (one: T) => string): T[] => [
  ...new Map(list.map((one) => [key(one), one])).values(),
];

/** GitHub adds the classic protection and the rulesets together: one alone says too little. */
export function protectionOf(answers: {
  readonly allowed: readonly Way[];
  readonly classic: Answer;
  readonly rules: Rules;
  readonly branch: unknown;
  readonly updateRule: UpdateRule | undefined;
}): Points {
  const { allowed, classic, rules, branch, updateRule } = answers;
  if ('refused' in rules && says(rules.refused, 403, 'Upgrade to GitHub')) {
    return {
      protection: 'not offered',
      ways: { list: allowed, whole: true },
      checks: { list: [], whole: true },
      approvals: { count: 0, whole: true },
      upToDate: { told: true, value: false },
      unhandled: { list: [], whole: true },
    };
  }

  const { enabled } = settingsOf(settingsOf(branch).protection);
  const noClassic =
    says(classic, 404, 'Branch not protected') ||
    (says(classic, 404, 'Not Found') && enabled === false);
  const hidden = says(classic, 404, 'Not Found') && enabled === true;
  const ofRules = 'list' in rules ? rules.list.map((one) => ofRule(settingsOf(one))) : [];
  const sources: Source[] = [
    ...(classic.status === 200 ? [ofClassic(settingsOf(classic.body))] : []),
    ...ofRules,
    ...(hidden && 'list' in rules
      ? [
          ofUpdateRule(
            branch,
            updateRule,
            ofRules.flatMap(({ checks }) => checks),
          ),
        ]
      : []),
  ];

  let protection: Points['protection'] = 'unknown';
  if ('list' in rules) {
    if (hidden) protection = 'partly hidden';
    else if (noClassic) protection = rules.list.length === 0 ? 'none' : 'some';
    else if (classic.status === 200) protection = 'some';
  }
  const whole = protection !== 'unknown';
  // Without it no answer tells the approvals and the history that a hidden protection asks for.
  const allTold = whole && !(hidden && updateRule === undefined);
  const upToDate = sources.some((source) => source.upToDate);
  const linear = sources.some((source) => source.linear);
  return {
    protection,
    ways: {
      list: allowed.filter(
        (way) =>
          !(linear && way === 'merge') &&
          ofRules.every((rule) => rule.allowed === undefined || rule.allowed.includes(way)),
      ),
      whole: allTold,
    },
    checks: {
      list: unique(
        sources.flatMap(({ checks }) => checks),
        checkKey,
      ),
      whole,
    },
    approvals: {
      count: Math.max(0, ...sources.map(({ approvals }) => approvals)),
      whole: allTold,
    },
    upToDate: upToDate || (whole && !hidden) ? { told: true, value: upToDate } : { told: false },
    unhandled: {
      list: unique(
        sources.flatMap(({ unhandled }) => unhandled),
        (one) => JSON.stringify(one),
      ),
      whole: whole && !hidden,
    },
  };
}
