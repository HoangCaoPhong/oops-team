// Run via npm run test:ui. Isolated browser profiles, no remote assets or inference.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { server } from '../server/serve.mjs';

process.env.AI_PROVIDER = 'rules';
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const browser = await chromium.launch();
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });
const overview = '#overview-body[aria-busy="false"]';
const key = 'hustly-react-demo-v1';
let checks = 0;

async function check(page, label) {
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
    label + ' overflow',
  );
  if (!(await page.evaluate(() => !!globalThis.axe)))
    await page.addScriptTag({ path: axe });
  const violations = await page.evaluate(async () => {
    const runOnly = {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'],
    };
    return (
      await globalThis.axe.run(globalThis.document, { runOnly })
    ).violations.map((v) => [v.id, v.nodes[0].target]);
  });
  assert.deepEqual(violations, [], label + ' ' + JSON.stringify(violations));
  checks++;
}

async function search(page, mobile) {
  await page.goto('/');
  await page.locator('h1').waitFor();
  await check(page, 'home');
  const box = page.locator('input[name="q"]');
  await box.fill('khởi nghiệp');
  await box.press('Enter');
  await page.locator(overview).waitFor();
  assert.equal(await page.locator('[id^="comp-"]').count(), 4);
  await check(page, 'results');
  if (mobile) {
    await button(page, 'Bộ lọc').click();
    await check(page, 'filters');
  }
  await page
    .getByRole('checkbox', { name: 'Sau đại học', exact: true })
    .check();
  if (mobile) await button(page, 'Xem 1 kết quả').click();
  await page.locator(overview).waitFor();
  assert.equal(await page.locator('[id^="comp-"]').count(), 1);
  const mit = page.locator(overview);
  await mit.locator('a[href^="/c/mit-50k-vietnam?"]').waitFor();
  assert.match(await mit.innerText(), /Đã đóng đăng ký/);
  assert.match(await mit.innerText(), /Hạn đăng ký\s+22\/11\/2026/);
  const url = page.url();
  await page
    .locator(overview + ' ol a')
    .first()
    .click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForURL(url);
  assert.equal(page.url(), url);
  await page.reload();
  await page.locator('#comp-mit-50k-vietnam').waitFor();
  assert.equal(await page.locator('[id^="comp-"]').count(), 1);
  await page.goto('/c/hack-at-hustly');
  await check(page, 'competition');
}

async function profile(page) {
  await page.goto('/me?tab=contact');
  const visible = page.getByRole('checkbox', {
    name: /Cho nhà tuyển dụng xem/,
  });
  assert.equal(await visible.isChecked(), false);
  await button(page, 'Sửa hồ sơ').click();
  await check(page, 'editing');
  await page.getByLabel('Email', { exact: true }).fill('demo@example.org');
  await button(page, 'Lưu hồ sơ').click();
  for (const enabled of [true, false]) {
    await visible.setChecked(enabled);
    await link(page, 'Xem như nhà tuyển dụng').click();
    assert.equal(
      await page.locator('a[href^="mailto:"]').count(),
      Number(enabled),
    );
    assert.equal(await button(page, 'Sửa hồ sơ').count(), 0);
    await page.goBack();
  }
  await link(page, 'Bài đăng').click();
  const text = 'Bài đăng thử ' + 'x'.repeat(210);
  await page.locator('textarea').fill(text);
  await button(page, 'Đăng').click();
  const second = await page.context().newPage();
  await second.goto('/u/quang.dev');
  await button(second, 'Theo dõi').click();
  await second.close();
  await page.reload();
  await page.getByText(text, { exact: true }).waitFor();
  await check(page, 'profile');
  await link(page, 'Thành tích').click();
  await button(page, 'Thêm thành tích').click();
  await check(page, 'proof');
  await page
    .getByRole('combobox', { name: 'Cuộc thi trên Hustly' })
    .selectOption('acsl-2026-2027');
  await page.getByRole('combobox', { name: 'Kết quả' }).selectOption('Winner');
  await button(page, 'Lưu thành tích').click();
  await page.getByText('Chờ xác minh', { exact: true }).waitFor();
  assert.equal(await button(page, 'Duyệt thử').count(), 0);
  await page.locator('input[type=file]').setInputFiles({
    name: 'demo.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('sample-only'),
  });
  await button(page, 'Duyệt thử').click();
  await page.reload();
  await page.getByText('+100', { exact: true }).waitFor();
  await page.goto('/u/me?tab=achievements');
  assert.equal(await page.getByText(/demo\.pdf/).count(), 0);
  await page.getByText('+100', { exact: true }).waitFor();
  await check(page, 'public result');
}

async function connections(page) {
  await page.goto('/leaderboard/people');
  await check(page, 'leaderboard');
  await page.getByRole('searchbox').fill('pham minh quang');
  assert.equal(await page.locator('main ol li').count(), 1);
  await page.locator('main a[href="/u/quang.dev"]').click();
  await check(page, 'other profile');
  await button(page, 'Kết bạn').click();
  await page.goto('/your-activities');
  await page.getByText(/Team mình còn thiếu/).waitFor();
  await check(page, 'activities');
  await button(page, 'Huỷ lời mời').click();
  await button(page, 'Chấp nhận').click();
  await page.locator('main').getByRole('link', { name: 'Vũ Thanh An' }).click();
  await button(page, 'Bạn bè').waitFor();
}

async function ideas(page) {
  const query = 'Học sinh muốn làm điện mặt trời';
  const api = '**/api/ai-overview';
  await page.route(
    api,
    async (route) => {
      const input = route.request().postDataJSON();
      assert.equal(input.related, true);
      assert.ok(input.ids.includes('earth-prize-2027'));
      assert.ok(!input.ids.includes('mit-50k-vietnam'));
      await route.fulfill({
        json: {
          source: 'ai',
          provider: 'gemini',
          axis: 'topic',
          asOf: '2026-12-18',
          serverStartedAt: Date.parse('2026-12-18T09:00:00Z'),
          summary: 'Gợi ý thử nghiệm',
          tips: [],
          picks: [{ id: 'earth-prize-2027', reason: 'Năng lượng tái tạo' }],
        },
      });
    },
    { times: 1 },
  );
  await page.goto('/?q=' + encodeURIComponent(query));
  await page.locator(overview + ' a[href^="/c/earth-prize-2027?"]').waitFor();
  assert.equal(await page.locator('[id^="comp-"]').count(), 0);
  assert.doesNotMatch(
    await page.locator(overview).innerText(),
    /Gợi ý thử nghiệm/,
  );
  assert.match(await page.locator(overview).innerText(), /Năng lượng tái tạo/);
  await check(page, 'related suggestion');
  await page.locator(overview + ' a[href^="/c/earth-prize-2027?"]').click();
  const alumni = page
    .getByRole('dialog')
    .getByRole('link', { name: /Nguyễn Văn Đức/ });
  await alumni.click();
  await page.waitForURL('**/u/duc.green?tab=achievements');
  await page.goto('/?q=' + encodeURIComponent(query));
  await button(page, 'Khởi nghiệp').click();
  await page.locator(overview).waitFor();
  assert.equal(await page.locator('[id^="comp-"]').count(), 4);
  assert.equal(await page.getByText('Gợi ý thử nghiệm').count(), 0);
}

