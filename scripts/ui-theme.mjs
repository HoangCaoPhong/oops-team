// Run after npm run build. Only the local app is allowed to load.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { server } from '../server/serve.mjs';

process.env.AI_PROVIDER = 'rules';
// The headless shell has no usable sandbox on GitHub's Ubuntu runner.
const hostedLinux =
  process.platform === 'linux' &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted';
const browser = await chromium.launch({ chromiumSandbox: !hostedLinux });
const errors = [];
const picker = (page) => page.getByRole('combobox', { name: 'Giao diện' });
async function checkTheme(page, theme) {
  const state = await page.locator('html').evaluate((root) => {
    const style = globalThis.getComputedStyle(root);
    return [root.dataset.theme, style.colorScheme, style.backgroundColor];
  });
  assert.deepEqual(state, [
    theme,
    theme,
    theme === 'light' ? 'rgb(245, 247, 252)' : 'rgb(10, 11, 13)',
  ]);
}

// Let React commit queued event updates before checking for stale state.
const afterPaint = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        globalThis.requestAnimationFrame(() =>
          globalThis.requestAnimationFrame(resolve),
        ),
      ),
  );

// Delay a real storage event until after a newer selection in the receiving tab.
async function checkTabs(page) {
  const peer = await page.context().newPage();
  await peer.goto('/your-activities');
  await picker(peer).waitFor();
  await peer.evaluate(() => {
    globalThis.addEventListener(
      'storage',
      (event) => {
        event.stopImmediatePropagation();
        globalThis.deliver = () =>
          globalThis.dispatchEvent(
            new globalThis.StorageEvent('storage', event),
          );
      },
      { capture: true, once: true },
    );
  });
  await picker(page).selectOption('dark');
  await peer.waitForFunction(() => !!globalThis.deliver);
  await picker(peer).selectOption('light');
  await peer.evaluate(() => globalThis.deliver());
  await afterPaint(peer);
  await page.locator('html[data-theme=light]').waitFor({ state: 'attached' });
  for (const tab of [page, peer]) {
    assert.equal(
      await picker(tab).inputValue(),
      'light',
      'delayed event must not win',
    );
    await checkTheme(tab, 'light');
  }
  await peer.close();

  // Two updates can arrive before React renders the first of them.
  await page.evaluate(() => {
    for (const mode of ['dark', 'light']) {
      localStorage.setItem('hustly-theme', mode);
      globalThis.dispatchEvent(
        new globalThis.StorageEvent('storage', {
          key: 'hustly-theme',
          newValue: mode,
          storageArea: localStorage,
        }),
      );
    }
  });
  await afterPaint(page);
  assert.equal(
    await picker(page).inputValue(),
    'light',
    'latest queued choice',
  );

  // A write in this document sends no storage event, like a missed notification.
  for (const [signal, value] of [
    ['focus', 'dark'],
    ['pageshow', 'light'],
    ['visibilitychange', 'dark'],
  ]) {
    await page.evaluate(
      ([type, mode]) => {
        localStorage.setItem('hustly-theme', mode);
        const target =
          type === 'visibilitychange' ? globalThis.document : globalThis;
        target.dispatchEvent(new Event(type));
      },
      [signal, value],
    );
    await page
      .locator('html[data-theme=' + value + ']')
      .waitFor({ state: 'attached' });
    assert.equal(await picker(page).inputValue(), value, signal);
  }
  console.log(
    'PASS delayed and batched events, focus, pageshow and visibility recovery',
  );
}

