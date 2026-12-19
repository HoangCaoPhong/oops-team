import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  B2B_PLANS,
  STORAGE_KEY,
  chooseOrgPlan,
  clearOrgPlan,
  getOrgPlan,
  plansFor,
} from '../src/features/b2b-plans/orgPlans.ts';

const now = new Date('2026-12-19T11:00:00.000Z');
const later = new Date('2026-12-20T08:30:00.000Z');

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

const saved = (choices, version = 1) =>
  memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version, choices }) });

const valid = {
  orgKind: 'business',
  orgId: 'org-a',
  planId: 'enterprise-month',
  selectedAt: now.toISOString(),
  billing: 'not-charged',
};

test('prices match the B2B checklist and every plan names its period', () => {
  assert.deepEqual(
    B2B_PLANS.map(({ id, tier, period, months, priceVnd }) => ({
      id,
      tier,
      period,
      months,
      priceVnd,
    })),
    [
      {
        id: 'enterprise-month',
        tier: 'enterprise',
        period: 'month',
        months: 1,
        priceVnd: 499000,
      },
      {
        id: 'enterprise-year',
        tier: 'enterprise',
        period: 'year',
        months: 12,
        priceVnd: 4990000,
      },
      {
        id: 'organizer-month',
        tier: 'professional-organizer',
        period: 'month',
        months: 1,
        priceVnd: 199000,
      },
      {
        id: 'organizer-quarter',
        tier: 'professional-organizer',
        period: 'quarter',
        months: 3,
        priceVnd: 499000,
      },
    ],
  );
  // 499.000đ appears in both tiers, so the period is what tells them apart.
  assert.deepEqual(
    B2B_PLANS.filter((plan) => plan.priceVnd === 499000).map(
      (plan) => `${plan.tier}/${plan.period}`,
    ),
    ['enterprise/month', 'professional-organizer/quarter'],
  );
  assert.ok(Object.isFrozen(B2B_PLANS));
  assert.ok(B2B_PLANS.every((plan) => Object.isFrozen(plan)));
});

test('each kind of organization is offered only its own plans', () => {
  const ids = (kind) => plansFor(kind).map((plan) => plan.id);
  assert.deepEqual(ids('business'), ['enterprise-month', 'enterprise-year']);
  assert.deepEqual(ids('organizer'), ['organizer-month', 'organizer-quarter']);
});

test('a plan stays with its organization after sign-out and reload', () => {
  const storage = memoryStorage();
  const result = chooseOrgPlan(
    storage,
    'organizer',
    'org-a',
    'organizer-quarter',
    now,
  );
  assert.equal(result.ok, true);
  assert.equal(result.changed, true);
  assert.deepEqual(result.choice, {
    orgKind: 'organizer',
    orgId: 'org-a',
    planId: 'organizer-quarter',
    selectedAt: now.toISOString(),
    billing: 'not-charged',
  });
  assert.deepEqual(JSON.parse(storage.data.get(STORAGE_KEY)), {
    version: 1,
    choices: [result.choice],
  });

  // Signing out only drops page state. Reading the same storage restores it.
  const restored = getOrgPlan(storage, 'organizer', '  org-a ');
  assert.deepEqual(restored.choice, result.choice);
  assert.equal(restored.plan.priceVnd, 499000);
  assert.equal(restored.plan.period, 'quarter');
  assert.equal(getOrgPlan(storage, 'organizer', 'org-b'), undefined);
});

test('a business and an organizer with the same id keep separate plans', () => {
  const storage = memoryStorage();
  chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-year', now);
  chooseOrgPlan(storage, 'organizer', 'org-a', 'organizer-month', now);
  assert.equal(
    getOrgPlan(storage, 'business', 'org-a').plan.id,
    'enterprise-year',
  );
  assert.equal(
    getOrgPlan(storage, 'organizer', 'org-a').plan.id,
    'organizer-month',
  );
});

test('wrong plans and organization ids are refused without saving', () => {
  const storage = memoryStorage();
  assert.deepEqual(
    chooseOrgPlan(storage, 'business', 'org-a', 'organizer-month', now),
    { ok: false, error: 'plan-not-for-org' },
  );
  assert.deepEqual(
    chooseOrgPlan(storage, 'organizer', 'org-a', 'enterprise-year', now),
    { ok: false, error: 'plan-not-for-org' },
  );
  assert.deepEqual(
    chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-week', now),
    { ok: false, error: 'unknown-plan' },
  );
  for (const orgId of ['', '   ', 'x'.repeat(121), 'org\u0000a', 42, null]) {
    assert.deepEqual(
      chooseOrgPlan(storage, 'business', orgId, 'enterprise-month', now),
      { ok: false, error: 'invalid-org' },
    );
  }
  assert.deepEqual(
    chooseOrgPlan(storage, 'school', 'org-a', 'enterprise-month', now),
    { ok: false, error: 'invalid-org' },
  );
  assert.equal(storage.data.size, 0);
});