async function landscapeMenu(page) {
  const original = page.viewportSize();
  const menu = button(page, 'Menu');
  const nav = page.locator('#site-nav');
  for (const [width, height] of [
    [568, 320],
    [390, 320],
    [667, 375],
    [320, 240],
  ]) {
    await page.setViewportSize({ width, height });
    for (const lang of ['vi', 'en']) {
      await menu.press('Space');
      await nav.locator('a:focus').waitFor();
      // Measure before focusing a control can scroll it into view.
      const clipped = await nav.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        const bottom = Math.min(bounds.bottom, globalThis.innerHeight);
        return [...el.querySelectorAll('a, button')]
          .filter((item) => {
            const r = item.getBoundingClientRect();
            return !r.height || r.top < bounds.top || r.bottom > bottom;
          })
          .map((item) => item.textContent);
      });
      assert.deepEqual(
        clipped,
        [],
        'Clipped menu at ' + width + 'x' + height + ' (' + lang + ')',
      );
      const action =
        lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt';
      await button(page, action).press('Enter');
    }
  }
  await page.setViewportSize({ width: 320, height: 240 });
  await menu.press('Enter');
  await nav.locator('a:focus').waitFor();
  const count = await nav.locator('a, button').count();
  for (let i = 1; i < count; i++) await page.keyboard.press('Tab');
  const last = nav.locator('button:focus');
  const rect = await last.boundingBox();
  assert(
    rect && rect.y >= 64 && rect.y + rect.height <= 240,
    'Tab reveals language button',
  );
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert(await menu.evaluate((el) => el.matches(':focus')));
  await page.setViewportSize(original);
}

async function about(page) {
  await page.goto('/projects');
  const menu = button(page, 'Menu');
  const nav = page.locator('#site-nav');
  const mobile = await menu.isVisible();
  if (mobile) {
    await landscapeMenu(page);
    await menu.press('Enter');
    await nav.locator('a:focus').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    await menu.press('Enter');
  }
  await link(nav, 'Giới thiệu').press('Enter');
  await page.waitForURL('**/about');
  await page.locator('h1:focus').waitFor();
  if (mobile) assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  const team = page.getByRole('region', { name: 'Về chúng mình' });
  assert.equal(await team.getByRole('listitem').count(), 3);
  const project = page.getByRole('region', { name: 'Về dự án' });
  assert.equal(await project.getByRole('link').count(), 3);
  assert.match(await project.innerText(), /điểm O-Rank/);
  await check(page, 'about');
  await link(project, 'So sánh các mùa thi').click();
  await page.getByRole('button', { name: 'O-Rank', pressed: true }).waitFor();
  await link(page.locator('footer'), 'Giới thiệu').click();
  await page.waitForURL('**/about');
  await page.reload();
  if (mobile) await menu.click();
  await button(page, 'Switch to English').click();
  await page.getByRole('heading', { name: 'About Us' }).waitFor();
  await page.getByRole('heading', { name: 'About the Project' }).waitFor();
  assert.match(await page.locator('main').innerText(), /O-Rank points/);
  await check(page, 'about English');
  await link(page.locator('footer'), 'Study').click();
  await link(page, 'Explore courses').waitFor();
  if (mobile) await menu.press('Enter');
  assert.equal(await link(nav, 'Study').getAttribute('aria-current'), 'page');
  await link(nav, 'About').press('Enter');
  await page.locator('h1:focus').waitFor();
  assert.equal(new URL(page.url()).pathname, '/about');
  if (mobile) await menu.click();
  await button(page, 'Chuyển sang tiếng Việt').click();
}

async function contestRankNavigation(page) {
  const ranking = '/leaderboard/contests?by=o-rank&q=hustly';
  for (const [target, source] of [
    [page.locator('.orank-crest')],
    [page.locator('.cd-stats a[href$="#o-rank"]')],
    [page.locator('.cd-stats a').filter({ hasText: 'Chuyên gia' }), 'experts'],
    [
      page.locator('.cd-stats a').filter({ hasText: 'Người thi' }),
      'participants',
    ],
  ]) {
    await page.goto(ranking);
    const origin = page.url();
    await page.locator('a[href="/c/hack-at-hustly"]').click();
    const badge = page.locator('.orank-crest');
    await badge.waitFor();
    assert.match(await badge.innerText(), /91,25\/100/);
    await badge.getByText('Minh họa', { exact: true }).waitFor();
    assert.match(
      await page.locator('.cd-stats a[href$="#o-rank"]').innerText(),
      /91,25\/100/,
    );
    assert.match(await page.locator('#o-rank').innerText(), /91,25\/100/);
    const depth = await page.evaluate(() => globalThis.history.length);
    await target.press('Enter');
    const hash = source ? '#ratings' : '#o-rank';
    await page.waitForURL('**/c/hack-at-hustly' + hash);
    await page.locator(hash + ':focus').waitFor();
    if (source) {
      await page.waitForFunction(() => {
        const title = globalThis.document.querySelector('#ratings-title');
        const rect = title.getBoundingClientRect();
        return title.contains(
          globalThis.document.elementFromPoint(rect.x + 1, rect.y + 1),
        );
      });
      const focusedTab = (id) =>
        page.locator(
          `#ratings [role="tab"][aria-controls="reviews-${id}"][aria-selected="true"]:focus`,
        );
      await page.keyboard.press('Tab');
      assert.ok(
        await focusedTab(source).evaluate((tab) => {
          const rect = tab.getBoundingClientRect();
          return tab.contains(
            globalThis.document.elementFromPoint(
              rect.x + rect.width / 2,
              rect.y + rect.height / 2,
            ),
          );
        }),
        'Tab must land on the matching review source in the viewport',
      );
      await page.locator('#reviews-' + source).waitFor();
      await page.keyboard.press('Shift+ArrowRight');
      await focusedTab(source).waitFor();
      await page.keyboard.press('ArrowRight');
      await focusedTab(
        source === 'experts' ? 'participants' : 'experts',
      ).waitFor();
      await page.keyboard.press('ArrowLeft');
      await focusedTab(source).waitFor();
    }
    await page.keyboard.press('Escape');
    await page.waitForURL(origin);
    assert.equal(await page.getByRole('searchbox').inputValue(), 'hustly');
    assert.equal(await page.evaluate(() => globalThis.history.length), depth);
  }
  await page.goto('/?q=FactorZ');
  const results = page.url();
  await page.locator('#comp-factorz-tai-xinh-bo-mach').click();
  await page.locator('.orank-crest').click();
  await page.waitForURL('**/c/factorz-tai-xinh-bo-mach?q=FactorZ#o-rank');
  await page.reload();
  await button(page, 'Đóng').click();
  await page.waitForURL(results);
  console.log(
    'PASS O-Rank precision, demo label, both rating sources, Enter/Tab, arrows, Esc and search return',
    page.viewportSize().width,
  );
}