async function checkWriteFailure(page) {
  await picker(page).selectOption('dark');
  await page.evaluate(() => {
    for (const method of ['setItem', 'removeItem']) {
      const proto = globalThis.Storage.prototype;
      const original = proto[method];
      proto[method] = function (...args) {
        if (args[0] === 'hustly-theme') {
          proto[method] = original;
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return original.apply(this, args);
      };
    }
  });
  const warning = page.getByRole('alert').filter({ hasText: /giao diện/i });
  for (const mode of ['light', 'auto']) {
    await picker(page).selectOption(mode);
    assert.ok(await warning.isVisible(), mode + ' must report storage failure');
    assert.match(await warning.innerText(), /tải lại/);
    await page.evaluate(() => globalThis.dispatchEvent(new Event('focus')));
    assert.equal(await picker(page).inputValue(), mode, 'keep unsaved choice');
    await checkTheme(page, 'light');
    assert.equal(
      await page.evaluate(() => localStorage.getItem('hustly-theme')),
      'dark',
    );
  }
  await picker(page).selectOption('light');
  assert.ok(await warning.isHidden());
  await page.reload();
  assert.equal(await picker(page).inputValue(), 'light');
  await picker(page).selectOption('auto');
  console.log(
    'PASS failed write and removal, tab fallback, persistence recovery',
  );
}

function contrast(foreground, background) {
  function luminance(rgb) {
    const [r, g, b] = rgb.map((byte) => {
      const c = byte / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const text = luminance(foreground);
  const bg = luminance(background);
  return (Math.max(bg, text) + 0.05) / (Math.min(bg, text) + 0.05);
}

async function checkCounts(page) {
  for (const theme of ['light', 'dark']) {
    await picker(page).selectOption(theme);
    await page.goto('/c/hack-at-hustly');
    await page.getByRole('tab', { selected: false }).waitFor();
    const colors = await page
      .getByRole('tab')
      .locator('span')
      .evaluateAll((counts) =>
        counts.map((count) => {
          // Composite Tailwind's translucent colors and the count's own opacity.
          const ctx = count.ownerDocument
            .createElement('canvas')
            .getContext('2d');
          const pixel = () => Array.from(ctx.getImageData(0, 0, 1, 1).data);
          const layers = [];
          for (let el = count; el; el = el.parentElement)
            layers.unshift(globalThis.getComputedStyle(el).backgroundColor);
          for (const bg of layers) {
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, 1, 1);
          }
          const background = pixel();
          const text = globalThis.getComputedStyle(count);
          ctx.fillStyle = text.color;
          ctx.globalAlpha = Number(text.opacity);
          ctx.fillRect(0, 0, 1, 1);
          return [pixel(), background];
        }),
      );
    const ratios = colors.map(([ink, bg]) => contrast(ink, bg));
    assert.equal(ratios.length, 2);
    assert.ok(
      ratios.every((r) => r >= 4.5),
      theme + ' tab count contrast ' + ratios,
    );
    console.log(
      'PASS',
      theme,
      'tab count contrast',
      ratios.map((r) => r.toFixed(2)),
    );
    await page.goto('/your-activities');
  }
}

// Study sits directly on a gradient. Sample the rendered background behind
// the text and compare it with the opaque foreground, without anti-aliasing.
async function checkLightContrast(page) {
  await picker(page).selectOption('light');
  for (const [path, selectors] of [
    ['/', ['[id^="comp-"] span[title^="O-Rank "]']],
    [
      '/study',
      ['.study-catalog-heading h2', '.study-catalog-heading p', '.study-count'],
    ],
    ['/study/pitching', ['.study-course > .study-text-link']],
  ]) {
    await page.goto(path);
    for (const selector of selectors) {
      const item = page.locator(selector).first();
      await item.waitFor();
      await page.evaluate(() => globalThis.document.fonts.ready);
      await checkTheme(page, 'light');
      const ink = await item.evaluate(
        (el) => globalThis.getComputedStyle(el).color,
      );
      const png = await item.screenshot({
        animations: 'disabled',
        style: selector + ' { color: transparent !important; }',
      });
      const [text, backgrounds] = await page.evaluate(
        async ([src, color]) => {
          const image = new globalThis.Image();
          image.src = 'data:image/png;base64,' + src;
          await image.decode();
          const ctx = globalThis.document
            .createElement('canvas')
            .getContext('2d');
          const pixel = () => Array.from(ctx.getImageData(0, 0, 1, 1).data);
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const ink = pixel();
          const samples = [0.25, 0.5, 0.75].map((fraction) => {
            ctx.drawImage(
              image,
              -Math.floor(image.width * fraction),
              -Math.floor(image.height / 2),
            );
            return pixel();
          });
          return [ink, samples];
        },
        [png.toString('base64'), ink],
      );
      const ratio = Math.min(...backgrounds.map((bg) => contrast(text, bg)));
      assert.ok(ratio >= 4.5, selector + ' light contrast ' + ratio);
      console.log('PASS', selector, 'light contrast', ratio.toFixed(2));
    }
  }
}

async function checkRoadmapCard(page) {
  const palette = (locator) =>
    locator.evaluate((element) => {
      const { backgroundColor, borderTopColor, boxShadow } =
        globalThis.getComputedStyle(element);
      return [backgroundColor, borderTopColor, boxShadow];
    });
  for (const theme of ['light', 'dark']) {
    await picker(page).selectOption(theme);
    await page.goto('/');
    await checkTheme(page, theme);
    const roadmap = page.getByRole('link', {
      name: /Bài test lộ trình cá nhân/,
    });
    const sidebar = page
      .getByRole('complementary', { name: 'Khám phá cuộc thi' })
      .locator('.card')
      .first();
    await page.mouse.move(0, 0);
    assert.deepEqual(await palette(roadmap), await palette(sidebar), theme);
    await roadmap.click();
    const hero = page.locator('.roadmap-hero');
    await hero.getByRole('heading', { level: 1 }).waitFor();
    assert.doesNotMatch(await hero.innerText(), /Chuẩn Intern|Intern baseline/);
  }
  console.log('PASS roadmap card matches home panels in both themes');
}

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  async function open(timezoneId, width, reducedMotion, hasTouch = false) {
    const context = await browser.newContext({
      baseURL,
      timezoneId,
      reducedMotion,
      hasTouch,
      colorScheme: timezoneId === 'Asia/Ho_Chi_Minh' ? 'dark' : 'light',
      viewport: { width, height: 844 },
      serviceWorkers: 'block',
    });
    context.setDefaultTimeout(5000);
    context.on('weberror', (error) => errors.push(error.error().message));
    await context.route('**/*', (route) => {
      const request = route.request();
      if (new URL(request.url()).origin === baseURL) return route.continue();
      if (request.resourceType() !== 'image') errors.push(request.url());
      return route.abort();
    });
    return context.newPage();
  }

  const day = await open('Asia/Ho_Chi_Minh', 1024, 'no-preference');
  const night = await open('America/Los_Angeles', 320, 'reduce', true);
  const instant = new Date('2026-12-18T05:00:00Z');
  for (const [page, theme] of [
    [day, 'light'],
    [night, 'dark'],
  ]) {
    await page.clock.setFixedTime(instant);
    // The inline canvas must already be correct without the CSS or React bundle.
    await page.route('**/assets/*', (route) => route.abort());
    await page.goto('/');
    assert.equal(await page.locator('#root').innerHTML(), '');
    await checkTheme(page, theme);
    await page.unroute('**/assets/*');
    await page.reload();
    assert.equal(await picker(page).inputValue(), 'auto');
    await checkTheme(page, theme);
    const fits = await page.locator('header.sticky').evaluate((header) => {
      const items = [...header.querySelectorAll('a, button, select')]
        .filter((item) => item.offsetWidth)
        .map((item) => item.getBoundingClientRect());
      return (
        header.ownerDocument.documentElement.scrollWidth <=
          header.clientWidth &&
        items.every((box, i) => !i || box.left >= items[i - 1].right)
      );
    });
    assert.ok(fits, 'header controls must fit without overlapping');
    const wrapped = await page
      .locator('#site-nav a:visible, header.sticky a.btn-white:visible')
      .evaluateAll((links) =>
        links
          .filter((link) => {
            const range = link.ownerDocument.createRange();
            range.selectNodeContents(link.lastChild);
            return range.getClientRects().length > 1;
          })
          .map((link) => link.innerText),
      );
    assert.deepEqual(wrapped, [], 'header link text must stay on one line');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.ok(
      await picker(page).evaluate((select) => select.matches(':focus-visible')),
    );
    const [ring, motion] = await page
      .locator('.theme-picker')
      .evaluate((label) => [
        globalThis.getComputedStyle(label).outlineStyle,
        globalThis.getComputedStyle(label.querySelector('svg'))
          .transitionDuration,
      ]);
    assert.equal(ring, 'solid');
    assert.equal(motion === '0s', page === night);
  }

  await picker(day).selectOption('dark');
  await checkTheme(day, 'dark');
  await day.route('**/assets/*', (route) => route.abort());
  await day.reload();
  await checkTheme(day, 'dark');
  await day.unroute('**/assets/*');
  await day.reload();
  assert.equal(await picker(day).inputValue(), 'dark');
  await picker(day).selectOption('auto');
  await checkTheme(day, 'light');

  await night.addInitScript(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      get() {
        throw new Error('Storage blocked');
      },
    });
  });
  await night.reload();
  await checkTheme(night, 'dark');
  const menu = night.getByRole('button', { name: 'Menu', exact: true });
  const nav = night.locator('#site-nav');
  const first = nav.locator('a').first();
  const viewport = night.viewportSize();
  await night.setViewportSize({ width: 320, height: 240 });
  await menu.press('Enter');
  await nav.waitFor();
  await afterPaint(night);
  assert.ok(
    await first.evaluate((el) => el.matches(':focus')),
    'Enter focuses Home',
  );
  await night.keyboard.press('Tab');
  assert.ok(
    await nav
      .locator('a')
      .nth(1)
      .evaluate((el) => el.matches(':focus')),
  );
  await night.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert.ok(await menu.evaluate((el) => el.matches(':focus')));
  await menu.press('Space');
  await nav.locator('a:focus').waitFor();
  // Native type-ahead on the Vietnamese option “Sáng”.
  await picker(night).press('s');
  assert.equal(await picker(night).inputValue(), 'light');
  await checkTheme(night, 'light');
  assert.ok(await picker(night).evaluate((el) => el.matches(':focus')));
  assert.ok(await nav.isHidden());
  await menu.press('Enter');
  await nav.locator('a:focus').waitFor();
  const warning = night.locator('#theme-warning');
  await warning.waitFor();
  const box = await warning.boundingBox();
  const links = await nav.boundingBox();
  assert.ok(
    box.y + box.height <= links.y,
    'mobile menu must not cover the theme storage warning',
  );
  assert.ok(links.y + links.height <= night.viewportSize().height);
  const items = nav.locator('a, button');
  const count = await items.count();
  for (let i = 1; i < count; i++) await night.keyboard.press('Tab');
  assert.ok(
    await nav.evaluate((el) => el.scrollTop > 0),
    'short menu scrolled',
  );
  await night.keyboard.press('Escape');
  assert.ok(await menu.evaluate((el) => el.matches(':focus')));
  await menu.press('Enter');
  await nav.locator('a:focus').waitFor();
  assert.equal(await nav.evaluate((el) => el.scrollTop), 0, 'reopen at top');
  async function checkFocus(item) {
    const ring = await item.evaluate((el) => {
      if (!el.matches(':focus-visible')) return 0;
      const style = globalThis.getComputedStyle(el);
      const width = parseFloat(style.outlineWidth);
      return width && width + parseFloat(style.outlineOffset);
    });
    const bounds = await nav.boundingBox();
    const rect = await item.boundingBox();
    const alert = await warning.boundingBox();
    assert.ok(
      alert && alert.y >= 0 && alert.y + alert.height <= bounds.y,
      'warning above menu',
    );
    const { width, height } = night.viewportSize();
    assert.ok(
      ring > 0 &&
        rect.y - ring >= bounds.y &&
        rect.y + rect.height + ring <=
          Math.min(bounds.y + bounds.height, height),
      `full focus ring at ${width}x${height}`,
    );
  }
  await checkFocus(first);
  await night.keyboard.press('Shift+Tab');
  assert.ok(await nav.isHidden());
  assert.ok(await picker(night).evaluate((el) => el.matches(':focus')));

  const language = nav.locator('button');
  async function tabToLanguage() {
    await menu.press('Enter');
    await nav.locator('a:focus').waitFor();
    for (let i = 1; i < count; i++) await night.keyboard.press('Tab');
    await checkFocus(language);
  }

  const portrait = { width: 768, height: 1024 };
  const landscape = { width: 1024, height: 768 };
  for (const lang of ['VI', 'EN']) {
    await night.setViewportSize(portrait);
    await tabToLanguage();
    await night.setViewportSize(landscape);
    await afterPaint(night);
    const desktop = await night
      .locator('header button:focus-visible')
      .allInnerTexts();
    await night.setViewportSize(portrait);
    await afterPaint(night);
    const restored = await language.evaluate((el) =>
      el.matches(':focus-visible'),
    );
    await night.keyboard.press('Escape');
    assert.deepEqual(
      {
        desktop,
        restored,
        closed: await nav.isHidden(),
        menuFocused: await menu.evaluate((el) => el.matches(':focus')),
      },
      { desktop: [lang], restored: true, closed: true, menuFocused: true },
    );

    // Desktop Create sits outside <nav>. Tabbing from the last link is still
    // inside the same navigation, so rotation must transfer focus to Create.
    await tabToLanguage();
    await night.keyboard.press('Shift+Tab');
    await night.keyboard.press('Shift+Tab');
    const lastLink = nav.locator('a.nav-item').last();
    await checkFocus(lastLink);
    await night.setViewportSize(landscape);
    await afterPaint(night);
    assert.ok(await lastLink.evaluate((el) => el.matches(':focus-visible')));
    await night.keyboard.press('Tab');
    await afterPaint(night);
    assert.equal(
      await night
        .locator('header :focus-visible')
        .getAttribute('data-nav-action'),
      'create',
    );
    await night.setViewportSize(portrait);
    await afterPaint(night);
    assert.ok(
      await nav.isVisible(),
      'Tab from the last link to desktop Create must not dismiss',
    );
    await checkFocus(nav.locator('[data-nav-action="create"]'));
    await night.keyboard.press('Escape');
    assert.ok(await nav.isHidden());
    assert.ok(await menu.evaluate((el) => el.matches(':focus')));

    // Resizing with the menu closed must leave unrelated focus alone.
    const theme = night.locator('.theme-picker select');
    await theme.focus();
    for (const size of [landscape, portrait]) {
      await night.setViewportSize(size);
      await afterPaint(night);
      assert.ok(await theme.evaluate((el) => el.matches(':focus')));
    }
    assert.ok(await nav.isHidden());

    // A click on non-focusable content must not leave an overlay above Tab.
    await tabToLanguage();
    await night.setViewportSize(landscape);
    await afterPaint(night);
    const main = await night.locator('main').boundingBox();
    await night.mouse.click(main.x + 4, main.y + 4);
    await night.setViewportSize(portrait);
    await afterPaint(night);
    assert.ok(await nav.isHidden(), 'outside click dismisses mobile menu');
    await night.keyboard.press('Escape');
    await night.keyboard.press('Tab');
    assert.ok(
      await night
        .locator('main [aria-haspopup="dialog"]:focus')
        .first()
        .evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return el.contains(
            el.ownerDocument.elementFromPoint(
              rect.x + rect.width / 2,
              rect.y + rect.height / 2,
            ),
          );
        }),
      'Tab reaches an unobstructed filter',
    );

    // Escape must still work when the header no longer receives key events.
    await tabToLanguage();
    await language.evaluate((button) => button.blur());
    await night.keyboard.press('Escape');
    assert.ok(await nav.isHidden());
    assert.ok(
      await night
        .locator('body')
        .evaluate((el) => el.ownerDocument.activeElement === el),
    );

    for (const key of ['Shift+Tab', 'Tab']) {
      await tabToLanguage();
      if (key === 'Tab') await night.keyboard.press('Shift+Tab');
      await night.setViewportSize(landscape);
      await afterPaint(night);
      await night.keyboard.press(key);
      await night.setViewportSize(portrait);
      await afterPaint(night);
      await checkFocus(
        key === 'Tab' ? language : nav.locator('[data-nav-action="create"]'),
      );
      await night.keyboard.press('Escape');
      assert.ok(await menu.evaluate((el) => el.matches(':focus')));
    }

    await night.setViewportSize({ width: 320, height: 568 });
    await tabToLanguage();
    assert.equal(await language.innerText(), lang);
    for (const size of [
      { width: 568, height: 320 },
      landscape,
      { width: 320, height: 240 },
      { width: 320, height: 160 },
    ]) {
      await night.setViewportSize(size);
      await afterPaint(night);
      if (size.width < landscape.width) await checkFocus(language);
    }
    await night.keyboard.press('Enter');
    assert.ok(await nav.isHidden());
  }
  // Force the real warning to wrap without changing its translated text.
  // Check the scroll limit before a locator tap could reveal a clipped button.
  for (const size of [null, 16, 20]) {
    const style =
      size &&
      (await night.addStyleTag({
        content: `html { font-size: ${size}px; } #theme-warning { padding-inline: 60px; }`,
      }));
    for (const nextLang of ['en', 'vi']) {
      await menu.tap();
      await nav.locator('a:focus').waitFor();
      await afterPaint(night);
      assert.equal(await nav.evaluate((el) => el.scrollTop), 0);
      if (size) {
        await warning.tap();
        assert.ok(
          await nav.isVisible(),
          'touching the warning leaves the menu usable',
        );
        const lines = await warning.evaluate((el) => {
          const css = globalThis.getComputedStyle(el);
          if (css.overflowY !== 'auto') return 0;
          const line = parseFloat(css.lineHeight);
          const padding =
            parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
          el.scrollTop = el.scrollHeight;
          return el.scrollTop > 0 &&
            el.scrollTop + el.clientHeight >= el.scrollHeight - 1
            ? Math.round((el.scrollHeight - padding) / line)
            : 0;
        });
        assert.ok(lines >= 3, 'multi-line warning can scroll to its end');
      }
      await nav.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await afterPaint(night);
      const bottom = await nav.boundingBox();
      const box = await warning.boundingBox();
      assert.ok(
        box.y + box.height <= bottom.y && bottom.y + bottom.height <= 160,
      );
      for (const action of [
        nav.locator('[data-nav-action="create"]'),
        language,
      ]) {
        const button = await action.boundingBox();
        assert.ok(
          button.y >= bottom.y &&
            button.y + button.height <= bottom.y + bottom.height,
          'whole action at the bottom of the 320x160 menu, font ' + size,
        );
        assert.ok(
          await action.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.bottom - 1].every((y) =>
              el.contains(
                el.ownerDocument.elementFromPoint(r.x + r.width / 2, y),
              ),
            );
          }),
          'both ends of the action are touchable',
        );
      }
      const button = await language.boundingBox();
      await night.touchscreen.tap(
        button.x + button.width / 2,
        button.y + button.height / 2,
      );
      assert.ok(await nav.isHidden());
      assert.equal(await night.locator('html').getAttribute('lang'), nextLang);
      await tabToLanguage();
      await night.keyboard.press('Escape');
      assert.ok(await menu.evaluate((el) => el.matches(':focus')));
    }
    await style?.evaluate((el) => el.remove());
  }

  // Large text, real translations, no forced wrapping. Check the page after
  // Escape as well as the last action while the short menu is open.
  const large = await night.addStyleTag({
    content: 'html { font-size: 20px; }',
  });
  const header = night.locator('header.sticky');
  const filter = night.locator('main [aria-haspopup="dialog"]').first();
  const checkWidth = async () => {
    const fits = await header.evaluate((el) => {
      const root = el.ownerDocument.documentElement;
      const trigger = el
        .querySelector('[aria-controls="site-nav"]')
        .getBoundingClientRect();
      return (
        el.scrollWidth <= el.clientWidth &&
        root.scrollWidth <= root.clientWidth &&
        trigger.right <= root.clientWidth &&
        trigger.left >= 0
      );
    });
    assert.ok(fits, '375px toolbar and menu fit at 20px root text');
  };
  for (const lang of ['vi', 'en']) {
    await night.setViewportSize({ width: 320, height: 160 });
    await night.evaluate(() => globalThis.scrollTo(0, 0));
    assert.equal(await night.locator('html').getAttribute('lang'), lang);
    const theme = night.locator('.theme-picker select');
    await theme.selectOption('auto');
    await theme.selectOption('light');
    await checkTheme(night, 'light');
    await night.evaluate(() => globalThis.document.fonts.ready);
    await tabToLanguage();
    await night.keyboard.press('Escape');
    await afterPaint(night);
    assert.ok(await nav.isHidden());
    assert.ok(await menu.evaluate((el) => el.matches(':focus-visible')));
    assert.ok(await warning.isVisible());
    assert.match(
      await warning.innerText(),
      lang === 'vi' ? /tải lại/ : /reload/,
    );
    assert.ok(
      await warning.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      }),
      'can read the end of the warning with the menu closed',
    );
    assert.ok(
      await night.locator('main').evaluate((main) => {
        const x = globalThis.innerWidth / 2;
        const y = globalThis.innerHeight - 8;
        return main.contains(main.ownerDocument.elementFromPoint(x, y));
      }),
      lang + ' main is visible and touchable before Tab scrolls the page',
    );

    // Chromium can give the scrollable alert its own Tab stop.
    await night.keyboard.press('Tab');
    if (await warning.evaluate((el) => el.matches(':focus')))
      await night.keyboard.press('Tab');
    await afterPaint(night);
    const point = await filter.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      if (
        !el.matches(':focus-visible') ||
        r.top < 0 ||
        r.bottom > globalThis.innerHeight ||
        ![r.top + 1, r.bottom - 1].every((y) =>
          el.contains(el.ownerDocument.elementFromPoint(x, y)),
        )
      )
        return null;
      return [x, r.top + r.height / 2];
    });
    assert.ok(point, lang + ' filter receives unobstructed focus after Escape');
    // A locator click would scroll the button and hide a sticky-header bug.
    await night.touchscreen.tap(...point);
    const drawer = night.getByRole('dialog');
    await drawer.waitFor();
    await night.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });

    await night.setViewportSize({ width: 375, height: 566 });
    await night.evaluate(() => globalThis.scrollTo(0, 0));
    await afterPaint(night);
    await checkWidth();
    await tabToLanguage();
    await checkWidth();
    await night.keyboard.press('Enter');
    assert.ok(await nav.isHidden());
  }
  await large.evaluate((el) => el.remove());

  await night.setViewportSize(viewport);
  await night.goto('/c/hack-at-hustly');
  await night.getByRole('dialog').waitFor();
  assert.equal(
    await night
      .locator('.cd-page')
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  console.log(
    'PASS initial paint, opposite OS preferences, keyboard, storage, mobile and motion',
  );

  await night.context().close();
  await checkTabs(day);
  await checkWriteFailure(day);
  await checkCounts(day);
  await checkLightContrast(day);
  await checkRoadmapCard(day);
  await day.context().close();

  const clock = await open('Asia/Ho_Chi_Minh', 390, 'reduce');
  await clock.clock.install({ time: new Date('2026-12-17T22:59:00Z') });
  await clock.clock.pauseAt(new Date('2026-12-17T22:59:59Z'));
  await clock.goto('/');
  await picker(clock).waitFor();
  await checkTheme(clock, 'dark');
  await clock.clock.fastForward(1000);
  await checkTheme(clock, 'light');
  await clock.clock.fastForward(12 * 3600 * 1000);
  await checkTheme(clock, 'dark');
  await picker(clock).selectOption('light');
  await clock.clock.fastForward(24 * 3600 * 1000);
  await checkTheme(clock, 'light');
  await picker(clock).selectOption('auto');
  await checkTheme(clock, 'dark');
  assert.deepEqual(errors, []);
  console.log('PASS local 06:00 and 18:00, manual override and return to auto');
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
}
