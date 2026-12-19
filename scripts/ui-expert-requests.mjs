// Browser sessions and the identity adapter exist only in this test.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../server/serve.mjs';
import { sqliteExpertStore } from '../server/expert-sqlite.mjs';

const hostedLinux =
  process.platform === 'linux' &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted';
const browser = await chromium.launch({ chromiumSandbox: !hostedLinux });
const dir = await mkdtemp(join(tmpdir(), 'expert-ui-'));
const closed = createServer();
const access = { authenticated: true, verified: true, canCoordinate: true };
const partner = { id: 'biz-1', name: 'Test business', coordinatorId: 'user-b' };
let orgExpiry = Date.now() + 300000;
let businessAllowed = true;
const enabled = createServer({
  store: sqliteExpertStore(join(dir, 'requests.sqlite')),
  async verifyOrganization(req) {
    switch (req.headers.cookie) {
      case 'fixture=one':
        return {
          ...access,
          id: 'org-1',
          subjectId: 'user-a',
          expiresAt: orgExpiry,
          side: 'organizer',
          partners: [partner],
        };
      case 'fixture=two':
        return {
          ...access,
          id: partner.id,
          subjectId: 'user-b',
          expiresAt: Date.now() + 300000,
          canCoordinate: businessAllowed,
          side: 'enterprise',
          partners: [
            { id: 'org-1', name: 'Test organizer', coordinatorId: 'user-a' },
          ],
        };
      default:
        return null;
    }
  },
});

const errors = [];
async function open(server, session, width = 320) {
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: 760 },
    serviceWorkers: 'block',
    timezoneId: 'America/Los_Angeles',
  });
  page.setDefaultTimeout(6000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.routeWebSocket('**/*', (ws) => {
    errors.push('Unexpected socket');
    ws.close();
  });
  await page.route('**/*', (route) => {
    const req = route.request();
    if (new URL(req.url()).origin === baseURL) return route.continue();
    errors.push('Unexpected external ' + req.resourceType());
    return route.abort();
  });
  if (session)
    await page
      .context()
      .addCookies([
        { name: 'fixture', value: session, url: baseURL, httpOnly: true },
      ]);
  await page.goto('/b2b');
  const theme = width === 320 ? 'light' : 'dark';
  await page.getByRole('combobox', { name: 'Giao diện' }).selectOption(theme);
  await page
    .locator('html[data-theme=' + theme + ']')
    .waitFor({ state: 'attached' });
  return page;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
async function submit(page, name, action, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/expert-requests') &&
        res.request().method() === 'POST' &&
        res.request().postDataJSON().action === action,
    ),
    button(page, name).press('Enter'),
  ]);
  assert.equal(response.status(), status, name);
  // The UI discards error bodies. Assert the error state in the page.
  if (response.ok()) return response.json();
}