async function overviewStates(ctx) {
  const page = await ctx.newPage();
  const api = '**/api/ai-overview';
  const panel = page.locator(overview);
  const retry = button(page, 'Thử lại');
  const url = '/?q=Marketing';
  const ai = {
    source: 'ai',
    provider: 'gemini',
    axis: 'team',
    summary: 'UNTRUSTED',
    picks: [{ id: 'blue-ocean-2027', reason: 'UNTRUSTED' }],
  };
  await page.clock.install({ time: new Date('2026-12-18T09:00:00Z') });
  const once = (response) =>
    page.route(api, (route) => route.fulfill(response), { times: 1 });
  await once({ status: 429 });
  await page.goto(url);
  await panel.getByText(/Đã đạt giới hạn AI/).waitFor();
  assert.match(await panel.innerText(), /Tiếp thị.*học sinh THPT/);
  assert.equal(await retry.count(), 0);

  // Submit the actual Home form. A router PUSH is neither needed nor a retry.
  const input = page.locator('input[name="q"]');
  const historySize = () => page.evaluate(() => globalThis.history.length);
  const before = await historySize();
  await input.press('Enter');
  await page.clock.fastForward(61_000);
  await retry.waitFor();
  await once({ json: ai });
  await input.press('Enter');
  await page.getByText('Tổng quan AI', { exact: true }).waitFor();
  assert.equal(await historySize(), before);

  // An immediate retry may itself receive a delay. Reload starts a new panel.
  const replies = [
    { status: 503 },
    { status: 503, headers: { 'Retry-After': '180' } },
    { json: { source: 'mock', note: 'fallback', picks: [] } },
    { status: 503 },
    { json: ai },
  ];
  let posts = 0;
  const respond = (route) => route.fulfill(replies[posts++] ?? { status: 500 });
  await page.route(api, respond);
  await page.reload();
  await retry.waitFor();
  await input.press('Enter');
  await retry.waitFor({ state: 'hidden' });
  await panel.getByText('AI tạm thời không khả dụng.').waitFor();
  await page.clock.fastForward(60_000);
  await input.press('Enter');
  await page.clock.fastForward(121_000);
  await panel.getByText('Bạn có thể thử lại ngay.').waitFor();
  assert.equal(posts, 2);
  await input.press('Enter');
  await panel.getByText('AI tạm thời không khả dụng.').waitFor();
  assert.equal(posts, 3);
  await page.reload();
  await retry.waitFor();
  assert.equal(posts, 4);
  await retry.click();
  await page.getByText('Tổng quan AI', { exact: true }).waitFor();
  assert.equal(posts, 5);
  assert.equal(await historySize(), before);
  await page.unroute(api, respond);

  // The filter changes the URL but keeps the same IDs. Only submit may retry.
  const filtered = url + '&openTo=High+School+Student';
  let attempts = 0;
  const sameIds = (route) =>
    route.fulfill(++attempts === 1 ? { status: 503 } : { json: ai });
  await page.route(api, sameIds);
  await page.goto(filtered);
  await retry.waitFor();
  const depth = await historySize();
  await button(page, 'Bỏ lọc Học sinh THPT').click();
  await page.waitForURL('**' + url);
  await page.goBack();
  await page.waitForURL('**' + filtered);
  await page.goForward();
  await page.waitForURL('**' + url);
  await retry.waitFor();
  assert.equal(attempts, 1);
  await input.press('Enter');
  await page.getByText('Tổng quan AI', { exact: true }).waitFor();
  assert.equal(attempts, 2);
  assert.equal(await historySize(), depth + 1);
  await page.unroute(api, sameIds);

  // IME confirmation and ordinary repeating keys keep their native behavior.
  const allowed = await input.evaluate((el) =>
    [
      { key: 'ArrowLeft' },
      { key: 'Enter', isComposing: true },
      { key: 'Enter', keyCode: 229 },
    ].every((init) =>
      el.dispatchEvent(
        new globalThis.KeyboardEvent('keydown', {
          bubbles: true,
          cancelable: true,
          repeat: true,
          ...init,
        }),
      ),
    ),
  );
  assert.ok(allowed);

  // Holding Enter must not resubmit, even when a 503 makes retry available again.
  for (const slow of [false, true]) {
    const pending = Promise.withResolvers();
    let calls = 0;
    const unavailable = async (route) => {
      if (++calls === 2 && slow) await pending.promise;
      await route.fulfill({ status: 503 });
    };
    await page.route(api, unavailable);
    await page.goto(url + (slow ? '&page=999' : '&page=1.5'));
    await retry.waitFor();
    const size = await historySize();
    await input.focus();
    await input.evaluate((el) => {
      let count = 0;
      el.form.addEventListener('submit', () => {
        el.dataset.submits = String(++count);
      });
    });
    const response = page.waitForResponse(api);
    await page.keyboard.down('Enter');
    if (slow) {
      await retry.waitFor({ state: 'hidden' });
      for (let i = 0; i < 6; i++) await page.keyboard.down('Enter');
      pending.resolve();
    }
    await response;
    await retry.waitFor();
    for (let i = slow ? 6 : 0; i < 12; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    assert.equal(await input.getAttribute('data-submits'), '1');
    assert.equal(calls, 2);
    const next = page.waitForResponse(api);
    await input.press('Enter');
    await next;
    assert.equal(await input.getAttribute('data-submits'), '2');
    assert.equal(calls, 3);
    assert.equal(await historySize(), size);
    await page.unroute(api, unavailable);
  }

  // Keep the request pending beyond the browser's own timeout, then retry the same search.
  let release;
  const slow = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    api,
    async (route) => {
      await slow;
      await route.fulfill({ json: ai });
    },
    { times: 1 },
  );
  const started = page.waitForRequest(api);
  await page.goto(url);
  await started;
  await page.clock.fastForward(19000);
  await panel.getByText(/AI phản hồi quá hạn/).waitFor();
  release();
  await once({ json: ai });
  await retry.click();
  await page.getByText('Tổng quan AI', { exact: true }).waitFor();
  assert.doesNotMatch(await panel.innerText(), /UNTRUSTED/);
  assert.match(await panel.innerText(), /Blue Ocean/);
  assert.equal(
    await panel.locator('a[target="_blank"]').getAttribute('href'),
    'https://blueoceancompetition.org/submit/',
  );

  for (const picks of [[{ id: 'unknown' }], [ai.picks[0], ai.picks[0]]]) {
    await once({ json: { ...ai, picks } });
    await page.goto(url);
    await retry.waitFor();
    assert.doesNotMatch(await panel.innerText(), /UNTRUSTED/);
  }
  await page.goto('/?q=MIT');
  await panel.getByText(/mit50kvn.org.vn/).waitFor();
  assert.equal(
    await panel.locator('a[target="_blank"]').getAttribute('href'),
    'https://www.mit50kvn.org.vn/rules.php?lang=vi',
  );
  await page.goto('/?q=HT+Test+1');
  await page.locator('#comp-ht-test-1').waitFor();
  assert.equal(await page.locator('#overview-body').count(), 0);
  for (const [clientTime, serverTime, open] of [
    ['2027-01-15T04:59', '2027-01-15T05:01', false],
    ['2027-01-15T05:01', '2027-01-15T04:59', true],
  ]) {
    await page.clock.setSystemTime(new Date(clientTime + '+07:00'));
    const picks = [{ id: 'blue-ocean-2027' }];
    if (open) picks.push({ id: 'diamond-challenge-2026-2027' });
    await once({
      json: {
        source: 'mock',
        note: 'fallback',
        serverStartedAt: Date.parse(serverTime + '+07:00'),
        picks,
      },
    });
    await page.goto(url);
    await panel.getByText(/Bản tóm tắt này được tạo theo quy tắc/).waitFor();
    assert.equal(
      await panel.locator('a[href^="/c/diamond-challenge-2026-2027"]').count(),
      Number(open),
    );
    assert.doesNotMatch(
      await panel.innerText(),
      /không dùng AI|Không nhận đăng ký/,
    );
  }
  // Neither a Home remount nor a deadline-driven reordering can restart a
  // cooldown. Reload 30s into it and wait for an explicit retry at 180s.
  for (const status of [429, 503]) {
    const leaveHome = status === 429;
    const query = leaveHome ? 'Diamond' : 'Marketing';
    const start = leaveHome ? '2026-12-19T12:00:00' : '2027-01-15T04:59:45';
    await page.clock.setSystemTime(new Date(start + '+07:00'));
    const requests = [];
    const limited = (route) => {
      requests.push(route.request().postDataJSON().query);
      return route.fulfill({ status, headers: { 'Retry-After': '180' } });
    };
    await page.route(api, limited);
    await page.goto('/?q=' + query);
    await panel.waitFor();
    if (leaveHome) {
      await page.locator('footer a[href="/projects"]').click();
      await page.waitForURL('**/projects');
    } else {
      await input.fill('no-match-example-903');
      await input.press('Enter');
      await page.waitForURL('**/?q=no-match-example-903');
    }
    await page.clock.fastForward(30_000);
    await page.goBack();
    await panel.waitFor();
    assert.equal(await input.inputValue(), query);
    assert.equal(
      await panel.locator('a[href^="/c/diamond-"]').count(),
      Number(leaveHome),
    );
    assert.deepEqual(requests, [query]);
    await page.reload();
    await panel.waitFor();
    await page.clock.fastForward(145_000);
    assert.equal(await retry.count(), 0);
    await input.press('Enter');
    await page.clock.fastForward(6_000);
    await retry.waitFor();
    assert.deepEqual(requests, [query]);
    await retry.click();
    await retry.waitFor({ state: 'hidden' });
    await panel.waitFor();
    assert.deepEqual(requests, [query, query]);
    await page.unroute(api, limited);
  }
  await overviewHistory(page);
  await page.goto('/?q=qxzxzz');
  await page.getByText('Không có cuộc thi nào khớp.').waitFor();
  assert.equal(await page.locator('#overview-body').count(), 0);
  await page.close();
  console.log(
    'PASS',
    ctx.pages()[0].viewportSize().width,
    'summary 429/503, Back and reload cooldowns, slow timeout, retry, held Enter, forged text, invalid IDs, sources, empty',
  );
}

