// Run against the built frontend. Block requests to the original site, including remote images.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

process.env.AI_PROVIDER = 'rules';
const browser = await chromium.launch();
let web;
try {
  web = await preview({
    preview: { host: '127.0.0.1', port: 0, open: false },
    logLevel: 'error',
  });
  const baseURL = 'http://127.0.0.1:' + web.httpServer.address().port;
  for (const width of [320, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 900 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    const errors = [],
      unexpected = [];
    await context.route('**/*', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const expectedMethod =
        url.pathname === '/api/ai-overview' ? 'POST' : 'GET';
      if (req.resourceType() === 'image') return route.abort();
      if (url.origin !== baseURL || req.method() !== expectedMethod) {
        unexpected.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    page.on('pageerror', (e) => errors.push(e.message));
    const button = (name) => page.getByRole('button', { name, exact: true });
    const menu = async () => {
      if (width < 1024) await button('Menu').click();
    };
    const cards = page.locator('[id^="comp-"]');
    const fit = async (label) => {
      const overflow = await page.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth -
          globalThis.innerWidth,
      );
      assert(
        overflow <= 0,
        label + ' at ' + width + 'px overflows by ' + overflow,
      );
    };
    await page.goto('/');
    await page.locator('#comp-ht-test-1').waitFor();
    assert.equal(await cards.count(), 10);
    await fit('Home');
    await page.getByRole('link', { name: 'Trang sau' }).click();
    await page.waitForURL('**/?page=2');
    assert.equal(await cards.count(), 2);
    await page.getByRole('link', { name: 'Trang trước' }).click();

    const input = page.locator('input[name=q]');
    await input.fill('American Computer');
    await input.press('Enter');
    const target = page.locator('#comp-acsl-2026-2027');
    await page.waitForURL('**/?q=American+Computer');
    assert.equal(await cards.count(), 1);
    if (width < 1024) await button('Bộ lọc').click();
    await page
      .getByRole('checkbox', { name: 'Học sinh THPT', exact: true })
      .check();
    if (width < 1024) await button('Xem 1 kết quả').click();
    await page.waitForURL('**/*openTo=High+School+Student');
    const filtered = page.url();
    await target.click();
    const detail = page.getByRole('dialog', { name: /American Computer/ });
    await detail.waitFor();
    assert(await detail.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press('Escape');
    await page.waitForURL(filtered);
    await target.click();
    await detail.waitFor();
    await page.reload();
    await button('Đóng').click();
    await page.waitForURL(filtered);
    assert.equal(await cards.count(), 1);
    assert.equal(await input.inputValue(), 'American Computer');
    await fit('Return');

    await input.fill('zzz-no-such-competition');
    await input.press('Enter');
    await button('Xem tất cả cuộc thi').click();
    await page.locator('#comp-ht-test-1').waitFor();
    await page.getByPlaceholder('Dán link hoặc tên cuộc thi').fill('demo');
    await button('Gửi').click();
    await page.getByText(/Bản dựng thử chưa gửi/).waitFor();
    await menu();
    await button('Switch to English').click();
    await page
      .getByPlaceholder('Search by competition, topic or eligibility')
      .waitFor();
    await menu();
    await page.locator('header a[href="/projects"]').click();
    const projects = page.locator('main article');
    await projects.first().waitFor();
    assert.equal(await projects.count(), 3);
    await fit('Projects');
    await button('Grid').click();
    await fit('Grid');
    await page.getByRole('searchbox').fill('thu nghiem');
    assert.equal(await projects.count(), 1);
    await page.getByRole('searchbox').fill('');
    await button('Open 1').click();
    assert.equal(await projects.count(), 1);
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    console.log(
      'PASS',
      width,
      'px · pagination, title search, filters, details, reload, reset, language, projects, same-origin requests',
    );
    await context.close();
  }
} finally {
  await browser.close();
  await web?.close();
}
