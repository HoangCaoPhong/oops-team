// Run node scripts/ui-b2b.mjs after npm run build. No server or API required.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright';

const origin = 'https://b2b.invalid';
const hostedLinux =
  process.platform === 'linux' &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted';
const browser = await chromium.launch({ chromiumSandbox: !hostedLinux });

async function check(width, theme) {
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width, height: width < 1024 ? 560 : 880 },
    offline: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.context().route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin && request.method() === 'GET') {
      if (
        request.isNavigationRequest() &&
        ['/enterprise', '/organizer'].includes(decodeURI(url.pathname))
      )
        return route.fulfill({ path: 'dist/index.html' });
      if (/^\/assets\/[\w.-]+\.(js|css|woff2?)$/.test(url.pathname))
        return route.fulfill({ path: 'dist' + url.pathname });
    }
    errors.push(
      'Unexpected ' + request.method() + ' ' + url.origin + url.pathname,
    );
    return route.abort();
  });

  const main = page.getByRole('main');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const nav = page.locator('#site-nav');
  const button = (name) => main.getByRole('button', { name });
  const enterprise = button('Đăng nhập demo');
  const organizer = button('Đăng nhập mô phỏng');
  const press = (key) => page.keyboard.press(key);
  const focused = (locator) =>
    locator.evaluate((el) => el === globalThis.document.activeElement);

  async function inspect(stage) {
    await page.evaluate(() => globalThis.document.fonts.ready);
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    assert.equal(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth,
      ),
      width,
      stage,
    );
    assert.equal(
      await page.locator('a[href^="http"], a[href^="mailto:"]').count(),
      0,
    );
    assert.deepEqual(errors, []);
    const violations = await page.evaluate(async () =>
      (await globalThis.axe.run()).violations.map(({ id, nodes }) => [
        id,
        nodes[0].target,
      ]),
    );
    assert.deepEqual(violations, [], stage + ' ' + JSON.stringify(violations));
    if (process.env.B2B_SCREENSHOTS) {
      // Keep the sticky header at the top of a full-page capture.
      if (stage !== 'menu')
        await page.evaluate(() => globalThis.scrollTo(0, 0));
      await page.screenshot({
        fullPage: stage !== 'menu',
        path: join(
          process.env.B2B_SCREENSHOTS,
          `${stage}-${width}-${theme}.png`,
        ),
      });
    }
  }

  async function navigate(path) {
    const upgrade = nav.locator('a[href="/b2b"]');
    assert.equal(await upgrade.textContent(), 'Nâng cấp');
    if (width < 1024) {
      await menu.press('Enter');
      await nav.waitFor();
      await press('Escape');
      await nav.waitFor({ state: 'hidden' });
      assert(await focused(menu));
      await press('Enter');
      await nav.waitFor();
      const count = await nav.locator('a').count();
      for (let i = 0; i < count && !(await focused(upgrade)); i++) {
        await press('Tab');
      }
      assert(await focused(upgrade), 'Tab reaches Nâng cấp');
      await inspect('menu');
      await press('Enter');
      await nav.waitFor({ state: 'hidden' });
    } else {
      await upgrade.press('Enter');
    }
    await page.waitForURL('/b2b');
    assert.equal(await upgrade.getAttribute('aria-current'), 'page');
    assert.equal(
      await nav.locator('a[href="/enterprise"], a[href="/organizer"]').count(),
      0,
    );
    await main.locator(`a[href="${path}"]`).press('Enter');
    await page.waitForURL(path);
    await main.locator('h1:focus').waitFor();
  }

  async function verify(login, wrong, correct, badge) {
    await login.press('Enter');
    const code = main.getByRole('textbox', { name: /Mã xác minh/ });
    await code.fill(wrong);
    await code.press('Enter');
    await main.getByRole('alert').waitFor();
    assert.equal(await main.getByText(badge).count(), 0);
    await code.fill(correct);
    await code.press('Enter');
    await main.getByText(badge).waitFor();
  }

  await page.goto('/enterprise');
  await page.addScriptTag({ content: axe.source });
  await page.getByRole('combobox', { name: 'Giao diện' }).selectOption(theme);
  await enterprise.waitFor();
  await main.getByRole('radio', { name: /4\.990\.000đ\/năm/ }).check();
  await inspect('enterprise');
  await verify(enterprise, '246810', '482610', 'Đã xác minh demo');
  await main.getByRole('combobox', { name: 'Vị trí tuyển dụng' }).waitFor();
  await inspect('verified');

  await navigate('/organizer');
  await organizer.waitFor();
  assert.match(await page.title(), /Professional Organizer/);
  await main.getByRole('radio', { name: /499\.000đ\/3 tháng/ }).check();
  await inspect('organizer');
  if (width === 320) {
    const org = main.getByRole('combobox', { name: 'Tổ chức mẫu' });
    await organizer.focus();
    // The browser can consider controls hidden by the sticky header visible.
    await org.evaluate((el) =>
      globalThis.scrollBy(0, el.getBoundingClientRect().top - 4),
    );
    await press('Shift+Tab');
    const visible = await org.evaluate(async (el) => {
      await new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
      const bar = el.ownerDocument
        .querySelector('header.sticky')
        .getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return (
        el.matches(':focus-visible') &&
        box.top >= bar.bottom &&
        box.bottom <= globalThis.innerHeight
      );
    });
    assert.ok(visible, 'Shift+Tab obscured Tổ chức mẫu');
  }
  await verify(organizer, '482610', '246810', 'Tích xanh mô phỏng');
  await main.getByRole('radio', { name: 'Doanh nghiệp' }).check();
  await button('Bật quảng cáo mẫu').press('Enter');
  await main.getByText(/Quảng cáo mô phỏng.*Đang bật/).waitFor();
  await main
    .getByRole('combobox', { name: 'Vai trò' })
    .selectOption({ label: 'Chuyên gia' });
  await button('Kết nối mô phỏng').press('Enter');
  await main.getByText('Đã kết nối mô phỏng').waitFor();
  await inspect('connected');

  await navigate('/enterprise');
  await enterprise.waitFor();
  assert(
    await main.getByRole('radio', { name: /499\.000đ\/tháng/ }).isChecked(),
  );
  await page.goBack();
  await page.waitForURL('/b2b');
  await page.goBack();
  await organizer.waitFor();
  assert(
    await main.getByRole('radio', { name: /199\.000đ\/tháng/ }).isChecked(),
  );
  await page.locator('footer a[href="/enterprise"]').press('Enter');
  await enterprise.waitFor();
  await page.locator('footer a[href="/organizer"]').press('Enter');
  await organizer.waitFor();
  await page.reload();
  await organizer.waitFor();
  // Direct links must use the same local-only layout after route decoding.
  for (const [path, login] of [
    ['/%6Frganizer', organizer],
    ['/%65nterprise', enterprise],
  ]) {
    await page.goto(path);
    await login.waitFor();
    assert.equal(
      await page.locator('a[href^="http"], img[src^="http"]').count(),
      0,
    );
  }
  await page.close();
  assert.deepEqual(errors, []);
  console.log(
    `B2B ${width}px ${theme}: navigation, separate verification, session reset, axe, no external/API requests`,
  );
}

try {
  for (const theme of ['light', 'dark']) {
    await check(320, theme);
    await check(1280, theme);
  }
} finally {
  await browser.close();
}