async function overviewHistory(page) {
  const panel = page.locator(overview);
  const retry = button(page, 'Thử lại');
  const input = page.locator('input[name="q"]');
  const api = '**/api/ai-overview';
  let posts, started, seconds;
  const respond = (route) => {
    posts++;
    return route.fulfill({
      headers: seconds ? { 'Retry-After': String(seconds) } : {},
      json: {
        source: 'mock',
        note: seconds ? 'rate-limited' : 'rules',
        picks: [],
        serverStartedAt: started,
      },
    });
  };
  await page.route(api, respond);
  async function open(q, time, wait, skew = 0) {
    started = Date.parse(time + '+07:00');
    posts = 0;
    seconds = wait;
    await page.clock.setSystemTime(new Date(started + skew));
    await page.goto('/?' + new URLSearchParams({ q }));
    await panel.waitFor();
    assert.equal(posts, 1);
  }

  // A clock rollback must not resurrect an expired hint on manual remount.
  for (const query of ['Diamond', 'Marketing']) {
    await open(query, '2026-12-19T12:00:00', 30);
    await page.clock.fastForward(5000);
    await page.clock.setSystemTime(new Date(started - 55000));
    await page.clock.fastForward(23000);
    assert.equal(await retry.count(), 0);
    await page.clock.fastForward(2000);
    await retry.waitFor();
    if (query === 'Diamond') await retry.click();
    else await input.press('Enter');
    await panel.waitFor();
    assert.equal(posts, 2);
  }

  // Animayo expires at 06:59 VN. The device is two minutes fast.
  await open('Animayo', '2027-01-01T06:58:00', 180, 120000);
  assert.match(await panel.innerText(), /giờ máy chủ.*giờ thiết bị/);
  await page.locator('footer a[href="/projects"]').click();
  await page.waitForURL('**/projects');
  await page.clock.fastForward(10000);
  await page.goBack();
  await panel.waitFor();
  assert.doesNotMatch(await panel.innerText(), /Đã đóng dự thi/);
  await page.reload();
  await panel.waitFor();
  assert.doesNotMatch(await panel.innerText(), /Đã đóng dự thi/);
  await page.clock.fastForward(50000);
  await panel
    .getByText(/Đã đóng dự thi/)
    .first()
    .waitFor();
  assert.equal(posts, 1);

  await open('cuộc thi', '2026-12-19T12:00:00', 180);
  await page.getByRole('link', { name: 'Trang sau' }).click();
  await page.waitForURL('**&page=2');
  const router = () =>
    page.evaluate(() => {
      const { idx, key, usr } = globalThis.history.state;
      return { idx, key, usr };
    });
  const entry = await router();
  await page.reload();
  await panel.waitFor();
  assert.deepEqual(await router(), entry);
  assert.equal(posts, 1);
  // An unchanged search should retry on page 2 with the same history entry.
  await page.clock.fastForward(180_000);
  await retry.waitFor();
  await input.press('Enter');
  await retry.waitFor({ state: 'hidden' });
  await panel.waitFor();
  assert.equal(posts, 2);
  assert.equal(new URL(page.url()).searchParams.get('page'), '2');
  assert.deepEqual(await router(), entry);

  // A network failure after a real cooldown cannot erase the server clock.
  await open('Animayo', '2027-01-01T06:58:00', 30, 120000);
  await page.clock.fastForward(30_000);
  await retry.waitFor();
  await page.route(api, (route) => route.abort('failed'), { times: 1 });
  await retry.click();
  await panel.getByText(/AI tạm thời không khả dụng/).waitFor();
  assert.match(await panel.innerText(), /giờ máy chủ.*giờ thiết bị/);
  assert.doesNotMatch(await panel.innerText(), /Đã đóng dự thi/);
  await page.clock.fastForward(30_000);
  await panel
    .getByText(/Đã đóng dự thi/)
    .first()
    .waitFor();
  assert.equal(await retry.count(), 0);
  assert.doesNotMatch(await panel.innerText(), /giờ máy chủ.*giờ thiết bị/);

  await open('đang mở', '2026-12-30T23:59:50', 0);
  assert.match(await panel.innerText(), /Trong 5 kết quả có nguồn, có 5/);
  await page.clock.fastForward(11000);
  await panel.getByText(/Trong 4 kết quả có nguồn, có 4/).waitFor();
  assert.equal(await page.locator('[id^="comp-"]').count(), 4);
  assert.equal(posts, 1);
  await page.unroute(api, respond);
}

