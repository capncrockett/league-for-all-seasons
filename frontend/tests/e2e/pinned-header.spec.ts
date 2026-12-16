import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { LEAGUE_ID } from '../../src/config/league';
import {
  mockNFLState,
  mockSleeperRosters,
  mockSleeperUsers,
} from '../../src/test/fixtures/sleeper';

// The site header stays pinned to the top of every page (App.tsx), so its
// links can be clicked from anywhere, and it covers whatever scrolls under it.

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

// The bottom of everything pinned to the top: the site header, plus the
// Standings header copy while it shows.
const pinnedBottom = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const copy = document.querySelector('[data-testid="sticky-table-header"]');
    const copyBottom =
      copy && getComputedStyle(copy).visibility !== 'hidden'
        ? copy.getBoundingClientRect().bottom
        : 0;
    return Math.max(header, copyBottom);
  });

// The fixture rosters stand at 13 of 14 games, so Standings shows Outlook bars.
test.beforeEach(async ({ page }) => {
  await page.route(`**/league/${LEAGUE_ID}/users**`, (route) =>
    route.fulfill({ json: mockSleeperUsers }),
  );
  await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) =>
    route.fulfill({ json: mockSleeperRosters }),
  );
  await page.route('**/state/nfl**', (route) => route.fulfill({ json: mockNFLState }));
  await page.route(`**/league/${LEAGUE_ID}/matchups/**`, (route) => {
    const week = Number(new URL(route.request().url()).pathname.split('/').pop());
    const rows = mockSleeperRosters.map(({ roster_id: rosterId }) => ({
      roster_id: rosterId,
      matchup_id: Math.ceil(rosterId / 2),
      points: week === 14 ? 0 : 140 - rosterId * 4,
      starters: [],
      players: [],
    }));
    return route.fulfill({ json: rows });
  });
});

test('Standings shows every team at full height under a pinned header', async ({
  page,
}, testInfo) => {
  await page.goto('/standings');
  const table = page.getByRole('table').last();
  // The header row plus all twelve teams.
  await expect(table.getByRole('row')).toHaveCount(mockSleeperRosters.length + 1);

  // The page scrolls through the teams, not a box around the table.
  const scrollsVertically = await table.evaluate((element) => {
    const wrapper = element.parentElement;
    return wrapper ? wrapper.scrollHeight > wrapper.clientHeight : true;
  });
  expect(scrollsVertically).toBe(false);

  // The header copy stays out of sight until the real header slides away, then
  // pins just below the site header.
  const copy = page.getByTestId('sticky-table-header');
  await expect(copy).toBeHidden();
  await table
    .getByRole('row')
    .nth(8)
    .evaluate((row) => {
      row.scrollIntoView({ block: 'start' });
    });
  await expect(copy).toBeVisible();
  const banner = page.getByRole('banner');
  await expect
    .poll(async () => {
      const [site, pinned] = await Promise.all([banner.boundingBox(), copy.boundingBox()]);
      return site && pinned ? [site.y, Math.round(pinned.y - (site.y + site.height))] : null;
    })
    .toEqual([0, 0]);

  // It lines up with the table column for column, even after a sideways scroll.
  const realRecord = table.getByRole('columnheader', { name: 'Record', exact: true });
  const copyRecord = copy.locator('th', { hasText: /^Record$/ });
  const columnsAligned = async () => {
    const [real, pinned] = await Promise.all([realRecord.boundingBox(), copyRecord.boundingBox()]);
    return real && pinned
      ? Math.abs(real.x - pinned.x) < 1 && Math.abs(real.width - pinned.width) < 1
      : false;
  };
  await expect.poll(columnsAligned).toBe(true);
  const scrolledBy = await table.evaluate((element) => {
    const wrapper = element.parentElement;
    if (!wrapper) return 0;
    wrapper.scrollLeft = 160;
    return wrapper.scrollLeft;
  });
  // The phone's table is wider than the screen, so the sideways scroll really happens there.
  if (testInfo.project.name.includes('iphone')) expect(scrolledBy).toBeGreaterThan(0);
  await expect.poll(columnsAligned).toBe(true);
});

test('a header link clicked deep in a page opens the next page at the top', async ({ page }) => {
  await page.goto('/playoffs/if-today');
  await expect(page.getByRole('heading', { name: 'Toilet Bowl', exact: true })).toBeVisible();
  // A page that starts with a spinner is short enough for the browser to jump to
  // the top by itself. Keep every page tall, so only the app's own reset does it.
  await page.addStyleTag({ content: 'main { min-height: 3000px; }' });
  await page.evaluate(() => {
    window.scrollTo(0, 900);
  });
  await expect.poll(() => scrollY(page)).toBe(900);

  await page.getByRole('banner').getByRole('link', { name: 'Standings' }).click();
  await expect(page).toHaveURL(/\/standings$/);
  await expect.poll(() => scrollY(page)).toBe(0);
  await expect(page.getByRole('heading', { name: 'Standings', exact: true })).toBeInViewport();
});

for (const cover of ['site header', 'table header copy'] as const) {
  test(`Shift+Tab brings a bar under the ${cover} into the clear`, async ({
    page,
    browserName,
  }) => {
    // Safari moves Tab focus between links and form fields only, by default.
    test.skip(browserName === 'webkit', 'Tab does not reach buttons in Safari by default');
    await page.goto('/standings');
    const bars = page.getByRole('button', { name: /outlook:/i });
    await expect(bars).toHaveCount(mockSleeperRosters.length);
    const [first, second] = [bars.nth(0), bars.nth(1)];

    // Tuck the first bar under the site header, which pins the table header copy below it.
    await first.evaluate((bar) => {
      window.scrollBy(0, bar.getBoundingClientRect().top - 28);
    });
    const copy = page.getByTestId('sticky-table-header');
    await expect(copy).toBeVisible();
    if (cover === 'table header copy') {
      // Or move it down into the copy's band, clear of the site header.
      const [siteBox, copyBox] = await Promise.all([
        page.getByRole('banner').boundingBox(),
        copy.boundingBox(),
      ]);
      if (!siteBox || !copyBox) throw new Error('Pinned headers not laid out');
      const siteBottom = siteBox.y + siteBox.height;
      const band = copyBox.y + copyBox.height - siteBottom;
      await first.evaluate(
        (bar, top) => {
          window.scrollBy(0, bar.getBoundingClientRect().top - top);
        },
        siteBottom + (band - 16) / 2,
      );
      await expect(copy).toBeVisible();
    }
    // Focus the second bar where it is, without scrolling.
    await second.evaluate((bar) => {
      bar.focus({ preventScroll: true });
    });
    const firstBox = await first.boundingBox();
    expect(firstBox && firstBox.y < (await pinnedBottom(page))).toBe(true);

    await page.keyboard.press('Shift+Tab');
    await expect(first).toBeFocused();
    await expect
      .poll(async () => {
        const box = await first.boundingBox();
        return box ? box.y >= (await pinnedBottom(page)) - 0.5 : false;
      })
      .toBe(true);
  });
}
