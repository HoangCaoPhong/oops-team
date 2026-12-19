import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialQuota, reserve, settle } from '../server/summary-quota.mjs';

import { fakeStore } from './summary-fixture.mjs';

const a = 'a'.repeat(64);
const b = 'b'.repeat(64);
const day = 86_400_000;

async function admit(store, subject, outcome) {
  const ticket = await reserve(store, subject);
  assert.ok(Number.isSafeInteger(ticket) && ticket > 0);
  assert.equal(await settle(store, ticket, outcome), true);
  return ticket;
}

test('one reservation survives restart and stale settlements cannot release it', async () => {
  const store = fakeStore();
  assert.deepEqual(await Promise.all([reserve(store, a), reserve(store, b)]), [
    1,
    null,
  ]);
  store.now += day;
  const restarted = {
    ...fakeStore(),
    now: store.now,
    state: structuredClone(store.state),
  };
  assert.equal(await reserve(restarted, b), null);
  await settle(restarted, 1);
  assert.equal(await reserve(restarted, b), 2);
  await assert.rejects(settle(restarted, 1));
  assert.equal(await reserve(restarted, a), null);
  await settle(restarted, 2);
  await assert.rejects(settle(restarted, 2));
});

test('rolling subject and project limits cross UTC midnight without charging denials', async () => {
  const store = fakeStore();
  store.now = day - 1;
  for (let i = 0; i < 3; i++) await admit(store, a);
  store.now = day;
  assert.equal(await reserve(store, a), null);
  for (const id of ['b', 'c', 'd'])
    for (let i = 0; i < 3; i++) await admit(store, id.repeat(64));
  const e = 'e'.repeat(64);
  assert.equal(await reserve(store, e), null);
  store.now = day + 59_998;
  assert.equal(await reserve(store, a), null);
  store.now++;
  assert.equal(await admit(store, a), 13);
  // Nine other calls are still inside the window.
  await admit(store, e);
  await admit(store, e);
  assert.equal(await reserve(store, e), null);
  store.now++;
  assert.equal(await admit(store, e), 16);
});

test('daily subject and project limits reset at UTC midnight', async () => {
  const store = fakeStore();
  for (let i = 0; i < 10; i++) {
    const id = String(i).repeat(64);
    for (let n = 0; n < 20; n++) {
      await admit(store, id);
      store.now += 60_000;
    }
    assert.equal(await reserve(store, id), null);
  }
  const limited = () =>
    reserve(store, a, undefined, undefined, { reportLimits: true });
  assert.deepEqual(await limited(), {
    note: 'rate-limited',
    cooldownMs: day - store.now,
  });
  store.now = day - 1;
  assert.equal(await reserve(store, a), null);
  assert.equal((await limited()).cooldownMs, 1);
  store.now = day;
  assert.equal(await admit(store, '0'.repeat(64)), 201);
});

test('the rolling window can outlast the daily subject reset', async () => {
  const store = fakeStore();
  for (let i = 0; i < 17; i++) {
    await admit(store, a);
    store.now += 60_000;
  }
  store.now = day - 15_000;
  for (let i = 0; i < 3; i++) await admit(store, a);
  const limited = () =>
    reserve(store, a, undefined, undefined, { reportLimits: true });
  assert.equal((await limited()).cooldownMs, 60_000);
  store.now = day;
  assert.equal((await limited()).cooldownMs, 45_000);
  store.now += 45_000;
  assert.equal(await admit(store, a), 21);
});

test('cooldown covers all subjects and exhaustion persists across days', async () => {
  const store = fakeStore();
  await admit(store, a, { cooldownMs: 120_000 });
  store.now = 119_999;
  assert.deepEqual(await reserve(store, b), {
    note: 'rate-limited',
    cooldownMs: 1,
  });
  store.now++;
  await admit(store, b, { exhausted: true });
  store.now += day;
  assert.deepEqual(await reserve(store, a), { note: 'quota-exhausted' });
});

test('abort before or while queued never charges a reservation', async () => {
  const store = fakeStore();
  const controller = new AbortController();
  const queued = {
    async atomic(update) {
      controller.abort();
      return store.atomic(update);
    },
  };
  assert.equal(await reserve(queued, a, controller.signal), null);
  assert.equal(await reserve(null, a, controller.signal), null);
  assert.deepEqual(store.state, initialQuota());
});

test('invalid, missing or stale state and unconfirmed commits fail closed', async () => {
  const store = fakeStore();
  await assert.rejects(reserve(store, 'not-a-subject'));
  await assert.rejects(reserve({ atomic: async () => 1 }, a));
  await assert.rejects(
    reserve(
      {
        atomic: async () => {
          throw Error('unavailable');
        },
      },
      a,
    ),
  );
  for (const state of [
    null,
    {},
    { ...initialQuota(), pending: true },
    { ...initialQuota(), sequence: 1, calls: [[0, 'bad']] },
    { ...initialQuota(), cooldownUntil: -1 },
    { ...initialQuota(), clock: 1 },
  ])
    await assert.rejects(reserve({ ...store, state }, a));
  store.now = 123;
  const ticket = await reserve(store, a);
  await assert.rejects(
    settle(store, ticket, { cooldownMs: Number.MAX_SAFE_INTEGER }),
  );
  assert.equal(await reserve(store, b), null);
  await settle(store, ticket);
  store.now--;
  await assert.rejects(reserve(store, b));
});