async function recovery(page) {
  const api = '**/api/ai-overview';
  const answer = {
    source: 'ai',
    provider: 'gemini',
    axis: 'team',
    summary: 'WRONG',
    picks: [{ id: 'hack-at-hustly', reason: 'wrong' }],
    tips: [],
  };
  for (const json of [{}, answer]) {
    await page.route(api, (route) => route.fulfill({ json }), { times: 1 });
    await page.goto('/?q=Marketing');
    await button(page, 'Thử lại').waitFor();
    assert.doesNotMatch(await page.locator(overview).innerText(), /WRONG/);
    await button(page, 'Thử lại').click();
    await page.getByText('Bản tóm tắt này được tạo theo quy tắc.').waitFor();
  }
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    api,
    async (route) => {
      await pending;
      await route.fulfill({ json: answer });
    },
    { times: 1 },
  );
  const started = page.waitForRequest(api);
  await page.goto('/?q=Marketing');
  await started;
  const box = page.locator('input[name="q"]');
  await box.fill('MIT');
  await box.press('Enter');
  await page
    .locator(overview + ' a[href="/c/mit-50k-vietnam?q=MIT"]')
    .waitFor();
  release();
  await page.waitForLoadState('networkidle');
  assert.doesNotMatch(
    await page.locator(overview).innerText(),
    /WRONG|HACK@HUSTLY/,
  );
  await page.evaluate((k) => localStorage.setItem(k, '{broken'), key);
  await page.goto('/me');
  await page.getByRole('alert').waitFor();
  const menu = button(page, 'Menu');
  if (await menu.isVisible()) await menu.click();
  await button(page, 'Switch to English').click();
  assert.equal(
    await page.evaluate((k) => localStorage.getItem(k), key),
    '{broken',
  );
}

