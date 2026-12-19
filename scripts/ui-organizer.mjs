// After npm ci and Playwright Chromium setup, run node scripts/ui-organizer.mjs.
// Set ORGANIZER_SCREENSHOTS to an output directory to save each audited state.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import axe from 'axe-core';
import { chromium } from 'playwright';
import { build } from 'vite';

const entry = 'organizer-entry.tsx';
const { output } = await build({
  configFile: false,
  envFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'organizer-fixture',
      resolveId: (id) => (id === entry ? id : null),
      load: (id) =>
        id === entry
          ? `
        import { createRoot } from 'react-dom/client';
        import '/src/styles.css';
        import '/src/features/theme/theme.css';
        import { ProfessionalOrganizer } from '/src/features/organizer/ProfessionalOrganizer.tsx';
        createRoot(document.getElementById('root')).render(<ProfessionalOrganizer />);
      `
          : null,
    },
  ],
  build: {
    write: false,
    assetsInlineLimit: () => true,
    rolldownOptions: { input: entry },
  },
});

const origin = 'https://organizer.invalid/';
const css = output.find((file) => file.fileName.endsWith('.css')).source;
const js = output.find((file) => file.type === 'chunk').code;
const errors = [];
const browser = await chromium.launch({ chromiumSandbox: true });

