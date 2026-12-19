// Run against the built frontend. Block requests to the original site, including remote images.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

async function checkDeadlines(page, lang) {
  const vi = lang === 'vi';
  for (const [id, expected, forbidden] of [
    [
      'hack-at-hustly',
      vi
        ? /Hạn đăng ký.*13\/12\/2026.*Hạn nộp bài.*trước 21:00/
        : /Registration deadline.*13\/12\/2026.*Submission deadline.*before 21:00/,
      /23:59/,
    ],
    [
      'hir-writing-2026',
      vi
        ? /Đã đóng đăng ký.*Hạn nộp bài.*02\/01\/2027/
        : /Registration closed.*Submission deadline.*02\/01\/2027/,
      /Hạn đăng ký|Registration deadline/,
    ],
    [
      'animayo-2027-poster',
      vi
        ? /Hạn dự thi.*23:59.*01\/01\/2027/
        : /Entry deadline.*23:59.*01\/01\/2027/,
      /Hạn đăng ký|Registration deadline/,
    ],
    [
      'if-design-student-award-2027',
      /03\/02\/2027.*23:59 UTC\+01:00.*04\/02\/2027/,
      /01\/02\/2027/,
    ],
    [
      'blue-ocean-2027',
      vi
        ? /Trước hạn nộp bài.*21\/02\/2027.*23:59 giờ địa phương/
        : /Before the submission deadline.*21\/02\/2027.*23:59 participant’s local time/,
      /Hạn đăng ký|Registration deadline|20\/02\/2027|UTC/,
    ],
    [
      'acsl-2026-2027',
      vi
        ? /31\/12\/2026.*Cố vấn đăng ký đội/
        : /31\/12\/2026.*Team advisors register teams/,
      /23:59|UTC/,
    ],
    [
      'factorz-tai-xinh-bo-mach',
      vi ? /Chưa xác minh/ : /Unverified/,
      /Hạn đăng ký|Registration deadline|08\/11\/2026/,
    ],
  ]) {
    await page.goto('/c/' + id);
    const dialog = page.getByRole('dialog');
    const hero = dialog.locator('.cd-hero');
    await hero.waitFor();
    const visible = (await hero.innerText()).replace(/\s+/g, ' ');
    assert.match(visible, expected, id);
    assert.doesNotMatch(visible, forbidden, id);
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), id);
  }
  await page.goto('/');
}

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
    const roadmap = page.getByRole('link', {
      name: /Bài test lộ trình cá nhân/,
    });
    await roadmap.waitFor();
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
      const [search, notice, filters, results, sidebar] = await Promise.all([
        page.getByRole('search').first().boundingBox(),
        roadmap.boundingBox(),
        page.getByRole('complementary', { name: 'Bộ lọc' }).boundingBox(),
        page.getByRole('region', { name: 'Kết quả tìm kiếm' }).boundingBox(),
        page
          .getByRole('complementary', { name: 'Khám phá cuộc thi' })
          .boundingBox(),
      ]);
      assert(search && notice && filters && results && sidebar);
      assert(filters.x + filters.width <= results.x);
      assert(results.x + results.width <= sidebar.x);
      assert(Math.abs(notice.y - results.y) <= 1);
      assert(Math.abs(notice.x - filters.x) <= 1);
      assert(notice.y + notice.height <= filters.y);
      assert(Math.abs(results.y - sidebar.y) <= 1);
      assert(search.y + search.height <= sidebar.y);
    }
    await page.getByRole('link', { name: 'Trang sau' }).click();
    await page.waitForURL('**/?page=2');
    assert.equal(await cards.count(), 2);
    await page.getByRole('link', { name: 'Trang trước' }).click();

    const input = page.locator('input[name=q]');
    const checkbox = (name) =>
      page.getByRole('checkbox', { name, exact: true });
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
    if (width === 390 || width === 1216) {
      await input.fill('HIR Academic');
      await page.goBack();
      await page.waitForURL('**/?q=American+Computer');
      assert.equal(await input.inputValue(), 'American Computer');
      await page.goForward();
      await page.waitForURL(filtered);
      assert.equal(await input.inputValue(), 'American Computer');
      await target.waitFor();
      await page
        .locator('#overview-body a[href^="/c/acsl-2026-2027?"]')
        .waitFor();

      // Hold the previous overview until a different draft has been applied by a filter.
      const api = '**/api/ai-overview';
      const queries = [];
      const recordQuery = (request) => {
        if (request.url().endsWith('/api/ai-overview'))
          queries.push(request.postDataJSON().query);
      };
      page.on('request', recordQuery);
      let release;
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      await page.route(
        api,
        async (route) => {
          await pending;
          await route.fulfill({
            json: {
              source: 'mock',
              summary: 'STALE ACSL',
              picks: [{ id: 'acsl-2026-2027', reason: 'Old result' }],
              tips: [],
            },
          });
        },
        { times: 1 },
      );
      const started = page.waitForRequest(api);
      await page.reload();
      await started;
      try {
        await input.fill('HIR Acad');
        assert.equal(page.url(), filtered);
        await target.waitFor();
        if (width < 1024) await button('Bộ lọc').click();
        const research = checkbox('Nghiên cứu');
        const hackathon = checkbox('Hackathon');
        assert(await research.isEnabled());
        assert(await hackathon.isDisabled());
        const count = (box) =>
          box.locator('..').locator('[aria-hidden=true]').innerText();
        assert.equal(await count(research), '1');
        assert.equal(await count(hackathon), '0');
        assert.deepEqual(queries, ['American Computer']);
        await research.check();
        if (width < 1024) await button('Xem 1 kết quả').click();
        await page.locator('#comp-hir-writing-2026').waitFor();
        await page
          .locator('#overview-body a[href^="/c/hir-writing-2026?"]')
          .waitFor();
      } finally {
        release();
      }
      await page.waitForLoadState('networkidle');
      page.off('request', recordQuery);
      // HIR is explicitly closed. Its local summary must survive the stale ACSL reply.
      assert.deepEqual(queries, ['American Computer']);
      const summary = await page.locator('#overview-body').innerText();
      assert.match(summary, /Đã đóng đăng ký/);
      assert.match(summary, /Bản tóm tắt này được tạo theo quy tắc/);
      assert.doesNotMatch(summary, /STALE ACSL|American Computer/);
      assert.equal(new URL(page.url()).searchParams.get('q'), 'HIR Acad');
      await page.goBack();
      await page.waitForURL(filtered);
      assert.equal(await input.inputValue(), 'American Computer');
      if (width === 390) {
        await input.fill('zz-no-match');
        await button('Bộ lọc').click();
        await button('Xem 0 kết quả').click();
        await page.waitForURL('**/?q=zz-no-match&openTo=High+School+Student');
        assert.equal(await cards.count(), 0);
        await page.goBack();
        await page.waitForURL(filtered);
      }
    }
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

    // Changing a filter commits the draft, even without pressing Enter.
    await input.fill('  doi canh cua trai dat  ');
    if (width < 1024) await button('Bộ lọc').click();
    await page
      .getByRole('checkbox', { name: 'Hackathon', exact: true })
      .check();
    if (width < 1024) await button('Xem 1 kết quả').click();
    const wings = page.locator('#comp-dao-canh-trai-dat-2026');
    await wings.waitFor();
    const combined = page.url();
    assert.deepEqual(
      [...new URL(combined).searchParams],
      [
        ['q', 'doi canh cua trai dat'],
        ['type', 'Hackathon'],
        ['openTo', 'High School Student'],
      ],
    );
    // Submitting the already applied draft must not add a duplicate history entry.
    await input.press('Enter');
    await page.goBack();
    await page.waitForURL(filtered);
    await target.waitFor();
    assert.equal(await input.inputValue(), 'American Computer');
    await page.goForward();
    await page.waitForURL(combined);
    await wings.waitFor();
    assert.equal(await input.inputValue(), 'doi canh cua trai dat');
    await wings.click();
    const drawer = page.getByRole('dialog', { name: /Đôi Cánh/ });
    await drawer.waitFor();
    const detailUrl = page.url();
    assert.equal(new URL(detailUrl).search, new URL(combined).search);
    await page.goBack();
    await page.waitForURL(combined);
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await input.inputValue(), 'doi canh cua trai dat');
    assert.equal(await cards.count(), 1);
    await button('Bỏ lọc Hackathon').waitFor();
    await button('Bỏ lọc Học sinh THPT').waitFor();
    await page.goForward();
    await page.waitForURL(detailUrl);
    await drawer.waitFor();
    await page.goBack();
    await page.waitForURL(combined);
    await page.reload();
    await wings.waitFor();
    assert.equal(await cards.count(), 1);
    assert.equal(await input.inputValue(), 'doi canh cua trai dat');
    await button('Bỏ lọc Hackathon').waitFor();
    await button('Bỏ lọc Học sinh THPT').waitFor();

    await input.fill('HIR Academic');
    await button('Bỏ lọc Học sinh THPT').click();
    await page
      .getByText('Không có cuộc thi nào khớp.', { exact: true })
      .waitFor();
    assert.equal(await cards.count(), 0);
    assert.equal(new URL(page.url()).search, '?q=HIR+Academic&type=Hackathon');
    const emptyResults = page.getByRole('region', { name: 'Kết quả tìm kiếm' });
    const clearFilters = emptyResults.getByRole('button', {
      name: 'Xoá lọc',
      exact: true,
    });
    await emptyResults.getByText('Có 1 kết quả nếu bỏ bộ lọc.').waitFor();
    await input.fill('zz-no-match');
    await emptyResults.getByText('Bỏ bộ lọc vẫn không có kết quả.').waitFor();
    await clearFilters.click();
    await page.waitForURL('**/?q=zz-no-match');
    assert.equal(await cards.count(), 0);
    await page.goBack();
    await page.waitForURL('**/?q=HIR+Academic&type=Hackathon');
    await emptyResults.getByText('Có 1 kết quả nếu bỏ bộ lọc.').waitFor();
    await input.fill('thiết kế');
    await emptyResults.getByText('Có 4 kết quả nếu bỏ bộ lọc.').waitFor();
    await input.fill('HIR Acad');
    await clearFilters.click();
    await page.locator('#comp-hir-writing-2026').waitFor();
    assert.equal(new URL(page.url()).search, '?q=HIR+Acad');

    await input.fill('');
    if (width < 1024) await button('Bộ lọc').click();
    assert(await checkbox('Hackathon').isEnabled());
    await page
      .getByRole('checkbox', { name: 'Học sinh THPT', exact: true })
      .check();
    if (width < 1024) await button('Đóng bộ lọc').click();
    await page.waitForURL('**/?openTo=High+School+Student');
    assert.equal(await input.inputValue(), '');
    assert.ok((await cards.count()) > 1);

    await input.fill('zzz-no-such-competition');
    await input.press('Enter');
    await button('Xem tất cả cuộc thi').click();
    await page.locator('#comp-ht-test-1').waitFor();
    if (width === 390 || width === 1216) {
      if (width < 1024) await button('Bộ lọc').click();
      await checkbox('Nghiên cứu').check();
      const single = page.url();
      await checkbox('Hackathon').check();
      if (width < 1024) await button('Đóng bộ lọc').click();
      const both = page.url();
      await input.press('Enter');
      await page.goBack();
      await page.waitForURL(single);
      assert.deepEqual(new URL(page.url()).searchParams.getAll('type'), [
        'Research / Paper',
      ]);
      await page.goForward();
      await page.waitForURL(both);
      await page.goto('/');
      await page.locator('#comp-ht-test-1').waitFor();
    }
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
    if (width === 320 || width === 1216) await checkDeadlines(page, 'vi');
    await page.goto('/');
    await menu();
    await button('Switch to English').click();
    await page
      .getByPlaceholder('Search by competition, topic or eligibility')
      .waitFor();
    if (width === 320 || width === 1216) await checkDeadlines(page, 'en');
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