async function enterprise(page, mobile) {
  await page.goto('/projects');
  if (mobile) await button(page, 'Menu').press('Enter');
  await page.locator('#site-nav a[href="/b2b"]').press('Enter');
  await page.getByRole('link', { name: /Thử demo Enterprise/ }).press('Enter');
  await page.waitForURL('**/enterprise');
  const main = page.getByRole('main');
  const login = button(main, 'Đăng nhập demo');
  const contact = main.getByRole('button', { name: /^Liên hệ/ });
  const badge = main.getByText('Đã xác minh demo');
  const annual = /4\.990\.000đ\/năm/;
  await main.getByRole('radio', { name: annual }).press('Space');
  assert.match(await main.innerText(), /499\.000đ\/tháng/);
  assert.equal(await contact.count(), 0);
  await check(page, 'enterprise plans');

  await login.press('Enter');
  const code = main.getByRole('textbox', { name: 'Mã xác minh demo' });
  await code.fill('000000');
  await code.press('Enter');
  await main.getByRole('alert').waitFor();
  assert.equal(await badge.count(), 0);
  assert.equal(await contact.count(), 0);
  await code.fill('482610');
  await code.press('Enter');
  await badge.waitFor();
  assert.match(await main.innerText(), annual);
  assert.doesNotMatch(await main.innerText(), /Nguyễn Văn Đức|Vũ Thanh An/);
  await check(page, 'enterprise candidates');

  const role = main.getByRole('combobox', { name: 'Vị trí tuyển dụng' });
  const city = main.getByRole('combobox', { name: 'Khu vực' });
  const query = main.getByRole('searchbox', { name: 'Kỹ năng hoặc từ khóa' });
  const clear = button(main, 'Xóa bộ lọc');
  const logout = button(main, 'Đăng xuất demo');
  const summaries = main.locator('summary');
  // Check actual accessible names rather than just the visually hidden text.
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  await session.detach();
  const names = nodes
    .filter((n) => n.role?.value === 'DisclosureTriangle')
    .map((n) => n.name.value);
  for (const name of await main.locator('li h2').allTextContents()) {
    assert.ok(
      names.some(
        (label) =>
          label.includes('thành tích đã duyệt') && label.includes(name),
      ),
      'achievement disclosure for ' + name,
    );
  }
  if (mobile) {
    const original = page.viewportSize();
    for (const [width, height] of [
      [390, 844],
      [640, 480],
      [1023, 600],
    ]) {
      await page.setViewportSize({ width, height });
      for (const [from, target] of [
        [summaries.first(), clear],
        [role, logout],
      ]) {
        await from.focus();
        // A control behind the sticky header is still inside the viewport.
        await target.evaluate((el) =>
          globalThis.scrollBy(0, el.getBoundingClientRect().top - 4),
        );
        await page.keyboard.press('Shift+Tab');
        const visible = await target.evaluate(async (el) => {
          await new Promise((resolve) =>
            globalThis.requestAnimationFrame(resolve),
          );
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
        assert.ok(
          visible,
          'Shift+Tab obscured ' + (await target.innerText()) + ' at ' + width,
        );
      }
    }
    console.log('PASS Enterprise reverse focus at 390×844, 640×480, 1023×600');
    for (const width of [640, 768, 1023]) {
      await page.setViewportSize({ width, height: 900 });
      const [a, b, c] = await Promise.all(
        [role, city, query].map((el) => el.boundingBox()),
      );
      assert.ok(
        a.x < b.x && a.y === b.y && c.y >= b.y + b.height,
        'filter layout at ' + width,
      );
      await role.focus();
      for (const target of [city, query, clear]) {
        await page.keyboard.press('Tab');
        assert.ok(
          await target.evaluate((el) => el.matches(':focus-visible')),
          'filter Tab at ' + width,
        );
      }
    }
    await page.setViewportSize(original);
    console.log('PASS Enterprise filter geometry and Tab at 640, 768, 1023');
  }
  const quang = main.locator('li').filter({ hasText: 'Phạm Minh Quang' });
  await role.selectOption('developer');
  await quang.waitFor();
  assert.equal(await contact.count(), 1);
  for (const term of ['C++', 'C#', 'Figma']) {
    await query.fill(term);
    await quang.waitFor({ state: 'hidden' });
    assert.equal(await contact.count(), 0);
  }
  await clear.press('Enter');
  await role.selectOption('backend');
  await quang.getByText(/Lập trình backend/).waitFor();
  const invite = quang.getByRole('button', { name: /^Liên hệ/ });
  await invite.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await check(page, 'enterprise invitation');
  // Reopening before the old dialog's queued close event must keep the new draft open.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await invite.evaluate((el) => el.matches(':focus')));

  const message = 'Bạn có muốn trao đổi về dự án Node.js không?';
  await invite.press('Enter');
  await dialog.getByRole('textbox', { name: 'Lời mời' }).fill(message);
  await button(dialog, 'Mô phỏng gửi').press('Enter');
  await dialog.waitFor({ state: 'hidden' });
  const quangReview = quang.getByRole('button', { name: /^Xem lời mời/ });
  assert.ok(
    await quangReview.evaluate((el) => el.matches(':focus-visible')),
    'focus after sending',
  );
  await clear.press('Enter');
  await role.selectOption('developer');
  await quang.getByText(/Lập trình web/).waitFor();
  await city.selectOption('Hồ Chí Minh');
  await quang.waitFor({ state: 'hidden' });
  await city.selectOption('Hà Nội');
  const review = main.getByRole('button', { name: /^Xem lời mời/ });
  await quangReview.press('Enter');
  const saved = dialog.getByRole('textbox', { name: 'Lời mời' });
  assert.equal(await saved.inputValue(), message);
  assert.match(await dialog.innerText(), /Lập trình backend/);
  assert.doesNotMatch(await dialog.innerText(), /Lập trình web/);
  console.log(
    'PASS Enterprise C++/C# and saved backend invitation after role change',
  );
  assert.equal(await button(dialog, 'Mô phỏng gửi').count(), 0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await review.count(), 1);
  assert.ok(
    await quangReview.evaluate((el) => el.matches(':focus-visible')),
    'focus after review',
  );
  await logout.press('Enter');
  await login.waitFor();
  assert.equal(await review.count(), 0);
  assert.equal(await contact.count(), 0);
  assert.equal(await badge.count(), 0);
  await login.press('Enter');
  await code.fill('482610');
  await code.press('Enter');
  await badge.waitFor();
  assert.match(await main.innerText(), /499\.000đ\/tháng/);
  assert.equal(await review.count(), 0);
  assert.equal(await contact.count(), 5);

  const choice = quang.getByRole('combobox', {
    name: /Vị trí mời Phạm Minh Quang/,
  });
  const cardRole = quang.locator('h2 + p');
  for (const term of ['developer', 'Node.js', 'web backend', 'web + backend']) {
    await query.fill(term);
    assert.equal(await choice.count(), 1);
    assert.equal(await choice.inputValue(), '');
    assert.ok(await invite.isDisabled());
  }
  await choice.selectOption('developer');
  assert.match(await cardRole.innerText(), /Lập trình web/);
  await invite.press('Enter');
  assert.match(await saved.inputValue(), /Lập trình web/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await query.fill('Quang');
  assert.ok(
    await invite.isDisabled(),
    'old choice must not leak across filters',
  );

  await query.fill('backend nodejs Figma');
  assert.equal(await main.locator('li').count(), 0);
  for (const term of [
    'backend',
    'backend node js',
    'Lập trình back-end + NodeJS',
  ]) {
    await query.fill(term);
    assert.equal(await role.inputValue(), '');
    assert.equal(await choice.count(), 0);
    assert.match(await cardRole.innerText(), /Lập trình backend/);
    assert.doesNotMatch(await cardRole.innerText(), /Lập trình web/);
  }
  await invite.press('Enter');
  const draft = await saved.inputValue();
  assert.match(draft, /Lập trình backend/);
  await button(dialog, 'Mô phỏng gửi').press('Enter');
  await dialog.waitFor({ state: 'hidden' });
  await query.fill('web');
  await quangReview.press('Enter');
  assert.equal(await saved.inputValue(), draft);
  assert.match(await dialog.innerText(), /Lập trình backend/);
  await button(dialog, 'Đóng').press('Enter');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await quangReview.evaluate((el) => el.matches(':focus-visible')));
  console.log(
    'PASS Enterprise keyword, ambiguous roles, accessible names and restored focus',
  );

  if (mobile) {
    const original = page.viewportSize();
    await clear.press('Enter');
    const trigger = main.locator('li').first().getByRole('button');
    await page.setViewportSize({ width: 320, height: 568 });
    await trigger.press('Enter');
    await dialog.waitFor();
    await page.setViewportSize({ width: 320, height: 250 });
    await page.waitForFunction(() => {
      const field = globalThis.document.querySelector('dialog[open] textarea');
      if (!field || !field.matches(':focus')) return false;
      const box = field.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= globalThis.innerHeight + 1;
    });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    await page.setViewportSize({ width: 360, height: 600 });
    const visibleFocus = () =>
      trigger.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const bar = el.ownerDocument.querySelector('header.sticky');
        return (
          el.matches(':focus-visible') &&
          box.top >= bar.getBoundingClientRect().bottom &&
          box.bottom <= globalThis.innerHeight + 1
        );
      });
    // Saving inserts the status above a trigger at the bottom of the viewport.
    await summaries.first().focus();
    await page.keyboard.press('Tab');
    await trigger.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    assert.ok(await visibleFocus(), 'contact starts in view');
    await page.keyboard.press('Enter');
    await button(dialog, 'Mô phỏng gửi').press('Enter');
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(
      await visibleFocus(),
      'review button visible after status appears',
    );

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => globalThis.scrollTo(0, 0));
    await trigger.press('Enter');
    await dialog.waitFor();
    await page.setViewportSize({ width: 1280, height: 360 });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(await visibleFocus(), 'review button visible after resize');
    await page.setViewportSize(original);
    console.log(
      'PASS Enterprise visible focus in resized dialog, after send and resized review',
    );
  }
}