async function check(width, theme) {
  const page = await browser.newPage({
    viewport: { width, height: 880 },
    offline: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => errors.push(error.message));
  const html = `<!doctype html><html lang="vi" data-theme="${theme}">
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Professional Organizer</title>
    <link rel="stylesheet" href="/fixture.css">
    <main id="root"></main><script type="module" src="/fixture.js"></script></html>`;
  const files = new Map([
    [origin, { contentType: 'text/html', body: html }],
    [origin + 'fixture.css', { contentType: 'text/css', body: css }],
    [origin + 'fixture.js', { contentType: 'text/javascript', body: js }],
  ]);
  await page.context().route('**/*', (route) => {
    const request = route.request();
    const file = files.get(request.url());
    if (request.method() === 'GET' && file) return route.fulfill(file);
    errors.push(request.resourceType() + ' request blocked');
    return route.abort();
  });
  await page.goto(origin);
  await page.addScriptTag({ content: axe.source });
  const by = (role, name) => page.getByRole(role, { name });
  const button = (name) => by('button', name);
  const press = (key) => page.keyboard.press(key);
  const visible = (text) => page.getByText(text).waitFor();
  const focus = async (locator) => {
    assert(
      await locator.evaluate((el) => el === globalThis.document.activeElement),
      String(locator),
    );
  };
  async function audit(stage) {
    await page.evaluate(() => globalThis.document.fonts.ready);
    const overflow = await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth - globalThis.innerWidth,
    );
    assert.equal(overflow, 0, stage + ' overflows at ' + width + 'px');
    const violations = await page.evaluate(async () =>
      (await globalThis.axe.run()).violations.map(({ id, nodes }) => [
        id,
        nodes.map((n) => n.target),
      ]),
    );
    assert.deepEqual(
      violations,
      [],
      stage + ' (' + width + 'px, ' + theme + ')',
    );
    if (process.env.ORGANIZER_SCREENSHOTS) {
      await page.screenshot({
        fullPage: true,
        path: join(
          process.env.ORGANIZER_SCREENSHOTS,
          stage + '-' + width + '-' + theme + '.png',
        ),
      });
    }
  }

  const monthly = by('radio', /199\.000đ\/tháng/);
  const quarterly = by('radio', /499\.000đ\/3 tháng/);
  const org = by('combobox', 'Tổ chức mẫu');
  const login = button('Đăng nhập mô phỏng');
  const code = by('textbox', 'Mã xác minh mẫu');
  const badge = page.getByText('Tích xanh mô phỏng', { exact: true });
  const role = by('combobox', 'Vai trò');
  const sponsors = by('radio', 'Doanh nghiệp');
  const students = by('radio', 'Thí sinh');
  const locked = async () => {
    assert.equal(await badge.count(), 0);
    assert.equal(await role.count(), 0);
    assert.equal(await students.count(), 0);
    assert.equal(await sponsors.count(), 0);
  };

  await login.waitFor();
  assert(await monthly.isChecked());
  await quarterly.waitFor();
  await locked();
  await audit('plans');

  // Navigate from the first tab stop through verification using the keyboard.
  await press('Tab');
  await focus(monthly);
  const threeMonths = width === 320;
  if (threeMonths) await press('ArrowRight');
  await press('Tab');
  await focus(org);
  await press(threeMonths ? 't' : 'h');
  await press('Tab');
  await focus(login);
  await press('Enter');
  await code.waitFor();
  await focus(code);
  await locked();
  await press('Enter');
  const error = page.getByRole('alert');
  await error.waitFor();
  const empty = await error.innerText();
  assert(empty.trim());
  await locked();
  await code.fill('111111');
  await press('Enter');
  await error.waitFor();
  assert.notEqual(await error.innerText(), empty);
  await locked();
  await audit('error');

  const organization = threeMonths ? 'Trường Sao Bắc' : 'Hiệp hội Sáng Tạo';
  await focus(code);
  if (theme === 'light') {
    await button('Quay lại').click();
    assert(await (threeMonths ? quarterly : monthly).isChecked());
    assert.equal(await org.locator('option:checked').innerText(), organization);
    await login.click();
    assert.equal(await code.inputValue(), '');
  }
  await page.keyboard.type('246810');
  assert.equal(await error.count(), 0);
  await press('Enter');
  await badge.waitFor();
  await focus(by('heading', organization));
  await visible(threeMonths ? '499.000đ/3 tháng' : '199.000đ/tháng');

  const start = button('Bật quảng cáo mẫu');
  const stop = button('Tắt quảng cáo mẫu');
  assert(await students.isChecked());
  await visible(/Quảng cáo mô phỏng.*Bản nháp/);
  await by('heading', 'Mở đơn dự thi').waitFor();
  await press('Tab');
  await focus(button('Đăng xuất'));
  await press('Tab');
  await focus(students);
  await press('Tab');
  await focus(start);
  await press('Space');
  await stop.waitFor();
  await press('Shift+Tab');
  await press('ArrowRight');
  await focus(sponsors);
  await by('heading', 'Tìm nhà tài trợ').waitFor();
  await start.click();
  await students.check();
  await stop.click();
  await sponsors.check();
  await stop.waitFor();

  assert.equal(await role.inputValue(), '');
  await visible('Chưa chọn vai trò');
  await audit('empty');
  await visible(/Quảng cáo mô phỏng.*Đang bật/);
  const connect = button('Kết nối mô phỏng');
  const cancel = button('Hủy kết nối');
  assert.equal(await connect.count(), 0);
  await press('Tab');
  await focus(stop);
  await press('Tab');
  for (const label of ['Cố vấn', 'Giám khảo', 'Chuyên gia']) {
    await focus(role);
    await role.selectOption({ label });
    await connect.waitFor();
    await press('Tab');
    await focus(connect);
    await press('Enter');
    await cancel.waitFor();
    await visible('Đã kết nối mô phỏng');
    await press('Shift+Tab');
  }
  await audit('organizer');
  await role.selectOption({ label: 'Cố vấn' });
  await cancel.click();
  await connect.waitFor();
  await role.selectOption({ label: 'Chuyên gia' });
  await cancel.waitFor();

  if (threeMonths) await button('Đăng xuất').click();
  else await page.reload();
  await login.waitFor();
  await locked();
  assert(await monthly.isChecked());
  assert.equal(await org.locator('option:checked').innerText(), 'CLB Sao Mai');
  await login.click();
  await code.fill('246810');
  await button('Xác minh mô phỏng').click();
  await badge.waitFor();
  assert.equal(await role.inputValue(), '');
  await role.selectOption({ label: 'Chuyên gia' });
  await connect.waitFor();
  await sponsors.check();
  await start.waitFor();
  assert.deepEqual(
    await page.evaluate(() => [
      globalThis.localStorage.length,
      globalThis.sessionStorage.length,
    ]),
    [0, 0],
  );
  await page.close();
  assert.deepEqual(errors, []);
  console.log(
    `Organizer ${width}px ${theme}: plans, verification, ads, experts, reset, keyboard, no overflow or axe violations`,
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
