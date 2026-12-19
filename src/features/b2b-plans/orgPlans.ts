/**
 * B2B plans chosen per organization, kept in this browser until the project
 * has a backend for organizations. Nothing here charges money or calls the
 * network: every choice is stored as not charged and unlocks nothing.
 * Prices follow the team's B2B plan checklist.
 */

export type OrgKind = 'business' | 'organizer';
export type PlanTier = 'enterprise' | 'professional-organizer';
export type BillingPeriod = 'month' | 'quarter' | 'year';
export type PlanId =
  | 'enterprise-month'
  | 'enterprise-year'
  | 'organizer-month'
  | 'organizer-quarter';

export interface B2BPlan {
  readonly id: PlanId;
  readonly tier: PlanTier;
  readonly period: BillingPeriod;
  readonly months: number;
  readonly priceVnd: number;
}

export interface OrgPlanChoice {
  orgKind: OrgKind;
  orgId: string;
  planId: PlanId;
  selectedAt: string;
  /** No payment provider is connected yet, so a choice is never paid. */
  billing: 'not-charged';
}

export interface OrgPlan {
  choice: OrgPlanChoice;
  plan: B2BPlan;
}

export type ChooseResult =
  | { ok: true; choice: OrgPlanChoice; plan: B2BPlan; changed: boolean }
  | {
      ok: false;
      error:
        | 'invalid-org'
        | 'unknown-plan'
        | 'plan-not-for-org'
        | 'storage-unavailable';
    };

/** The parts of localStorage used here, so tests can pass a fake. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const STORAGE_KEY = 'hustly-b2b-org-plans-v1';
const VERSION = 1;
const MAX_ORG_ID = 120;

const TIERS: Record<OrgKind, PlanTier> = {
  business: 'enterprise',
  organizer: 'professional-organizer',
};

const plans: B2BPlan[] = [
  {
    id: 'enterprise-month',
    tier: 'enterprise',
    period: 'month',
    months: 1,
    priceVnd: 499_000,
  },
  {
    id: 'enterprise-year',
    tier: 'enterprise',
    period: 'year',
    months: 12,
    priceVnd: 4_990_000,
  },
  {
    id: 'organizer-month',
    tier: 'professional-organizer',
    period: 'month',
    months: 1,
    priceVnd: 199_000,
  },
  {
    id: 'organizer-quarter',
    tier: 'professional-organizer',
    period: 'quarter',
    months: 3,
    priceVnd: 499_000,
  },
];

/** 499.000đ is one month of Enterprise but three months of Organizer. */
export const B2B_PLANS: readonly B2BPlan[] = Object.freeze(
  plans.map((plan) => Object.freeze(plan)),
);

export const tierFor = (kind: OrgKind): PlanTier => TIERS[kind];

export const plansFor = (kind: OrgKind): B2BPlan[] =>
  B2B_PLANS.filter((plan) => plan.tier === TIERS[kind]);

export const findPlan = (id: unknown): B2BPlan | undefined =>
  B2B_PLANS.find((plan) => plan.id === id);

const isOrgKind = (value: unknown): value is OrgKind =>
  value === 'business' || value === 'organizer';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Organization ids are opaque. Surrounding spaces are ignored. */
function orgIdOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const id = value.trim();
  if (!id || id.length > MAX_ORG_ID) return undefined;
  for (const char of id) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return undefined;
  }
  return id;
}

const keyOf = (kind: OrgKind, id: string) => `${kind}:${id}`;

const isIsoTime = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const time = new Date(value);
  return !Number.isNaN(time.getTime()) && time.toISOString() === value;
};

/** A saved choice is trusted only when it still fits the checklist. */
function choiceOf(value: unknown): OrgPlanChoice | undefined {
  if (!isRecord(value) || !isOrgKind(value.orgKind)) return undefined;
  const orgKind = value.orgKind;
  const orgId = orgIdOf(value.orgId);
  const plan = findPlan(value.planId);
  if (
    !orgId ||
    !plan ||
    plan.tier !== TIERS[orgKind] ||
    !isIsoTime(value.selectedAt) ||
    value.billing !== 'not-charged'
  )
    return undefined;
  return {
    orgKind,
    orgId,
    planId: plan.id,
    selectedAt: value.selectedAt,
    billing: 'not-charged',
  };
}

type Choices = Map<string, OrgPlanChoice>;

/** Undefined means the storage cannot be used, so nothing may be written. */
function read(storage: KeyValueStorage | null): Choices | undefined {
  if (!storage) return undefined;
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return undefined;
  }
  const choices: Choices = new Map();
  if (!raw) return choices;
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return choices; // Unreadable data is replaced by the next choice.
  }
  if (!isRecord(saved)) return choices;
  // Data written by a newer version is left alone instead of overwritten.
  if (saved.version !== VERSION)
    return 'version' in saved ? undefined : choices;
  if (!Array.isArray(saved.choices)) return choices;
  for (const item of saved.choices) {
    const choice = choiceOf(item);
    if (choice) choices.set(keyOf(choice.orgKind, choice.orgId), choice);
  }
  return choices;
}

function write(storage: KeyValueStorage, choices: Choices): boolean {
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: VERSION, choices: [...choices.values()] }),
    );
    return true;
  } catch {
    return false; // Full quota, private browsing or storage turned off.
  }
}

/** localStorage when the browser allows it. Some privacy settings throw. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The plan an organization chose. Signing out must not clear it. */
export function getOrgPlan(
  storage: KeyValueStorage | null,
  kind: OrgKind,
  orgId: string,
): OrgPlan | undefined {
  const id = orgIdOf(orgId);
  if (!id || !isOrgKind(kind)) return undefined;
  const choice = read(storage)?.get(keyOf(kind, id));
  const plan = findPlan(choice?.planId);
  return choice && plan ? { choice, plan } : undefined;
}

/** Records one organization's plan. It is not a payment. */
export function chooseOrgPlan(
  storage: KeyValueStorage | null,
  kind: OrgKind,
  orgId: string,
  planId: string,
  now: Date = new Date(),
): ChooseResult {
  const id = orgIdOf(orgId);
  if (!id || !isOrgKind(kind)) return { ok: false, error: 'invalid-org' };
  const plan = findPlan(planId);
  if (!plan) return { ok: false, error: 'unknown-plan' };
  if (plan.tier !== TIERS[kind])
    return { ok: false, error: 'plan-not-for-org' };
  // Read again before each write so another tab's choices are kept.
  const choices = read(storage);
  if (!storage || !choices) return { ok: false, error: 'storage-unavailable' };
  const key = keyOf(kind, id);
  const current = choices.get(key);
  if (current?.planId === plan.id)
    return { ok: true, choice: current, plan, changed: false };
  const choice: OrgPlanChoice = {
    orgKind: kind,
    orgId: id,
    planId: plan.id,
    selectedAt: now.toISOString(),
    billing: 'not-charged',
  };
  choices.set(key, choice);
  return write(storage, choices)
    ? { ok: true, choice, plan, changed: true }
    : { ok: false, error: 'storage-unavailable' };
}

/** Removes one organization's plan when the user asks to undo the choice. */
export function clearOrgPlan(
  storage: KeyValueStorage | null,
  kind: OrgKind,
  orgId: string,
): boolean {
  const id = orgIdOf(orgId);
  if (!id || !isOrgKind(kind)) return false;
  const choices = read(storage);
  if (!storage || !choices) return false;
  if (!choices.delete(keyOf(kind, id))) return true;
  return write(storage, choices);
}