test('choosing the same plan again keeps the first choice', () => {
  const storage = memoryStorage();
  chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-month', now);
  const again = chooseOrgPlan(
    storage,
    'business',
    'org-a',
    'enterprise-month',
    later,
  );
  assert.equal(again.ok, true);
  assert.equal(again.changed, false);
  assert.equal(again.choice.selectedAt, now.toISOString());

  const yearly = chooseOrgPlan(
    storage,
    'business',
    'org-a',
    'enterprise-year',
    later,
  );
  assert.equal(yearly.changed, true);
  const current = getOrgPlan(storage, 'business', 'org-a');
  assert.equal(current.plan.priceVnd, 4990000);
  assert.equal(current.choice.selectedAt, later.toISOString());
});

test('a choice made in another tab is kept when this tab saves', () => {
  const storage = saved([{ ...valid, orgId: 'org-b' }]);
  chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-year', now);
  assert.equal(
    getOrgPlan(storage, 'business', 'org-b').plan.id,
    'enterprise-month',
  );
  assert.equal(
    getOrgPlan(storage, 'business', 'org-a').plan.id,
    'enterprise-year',
  );
});

test('clearing removes only that organization plan', () => {
  const storage = saved([valid, { ...valid, orgId: 'org-b' }]);
  assert.equal(clearOrgPlan(storage, 'business', 'org-a'), true);
  assert.equal(getOrgPlan(storage, 'business', 'org-a'), undefined);
  assert.ok(getOrgPlan(storage, 'business', 'org-b'));
  assert.equal(clearOrgPlan(storage, 'business', 'org-a'), true);
  assert.equal(clearOrgPlan(storage, 'business', ''), false);
});

test('saved data that is broken or edited by hand is not trusted', () => {
  for (const raw of [
    '{',
    'null',
    '[]',
    JSON.stringify({ version: 1, choices: 'x' }),
  ]) {
    const storage = memoryStorage({ [STORAGE_KEY]: raw });
    assert.equal(getOrgPlan(storage, 'business', 'org-a'), undefined);
    // Unreadable data is replaced by the next choice.
    assert.equal(
      chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-month', now).ok,
      true,
    );
  }
  for (const change of [
    { planId: 'organizer-month' },
    { planId: 'free' },
    { billing: 'paid' },
    { selectedAt: 'yesterday' },
    { orgId: '' },
  ]) {
    const storage = saved([{ ...valid, ...change }]);
    assert.equal(
      getOrgPlan(storage, 'business', 'org-a'),
      undefined,
      JSON.stringify(change),
    );
  }
  // One bad entry does not hide the valid one next to it.
  const mixed = saved([
    { ...valid, billing: 'paid' },
    { ...valid, orgId: 'org-b' },
  ]);
  assert.equal(
    getOrgPlan(mixed, 'business', 'org-b').plan.id,
    'enterprise-month',
  );
  // A price saved in the browser never replaces the checklist price.
  const priced = saved([{ ...valid, priceVnd: 1 }]);
  const plan = getOrgPlan(priced, 'business', 'org-a');
  assert.equal(plan.plan.priceVnd, 499000);
  assert.equal('priceVnd' in plan.choice, false);
});

test('data from a newer version is neither read nor overwritten', () => {
  const storage = saved([valid], 2);
  const before = storage.data.get(STORAGE_KEY);
  assert.equal(getOrgPlan(storage, 'business', 'org-a'), undefined);
  assert.deepEqual(
    chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-year', now),
    { ok: false, error: 'storage-unavailable' },
  );
  assert.equal(storage.data.get(STORAGE_KEY), before);
});

test('a choice that cannot be saved is reported as not saved', () => {
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  const blocked = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => assert.fail('must not write after a failed read'),
  };
  for (const storage of [full, blocked, null]) {
    assert.deepEqual(
      chooseOrgPlan(storage, 'business', 'org-a', 'enterprise-month', now),
      { ok: false, error: 'storage-unavailable' },
    );
    assert.equal(getOrgPlan(storage, 'business', 'org-a'), undefined);
  }
  // Nothing was saved, so a full storage has nothing to remove.
  assert.equal(clearOrgPlan(full, 'business', 'org-a'), true);
  assert.equal(clearOrgPlan(blocked, 'business', 'org-a'), false);
  assert.equal(clearOrgPlan(null, 'business', 'org-a'), false);

  // A saved plan that cannot be removed is reported, and it stays readable.
  const stuck = {
    getItem: () => JSON.stringify({ version: 1, choices: [valid] }),
    setItem: full.setItem,
  };
  assert.equal(clearOrgPlan(stuck, 'business', 'org-a'), false);
  assert.equal(
    getOrgPlan(stuck, 'business', 'org-a').plan.id,
    'enterprise-month',
  );
});

test('choosing, reading and clearing never use the network', () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls += 1;
    throw new Error('No network in plan selection');
  };
  try {
    const storage = memoryStorage();
    chooseOrgPlan(storage, 'organizer', 'org-a', 'organizer-month', now);
    getOrgPlan(storage, 'organizer', 'org-a');
    clearOrgPlan(storage, 'organizer', 'org-a');
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(calls, 0);
});
