import type { OrgKind, B2BPlan } from '../b2b-plans/orgPlans';

export const planNames = {
  business: 'Enterprise',
  organizer: 'Professional Organizer',
} as const satisfies Record<OrgKind, string>;

export function planOrg(plan: B2BPlan): OrgKind {
  return plan.tier === 'enterprise' ? 'business' : 'organizer';
}

export function formatVnd(amount: number, vi: boolean) {
  return amount.toLocaleString(vi ? 'vi-VN' : 'en-US') + ' ₫';
}

export function billingLabel(plan: B2BPlan, vi: boolean) {
  switch (plan.period) {
    case 'month':
      return vi ? 'tháng' : 'month';
    case 'quarter':
      return vi ? '3 tháng' : '3 months';
    case 'year':
      return vi ? 'năm' : 'year';
  }
}