async function contestReviews(page) {
  await page.goto('/c/hack-at-hustly');
  const dialog = page.getByRole('dialog', { name: 'HACK@HUSTLY' });
  const reviews = dialog.getByRole('list', { name: 'Nhận xét người thi' });
  await reviews.waitFor();
  const [content, viewport] = await dialog.evaluate((el) => [
    el.scrollWidth,
    el.clientWidth,
  ]);
  assert.equal(content, viewport, 'reviews must not widen the contest dialog');
  assert.ok(
    await reviews.evaluate((el) => {
      el.scrollTo({ left: el.scrollWidth, behavior: 'instant' });
      const { overflowX } = globalThis.getComputedStyle(el);
      return ['auto', 'scroll'].includes(overflowX) && el.scrollLeft > 0;
    }),
    'the review list must still scroll horizontally',
  );
  assert.equal(await dialog.evaluate((el) => el.scrollLeft), 0);
}

async function contestRanking(page, mobile) {
  await page.goto('/');
  assert.equal(
    await link(page.locator('header'), 'Đăng nhập').getAttribute('href'),
    'https://hustlyspace.com/auth/login',
  );

  if (mobile) await button(page, 'Menu').click();
  await link(page.locator('#site-nav'), 'Bảng xếp hạng').click();
  await page.waitForURL('**/leaderboard');
  const tabs = page.getByRole('navigation', { name: 'Loại bảng xếp hạng' });
  const contestsTab = link(tabs, 'Cuộc thi');
  const peopleTab = link(tabs, 'Người thi');
  assert.equal(await contestsTab.getAttribute('aria-current'), 'page');
  await page.getByRole('heading', { name: 'Bảng xếp hạng cuộc thi' }).waitFor();
  await peopleTab.click();
  await page.waitForURL('**/leaderboard/people');
  await page
    .getByRole('heading', { name: 'Bảng xếp hạng người thi' })
    .waitFor();
  assert.equal(await peopleTab.getAttribute('aria-current'), 'page');
  await contestsTab.click();
  const rankings = page.getByRole('list', { name: 'Xếp hạng theo mùa' });
  const first = rankings.getByRole('listitem').first();
  await first.getByText('Circuit Build Challenge').waitFor();
  assert.match(await first.innerText(), /3 đã xác minh/);
  await check(page, 'contest ranking');
  await button(page, 'Người tham gia').click();
  await first.getByText('Open Design Sprint').waitFor();
  await page.getByRole('searchbox').fill('circuit');
  assert.equal(await rankings.getByRole('listitem').count(), 1);
  await page.getByText('Đánh giá sau khi tham gia', { exact: true }).click();
  await page.locator('input[name="evidence"]').setInputFiles({
    name: 'certificate.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('Demo evidence'),
  });
  await button(page, 'Lưu đánh giá chờ xác minh').click();
  await page.getByText(/Chờ xác minh · 5\/5 · certificate.pdf/).waitFor();
  assert.match(await first.innerText(), /3 đã xác minh/);
  await page.reload();
  await page.getByText('Đánh giá sau khi tham gia', { exact: true }).click();
  await page.getByText(/Chờ xác minh · 5\/5 · certificate.pdf/).waitFor();
  assert.equal(await page.getByRole('searchbox').inputValue(), 'circuit');
}

async function study(page, mobile) {
  await page.goto('/study?topic=build');
  if (mobile) await button(page, 'Menu').click();
  const studyTab = page
    .locator('#site-nav')
    .getByRole('link', { name: 'Học tập', exact: true });
  assert.equal(await studyTab.getAttribute('aria-current'), 'page');
  await button(page, 'Switch to English').click();
  await page.getByText('Paid courses', { exact: true }).waitFor();
  await page.getByText('Provider · CodeLearn').first().waitFor();
  if (mobile) await button(page, 'Menu').click();
  await link(page.locator('#site-nav'), 'Study').waitFor();
  await button(page, 'Chuyển sang tiếng Việt').click();

  await link(page, 'Khám phá khóa học').click();
  await page.waitForURL('**/study?topic=build#study-catalog');
  const catalog = page.locator('#study-catalog');
  await button(catalog, 'Trả phí').click();
  await page.waitForURL('**/study?topic=paid#study-catalog');
  const paid = catalog.getByRole('region', {
    name: 'Khóa học trả phí',
    exact: true,
  });
  await paid.getByText(/Giá tham khảo.*Xem giá hiện tại/).waitFor();
  assert.match(await paid.locator('time').innerText(), /17:55.*19\/12\/2026/);
  assert.equal(
    await paid.locator('time').getAttribute('datetime'),
    '2026-12-19T17:55:00+07:00',
  );
  assert.equal(await catalog.getByRole('article').count(), 3);
  assert.equal(await paid.locator('button, form, input').count(), 0);
  for (const [title, slug, price] of [
    [
      'Scratch cho học sinh mới bắt đầu',
      'scratch-cho-nguoi-moi-bat-dau',
      '249.000 ₫',
    ],
    ['Scratch Nâng Cao', 'scratch-nang-cao', '399.000 ₫'],
    [
      'JavaScript cho người mới bắt đầu',
      'javascript-cho-nguoi-moi-bat-dau',
      '499.000 ₫',
    ],
  ]) {
    const card = paid.getByRole('article').filter({ hasText: title });
    await card.getByText('Nhà cung cấp · CodeLearn').waitFor();
    const external = card.getByRole('link');
    assert.equal(
      await external.getAttribute('href'),
      'https://codelearn.io/learning/' + slug,
    );
    assert.equal(await external.getAttribute('target'), '_blank');
    assert.match(await external.getAttribute('rel'), /\bnoreferrer\b/);
    assert.equal(await card.locator('strong').innerText(), price);
  }
  await check(page, 'CodeLearn links');
  const query = page.getByRole('searchbox', { name: 'Tìm khóa học' });
  await query.fill('scratch nang cao');
  await paid.getByRole('link', { name: /Scratch Nâng Cao/ }).waitFor();
  assert.equal(await catalog.getByRole('article').count(), 1);
  await button(catalog, 'Tiến độ của tôi').click();
  await catalog.locator('.study-empty').waitFor();
  assert.equal(await paid.count(), 0);
  await query.fill('');
  await button(page, 'Pitching & trình bày').click();
  await page.waitForURL('**/study?topic=pitch#study-catalog');
  assert.ok((await catalog.boundingBox()).y < 180);
  await query.fill('3');
  await page.waitForURL('**/study?topic=pitch&q=3#study-catalog');
  assert.equal(await catalog.getByRole('article').count(), 1);
  await check(page, 'study catalog');

  await link(page, 'Pitching trong 3 phút').click();
  await link(page, 'Bắt đầu học').click();
  await button(page, 'Đánh dấu hoàn thành').click();
  await link(page, 'Bài tiếp theo').click();
  await button(page, 'Đánh dấu hoàn thành').click();
  const reading = page.locator('.study-reading');
  await reading.getByRole('link', { name: 'Bài test cuối khóa' }).click();
  await page.waitForURL('**/study/pitching/quiz');
  await page
    .getByRole('heading', { name: 'Bài test cuối khóa', exact: true })
    .waitFor();
  const questions = reading.locator('fieldset');
  assert.equal(await questions.count(), 3);
  await check(page, 'study quiz');
  for (const [index, choice] of [0, 0, 2].entries())
    await questions.nth(index).getByRole('radio').nth(choice).check();
  await button(page, 'Nộp bài test').click();
  const score = page.getByText('Kết quả: 2/3 câu đúng', { exact: true });
  await score.waitFor();
  assert.equal(await page.getByRole('progressbar').getAttribute('value'), '3');
  assert.equal(await reading.getByText(/Đáp án đúng:/).count(), 1);
  await page.reload();
  await score.waitFor();
  await check(page, 'study quiz result');

  await button(page, 'Làm lại bài test').click();
  assert.equal(await reading.locator('input:checked').count(), 0);
  for (const [index, choice] of [1, 0, 2].entries())
    await questions.nth(index).getByRole('radio').nth(choice).check();
  await button(page, 'Nộp bài test').click();
  await page.getByText('Kết quả: 3/3 câu đúng', { exact: true }).waitFor();
}

