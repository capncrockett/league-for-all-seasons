import { expect, test } from './fixtures';
import { mockSleeperRosters, mockSleeperUsers } from '../../src/test/fixtures/sleeper';
import { LEAGUE_ID } from '../../src/config/league';

// Avatars, names, BYE labels, and reward text must stay inside their bracket
// card: nothing past the card edges and no card body taller than its box.
test.describe('Bracket cards', () => {
  test('keep their contents inside the card in score and reward modes', async ({ page }) => {
    await page.route(`**/league/${LEAGUE_ID}/users**`, (route) =>
      route.fulfill({ json: mockSleeperUsers }),
    );
    await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) =>
      route.fulfill({ json: mockSleeperRosters }),
    );
    await page.route(`**/league/${LEAGUE_ID}/matchups/**`, (route) => route.fulfill({ json: [] }));

    await page.goto('/playoffs/if-today');
    await expect(page.getByRole('heading', { name: 'Champ Bowl' })).toBeVisible();
    await expect(page.getByText('BYE', { exact: true }).first()).toBeVisible();

    const findOverflow = () =>
      page.evaluate(() => {
        const problems: string[] = [];
        document.querySelectorAll('.card').forEach((card) => {
          const box = card.getBoundingClientRect();
          if (box.width === 0) return;
          card
            .querySelectorAll(
              '[aria-label], .bracket-team-name, .bracket-manager-name, .bracket-score, img',
            )
            .forEach((el) => {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return;
              if (
                r.left < box.left - 0.5 ||
                r.right > box.right + 0.5 ||
                r.top < box.top - 0.5 ||
                r.bottom > box.bottom + 0.5
              ) {
                problems.push(
                  `outside card: ${el.textContent?.trim() || el.outerHTML.slice(0, 60)}`,
                );
              }
            });
          const body = card.querySelector('.card-body');
          if (body && body.scrollHeight > body.clientHeight + 1) {
            problems.push(
              `body overflows by ${(body.scrollHeight - body.clientHeight).toString()}px: ${
                body.textContent?.trim().slice(0, 40) ?? ''
              }`,
            );
          }
        });
        return problems;
      });

    // Measured on the text itself, since its container can stretch to the edges.
    const findOffCenterRewards = () =>
      page.evaluate(() => {
        const problems: string[] = [];
        document.querySelectorAll('.card-body.md\\:text-center').forEach((body) => {
          const box = body.getBoundingClientRect();
          if (box.width === 0) return;
          const text = document.createRange();
          text.selectNodeContents(body);
          const lines = [...text.getClientRects()].filter((rect) => rect.height > 0);
          const above = Math.min(...lines.map((rect) => rect.top)) - box.top;
          const below = box.bottom - Math.max(...lines.map((rect) => rect.bottom));
          if (Math.abs(above - below) > 8) {
            problems.push(
              `${above.toFixed(0)}px above, ${below.toFixed(0)}px below: ${body.textContent?.trim().slice(0, 40) ?? ''}`,
            );
          }
        });
        return problems;
      });

    expect(await findOverflow()).toEqual([]);

    await page.getByRole('button', { name: /reward mode/i }).click();
    await expect(page.getByText('League Champion').first()).toBeVisible();
    expect(await findOverflow()).toEqual([]);

    // Reward text grows at md, lg, and xl, so the narrow end of each step is
    // its tightest fit. On those widths the text also sits centered.
    if ((page.viewportSize()?.width ?? 0) < 1024) return;
    for (const width of [768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      // The grid redraws on the next frame after a resize.
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          }),
      );
      expect(await findOverflow(), `at ${width.toString()}px`).toEqual([]);
      expect(await findOffCenterRewards(), `at ${width.toString()}px`).toEqual([]);
    }
  });
});
