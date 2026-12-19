// Browser sessions and the identity adapter exist only in tests.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../server/serve.mjs';
import { expertFixture, origin } from './expert-fixture.mjs';

const hostedLinux =
  process.platform === 'linux' &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted';
const browser = await chromium.launch({ chromiumSandbox: !hostedLinux });
const dir = await mkdtemp(join(tmpdir(), 'expert-ui-'));
const closed = createServer();
const { auth, store, sessions } = expertFixture(join(dir, 'requests.sqlite'));
const orgSession = sessions.get('org').session;
const partner = sessions.get('biz').organization;
const enabled = createServer({ auth, store });
// Only the test browser's exact HTTP loopback origin stands in for HTTPS here.
enabled.prependListener('request', (req) => {
  if (
    req.url === '/api/expert-requests' &&
    req.headers.origin === 'http://127.0.0.1:' + enabled.address().port
  )
    req.headers.origin = origin;
});

const errors = [];
async function setSession(page, value, url = new URL(page.url()).origin) {
  await page
    .context()
    .addCookies([{ name: auth.cookieName, value, url, httpOnly: true }]);
}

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
  if (session) await setSession(page, session, baseURL);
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
    .getByRole('link', { name: 'Nâng cấp', exact: true })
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

  const blockHomeImages = (route) => {
    const request = route.request();
    return request.resourceType() === 'image' &&
      new URL(request.url()).origin !== new URL(guest.url()).origin
      ? route.abort()
      : route.fallback();
  };
  await guest.route('**/*', blockHomeImages);
  await guest.goto('/');
  await guest.getByRole('link', { name: 'Explore B2B plans' }).press('Enter');
  await guest.waitForURL('**/b2b');
  await guest.unroute('**/*', blockHomeImages);
  const enterprise = guest.getByRole('region', {
    name: 'Enterprise',
    exact: true,
  });
  await enterprise
    .getByRole('link', { name: /Choose Enterprise.*4,990,000/ })
    .press('Enter');
  await guest.getByRole('heading', { name: 'B2B sign-in' }).waitFor();
  assert.match(
    await guest.locator('main').innerText(),
    /Enterprise · 4,990,000 ₫\/year/,
  );
  await fits(guest);
  await button(guest, 'Use demo Enterprise').press('Enter');
  await guest.waitForURL('**/b2b?plan=enterprise-year');
  const saveAnnual = enterprise.getByRole('button', {
    name: /Choose Enterprise.*4,990,000/,
  });
  await saveAnnual.press('Enter');
  await enterprise
    .getByRole('button', { name: /Saved Enterprise.*4,990,000/ })
    .waitFor();
  await guest.reload();
  assert.equal(
    await enterprise
      .getByRole('button', { name: /Saved Enterprise.*4,990,000/ })
      .isDisabled(),
    true,
  );
  await submit(guest, 'Check scheduling access', 'list', 503);
  await button(guest, 'Sign out of demo').press('Enter');
  await enterprise
    .getByRole('link', { name: /Choose Enterprise.*4,990,000/ })
    .waitFor();
  await guest.getByRole('link', { name: 'B2B sign-in' }).press('Enter');
  await button(guest, 'Use demo Professional Organizer').press('Enter');
  const demoOrganizer = guest.getByRole('region', {
    name: 'Professional Organizer',
  });
  await demoOrganizer
    .getByRole('button', { name: /Choose Professional Organizer.*499,000/ })
    .press('Enter');
  await demoOrganizer
    .getByRole('button', { name: /Saved Professional Organizer.*499,000/ })
    .waitFor();
  await button(guest, 'Sign out of demo').press('Enter');
  await guest.getByRole('link', { name: 'B2B sign-in' }).press('Enter');
  await button(guest, 'Use demo Enterprise').press('Enter');
  await enterprise
    .getByRole('button', { name: /Saved Enterprise.*4,990,000/ })
    .waitFor();

  const org = await open(enabled, 'org');
  const biz = await open(enabled, 'biz', 1280);
  await submit(org, 'Kiểm tra quyền điều phối', 'list');
  await org.getByText('Chưa có yêu cầu.', { exact: true }).waitFor();
  const endpoint = new URL('/api/expert-requests', org.url()).href;
  const company = org.locator('[name=enterpriseId]');
  async function fillDraft() {
    await org.locator('[name=event]').fill(event);
    await org.locator('[name=skills]').fill('UX research');
    await org.locator('[name=deadline]').fill(date(4));
  }

  // A grant change cannot silently retarget a draft to the new first option.
  await company.selectOption(partner.id);
  await fillDraft();
  const organizer = sessions.get('org');
  const original = organizer.partners;
  const replacement = structuredClone(original[0]);
  replacement.organization.id = 'biz-2';
  replacement.organization.name = 'Test biz-2';
  replacement.membership.organizationId = 'biz-2';
  replacement.incoming.organizationId = 'biz-2';
  replacement.outgoing.partnerId = 'biz-2';
  organizer.partners = [replacement];
  await submit(org, 'Tải lại', 'list');
  await company.locator('option[value="biz-2"]').waitFor({ state: 'attached' });
  assert.equal(await company.inputValue(), '');
  await fillDraft();
  assert.deepEqual(
    await company.evaluate((el) =>
      Array.from(el.form.querySelectorAll(':invalid'), (field) => field.name),
    ),
    ['enterpriseId'],
  );
  let creates = 0;
  const countCreates = (req) => {
    if (
      req.url() === endpoint &&
      req.method() === 'POST' &&
      req.postDataJSON().action === 'create'
    )
      creates++;
  };
  org.on('request', countCreates);
  await org.locator('[name=event]').press('Enter');
  organizer.partners = original;
  await submit(org, 'Tải lại', 'list');
  org.off('request', countCreates);
  assert.equal(creates, 0);
  await company.selectOption(partner.id);
  await fillDraft();
  // Lose the first 201 after commit, then check a replay uses the same key and row.
  let committed;
  let firstBody;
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

  // Both users can view the proposal. A stale tab must not confirm as the other user.
  const before = await submit(org, 'Tải lại', 'list');
  await org.getByText('Chưa bên nào xác nhận.', { exact: true }).waitFor();
  assert.equal(before.requests[0].id, committed);
  await setSession(org, 'biz');
  await submit(org, 'Xác nhận giờ', 'confirm', 409);
  await org.getByRole('alert').waitFor();
  await heading(org).waitFor({ state: 'detached' });
  assert.equal(await org.locator('main form').count(), 0);
  await setSession(org, 'org');
  const after = await submit(org, 'Tải lại', 'list');
  assert.deepEqual(after.requests, before.requests);
  assert.equal(after.requests[0].organizerConfirmed, false);
  assert.equal(after.requests[0].enterpriseConfirmed, false);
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
  sessions.get('biz').membership.canCoordinate = false;
  await submit(biz, 'Tải lại', 'list', 403);
  await biz.getByRole('alert').waitFor();
  await heading(biz).waitFor({ state: 'detached' });
  // Expiry clears the page even without another request.
  orgSession.expiresAt = Date.now() + 1800;
  await submit(org, 'Tải lại', 'list');
  await heading(org).waitFor();
  await org.getByRole('alert').waitFor();
  await heading(org).waitFor({ state: 'detached' });
  assert.equal(await org.locator('main form').count(), 0);
  // Even a successful response in flight at expiry must not restore the old page.
  orgSession.expiresAt = Date.now() + 1800;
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
  orgSession.expiresAt = Date.now() + 300000;
  await submit(org, 'Tải lại', 'list');
  await heading(org).waitFor();
  // A lost server session must also remove previously displayed private data.
  await org.context().clearCookies();
  await submit(org, 'Tải lại', 'list', 401);
  await org.getByRole('alert').waitFor();
  assert.match(
    await org.getByRole('alert').innerText(),
    /kiểm tra danh sách trước khi thử lại/,
  );
  await heading(org).waitFor({ state: 'detached' });
  assert.equal(await org.locator('[name=enterpriseId]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS B2B upgrade, demo sign-in and plan storage, closed default, budget VI/EN, keyboard, mobile, axe, two parties, partner replacement, session switch, lost response, conflicts, revocation, expiry and late responses. No external requests.',
  );
} finally {
  await browser.close();
  for (const server of [closed, enabled]) {
    server.close();
    server.closeAllConnections();
  }
  await rm(dir, { recursive: true, force: true });
}
