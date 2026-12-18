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
  for (const width of [320, 390, 768, 1024, 1216, 1440]) {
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
    await page.clock.setFixedTime(new Date('2026-12-18T08:00:00Z'));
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
    if (width >= 1024) {
      const about = await page
        .locator('#site-nav a[href="/about"]')
        .boundingBox();
      const create = await page
        .locator('header a.btn-white:visible')
        .boundingBox();
      assert(
        about && create && about.x + about.width <= create.x,
        'About overlaps Create Project at ' + width,
      );
      const [search, filters, results, sidebar] = await Promise.all([
        page.getByRole('search').first().boundingBox(),
        page.getByRole('complementary', { name: 'Bộ lọc' }).boundingBox(),
        page.getByRole('region', { name: 'Kết quả tìm kiếm' }).boundingBox(),
        page
          .getByRole('complementary', { name: 'Khám phá cuộc thi' })
          .boundingBox(),
      ]);
      assert(search && filters && results && sidebar);
      assert(filters.x + filters.width <= results.x);
      assert(results.x + results.width <= sidebar.x);
      assert(Math.abs(filters.y - results.y) <= 1);
      assert(Math.abs(results.y - sidebar.y) <= 1);
      assert(search.y + search.height <= sidebar.y);
    }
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
    const competitionMap = page.getByRole('region', {
      name: 'Bản đồ cuộc thi',
      exact: true,
    });
    assert.equal(
      await page.getByRole('heading', { name: '🔥 Đang thịnh hành' }).count(),
      1,
    );
    assert.equal(
      await page.getByRole('heading', { name: '⏰ Sắp hết hạn' }).count(),
      1,
    );
    if (width < 1024) {
      await page
        .getByRole('link', { name: 'Bản đồ cuộc thi', exact: true })
        .click();
      assert.equal(new URL(page.url()).hash, '#contest-map');
    }
    await competitionMap.scrollIntoViewIfNeeded();
    const mapInput = competitionMap.getByRole('textbox', {
      name: 'Tỉnh, thành phố hoặc tên cuộc thi',
    });
    const mapCanvas = competitionMap.getByRole('region', {
      name: 'Bản đồ tương tác Việt Nam',
    });
    await competitionMap
      .getByRole('button', { name: 'Xem toàn Việt Nam' })
      .waitFor();
    const overviewZoom = Number(await mapCanvas.getAttribute('data-zoom'));
    assert(overviewZoom > 0 && overviewZoom < 12);
    const checkIslandLabels = async () => {
      const bounds = await mapCanvas.boundingBox();
      assert(bounds);
      for (const name of ['QĐ Hoàng Sa', 'QĐ Trường Sa']) {
        const label = mapCanvas.getByText(name, { exact: true });
        await label.waitFor();
        const box = await label.boundingBox();
        assert(box && box.x >= bounds.x);
        assert(box.x + box.width <= bounds.x + bounds.width);
        assert(
          box.y >= bounds.y && box.y + box.height <= bounds.y + bounds.height,
        );
      }
    };
    await checkIslandLabels();
    await mapInput.fill('HN');
    await mapInput.press('Enter');
    await competitionMap.getByRole('heading', { name: 'Hà Nội' }).waitFor();
    await mapCanvas.and(page.locator('[data-zoom="12"]')).waitFor();
    await competitionMap.getByRole('button', { name: 'Phóng to' }).click();
    await mapCanvas.and(page.locator('[data-zoom="13"]')).waitFor();
    await competitionMap.getByRole('link', { name: 'HACK@HUSTLY' }).click();
    await page.getByRole('dialog', { name: 'HACK@HUSTLY' }).waitFor();
    await page.keyboard.press('Escape');
    await competitionMap
      .getByRole('button', { name: 'Xem toàn Việt Nam' })
      .click();
    await mapCanvas
      .and(page.locator(`[data-zoom="${overviewZoom}"]`))
      .waitFor();
    await checkIslandLabels();
    await mapCanvas
      .locator('[aria-label="TP. Hồ Chí Minh · 1 cuộc thi"]')
      .click();
    await competitionMap
      .getByRole('heading', { name: 'TP. Hồ Chí Minh', exact: true })
      .waitFor();
    await competitionMap.getByRole('link', { name: 'HT Test 1' }).waitFor();
    await mapInput.fill('cuộc thi ở Đà Nẵng');
    await mapInput.press('Enter');
    await competitionMap
      .getByRole('heading', { name: 'Đà Nẵng', exact: true })
      .waitFor();
    await competitionMap
      .getByText('Chưa có cuộc thi đang diễn ra trong dữ liệu mẫu tại đây.')
      .waitFor();
    await mapInput.fill('xyz-khong-co-dia-diem');
    await competitionMap
      .getByText('Không tìm thấy địa điểm phù hợp.')
      .waitFor();
    await fit('Map');
    await page.goto('/');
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
      'px · pagination, title search, filters, details, reload, reset, map search and zoom, language, projects, same-origin requests',
    );
    await context.close();
  }
} finally {
  await browser.close();
  await web?.close();
}