async function fits(page) {
  if (!(await page.evaluate(() => !!globalThis.axe)))
    await page.addScriptTag({
      path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
    });
  const violations = await page.evaluate(async () =>
    (
      await globalThis.axe.run(globalThis.document, {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'],
        },
      })
    ).violations.map((v) => [v.id, v.nodes[0].target]),
  );
  assert.deepEqual(violations, []);
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
    'B2B overflow',
  );
}
const date = (days) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const event = 'Test workshop';
const heading = (page) => page.getByRole('heading', { name: event, level: 3 });
const confirmed = (page) => page.getByText('Đã chốt lịch', { exact: true });
try {
  for (const server of [closed, enabled]) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  const guest = await open(closed);
  await button(guest, 'Menu').press('Enter');
  await guest
    .locator('#site-nav')
    .getByRole('link', { name: 'B2B', exact: true })
    .press('Enter');
  await guest.locator('#site-nav').waitFor({ state: 'hidden' });
  await button(guest, 'Kiểm tra quyền điều phối').waitFor();
  const plans = await guest.locator('main').innerText();
  for (const label of [
    'Enterprise',
    'Professional Organizer',
    '499.000',
    '4.990.000',
    '199.000',
  ])
    assert.ok(plans.includes(label), label);
  for (const amount of [
    '5.988.000',
    '998.000',
    '2.388.000',
    '1.996.000',
    '392.000',
  ])
    assert.ok(plans.includes(amount), amount);
  await button(guest, '3 tháng').press('Enter');
  await guest.getByText(/Chưa đủ một kỳ/).waitFor();
  assert.match(await guest.locator('main').innerText(), /98\.000/);
  await submit(guest, 'Kiểm tra quyền điều phối', 'list', 503);
  await guest.getByRole('alert').waitFor();
  assert.equal(await guest.locator('main form').count(), 0);
  await fits(guest);
  await button(guest, 'Menu').press('Enter');
  await button(guest, 'Switch to English').press('Enter');
  await button(guest, '6 months').press('Enter');
  const english = await guest.locator('main').innerText();
  assert.ok(english.includes('196,000') && english.includes('2,994,000'));
  await fits(guest);

  const org = await open(enabled, 'one');
  const biz = await open(enabled, 'two', 1280);
  await submit(org, 'Kiểm tra quyền điều phối', 'list');
  await org.getByText('Chưa có yêu cầu.', { exact: true }).waitFor();
  await org.locator('[name=enterpriseId]').selectOption(partner.id);
  await org.locator('[name=event]').fill(event);
  await org.locator('[name=skills]').fill('UX research');
  await org.locator('[name=deadline]').fill(date(4));
  // Lose the first 201 after commit, then check a replay uses the same key and row.
  let committed;
  let firstBody;
  const endpoint = new URL('/api/expert-requests', org.url()).href;
  await org.route(
    endpoint,
    async (route) => {
      firstBody = route.request().postDataJSON();
      const result = await route.fetch({ maxRedirects: 0 });
      assert.equal(result.status(), 201);
      committed = (await result.json()).request.id;
      await route.abort('failed');
    },
    { times: 1 },
  );
  const retried = await submit(org, 'Tạo yêu cầu', 'create', 200);
  assert.equal(retried.created, false);
  assert.equal(retried.request.id, committed);
  assert.equal(firstBody.action, 'create');
  await heading(org).waitFor();
  assert.equal(await heading(org).count(), 1);
  await fits(org);

  await submit(biz, 'Kiểm tra quyền điều phối', 'list');
  await heading(biz).waitFor();
  assert.equal(await biz.locator('[name=enterpriseId]').count(), 0);
  await biz.locator('[name=expert]').fill('Test mentor');
  await biz.locator('[name=slot]').fill(date(2) + 'T09:00');
  await submit(biz, 'Đề xuất giờ', 'propose');
  await button(biz, 'Xác nhận giờ').waitFor();
  await fits(biz);

  await submit(org, 'Tải lại', 'list');
  const newTime = date(2) + 'T10:30';
  await org.locator('[name=slot]').fill(newTime);
  const updated = await submit(org, 'Đề xuất giờ', 'propose');
  assert.equal(updated.request.slot, newTime);
  await org.getByText(/10:30/).first().waitFor();
  const accepted = await submit(org, 'Xác nhận giờ', 'confirm');
  assert.equal(accepted.request.status, 'proposed');
  assert.equal(await confirmed(org).count(), 0);

  // The other tab still shows the first slot. It cannot confirm the counter-offer by mistake.
  await submit(biz, 'Xác nhận giờ', 'confirm', 409);
  await biz.getByRole('alert').waitFor();
  await heading(biz).waitFor({ state: 'detached' });
  await biz.reload();
  await submit(biz, 'Kiểm tra quyền điều phối', 'list');
  await biz.getByText(/10:30/).first().waitFor();
  const both = await submit(biz, 'Xác nhận giờ', 'confirm');
  assert.equal(both.request.id, accepted.request.id);
  assert.equal(both.request.slot, newTime);
  await confirmed(biz).waitFor();
  await org.reload();
  await submit(org, 'Kiểm tra quyền điều phối', 'list');
  await confirmed(org).waitFor();
  assert.equal(await button(org, 'Từ chối').count(), 0);
  await fits(org);
  businessAllowed = false;
  await submit(biz, 'Tải lại', 'list', 403);
  await biz.getByRole('alert').waitFor();
  await heading(biz).waitFor({ state: 'detached' });
  // Expiry clears the page even without another request.
  orgExpiry = Date.now() + 1800;
  await submit(org, 'Tải lại', 'list');
  await heading(org).waitFor();
  await org.getByRole('alert').waitFor();
  await heading(org).waitFor({ state: 'detached' });
  assert.equal(await org.locator('main form').count(), 0);
  // Even a successful response in flight at expiry must not restore the old page.
  orgExpiry = Date.now() + 1800;
  await submit(org, 'Tải lại', 'list');
  await heading(org).waitFor();
  await org.route(
    endpoint,
    async (route) => {
      const response = await route.fetch({ maxRedirects: 0 });
      assert.equal(response.status(), 200);
      await org.getByRole('alert').waitFor();
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await submit(org, 'Tải lại', 'list');
  await org.evaluate(
    () =>
      new Promise((r) =>
        globalThis.requestAnimationFrame(() =>
          globalThis.requestAnimationFrame(r),
        ),
      ),
  );
  assert.equal(await heading(org).count(), 0);
  assert.equal(await org.locator('main form').count(), 0);
  orgExpiry = Date.now() + 300000;
  await submit(org, 'Tải lại', 'list');
  await heading(org).waitFor();
  // A lost server session must also remove previously displayed private data.
  await org.context().clearCookies();
  await submit(org, 'Tải lại', 'list', 401);
  await org.getByRole('alert').waitFor();
  await heading(org).waitFor({ state: 'detached' });
  assert.equal(await org.locator('[name=enterpriseId]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS B2B closed default, budget VI/EN, keyboard, mobile, axe, two parties, lost response, conflicts, revocation, expiry and late responses. No external requests.',
  );
} finally {
  await browser.close();
  for (const server of [closed, enabled]) {
    server.close();
    server.closeAllConnections();
  }
  await rm(dir, { recursive: true, force: true });
}