async function roadmapNavigation(page) {
  const sourceRequests = [];
  await page.route('**/api/personal-roadmap', (route) => {
    sourceRequests.push(route.request().postDataJSON().phase);
    return route.fulfill({ json: { source: 'rules' } });
  });
  await page.goto('/roadmap');
  const name = page.getByRole('textbox', { name: 'Tên', exact: true });
  const age = page.getByRole('spinbutton', { name: 'Tuổi', exact: true });
  const occupation = page.getByRole('textbox', {
    name: 'Nghề nghiệp hiện tại',
  });
  await name.fill('Ứng viên demo');
  await age.fill('21');
  await occupation.fill('Sinh viên');
  await page
    .getByRole('textbox', { name: 'Hoặc dán nội dung CV' })
    .fill('Python, SQL');
  for (const group of await page.locator('.roadmap-question').all())
    await group.getByRole('radio').first().check();
  await button(page, 'Bắt đầu bài test').click();

  const assessment = page.getByRole('heading', {
    name: 'Bài test chuyên ngành',
    exact: true,
  });
  await assessment.waitFor();
  const questions = page.locator('.roadmap-question');
  const prompts = await questions.locator('legend').allTextContents();
  assert.equal(prompts.length, 8);
  for (const group of await questions.all())
    await group.getByRole('radio').first().check();
  const reflection = page.locator('textarea');
  await reflection.fill('Kiểm tra dữ liệu thiếu rồi xây baseline.');
  await button(page, 'Xem lộ trình').click();

  const results = page.getByRole('heading', {
    name: 'Kết quả và lộ trình',
    exact: true,
  });
  await results.waitFor();
  await button(page, 'Về bài test').click();
  await assessment.waitFor();
  assert.equal(await questions.locator('input:checked').count(), 8);
  assert.equal(
    await reflection.inputValue(),
    'Kiểm tra dữ liệu thiếu rồi xây baseline.',
  );
  assert.ok(
    await assessment.evaluate(
      (heading) => heading === globalThis.document.activeElement,
    ),
  );

  await button(page, 'Về hồ sơ').click();
  assert.equal(await name.inputValue(), 'Ứng viên demo');
  assert.equal(await age.inputValue(), '21');
  assert.equal(await occupation.inputValue(), 'Sinh viên');
  assert.equal(
    await page
      .getByRole('textbox', { name: 'Hoặc dán nội dung CV' })
      .inputValue(),
    'Python, SQL',
  );
  assert.equal(
    await page.locator('.roadmap-question input:checked').count(),
    3,
  );
  await name.fill('Ứng viên đã sửa tên');
  await button(page, 'Tiếp tục bài test').click();
  await assessment.waitFor();
  assert.deepEqual(
    await questions.locator('legend').allTextContents(),
    prompts,
  );
  assert.equal(await questions.locator('input:checked').count(), 8);
  assert.equal(
    sourceRequests.filter((phase) => phase === 'assessment').length,
    1,
  );
  await questions.first().getByRole('radio').nth(1).check();
  await button(page, 'Xem lộ trình').click();
  await results.waitFor();
  const progress = page.getByRole('list', { name: 'Tiến trình' });
  assert.equal(
    await progress.locator('[aria-current=step]').innerText(),
    'Lộ trình',
  );
  await progress.getByRole('button', { name: 'Bài test', exact: true }).click();
  await assessment.waitFor();
  assert.equal(
    await questions.first().getByRole('radio').nth(1).isChecked(),
    true,
  );
  await progress.getByRole('button', { name: 'Hồ sơ', exact: true }).click();
  assert.equal(await name.inputValue(), 'Ứng viên đã sửa tên');
  await page.unroute('**/api/personal-roadmap');
}

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  for (const width of [390, 1366]) {
    const ctx = await browser.newContext({
      baseURL,
      timezoneId: 'Asia/Ho_Chi_Minh',
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
    });
    ctx.setDefaultTimeout(8000);
    ctx.on('weberror', (e) => errors.push(e.error().message));
    await ctx.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(baseURL + '/')
        ? route.continue()
        : route.abort(),
    );
    const page = await ctx.newPage();
    // Run the original axe checks in Dark at a stable point in the demo data.
    await page.clock.setFixedTime(new Date('2026-12-18T13:00:00Z'));
    await enterprise(page, width < 1024);
    await contestReviews(page);
    await search(page, width < 1024);
    await profile(page);
    await connections(page);
    await ideas(page);
    await contestRanking(page, width < 1024);
    await about(page);
    await contestRankNavigation(page);
    await study(page, width < 1024);
    await roadmapNavigation(page);
    await overviewStates(ctx);
    await recovery(page);
    await ctx.close();
    console.log(
      'PASS',
      width,
      'enterprise, contest reviews, search, profile, social, contest ranking, about, response ordering, retry, storage recovery and Study',
    );
  }
  assert.deepEqual(errors, []);
  console.log('PASS', checks, 'axe and horizontal overflow checks');
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
}
