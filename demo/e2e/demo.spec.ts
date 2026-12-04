import { expect, test } from '@playwright/test';

test('loads cleanly, self-contained, with a build stamp and provenance', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const foreign: string[] = [];
  const origin = new URL(baseURL ?? '').origin;
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('requestfailed', (request) => errors.push(`request failed: ${request.url()}`));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== origin) foreign.push(request.url());
  });

  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('footer')).toContainText(/commit [0-9a-f]{7}/);
  await expect(page.locator('footer')).toContainText('License');

  const version = await (await page.request.get('./version.json')).json();
  expect(version.commit).toMatch(/^[0-9a-f]{40}$/);

  await expect(page.locator('body')).not.toContainText('TODO');
  expect(errors, 'console errors and failed requests').toEqual([]);
  expect(foreign, 'requests to other origins').toEqual([]);
});

test('core feature works on the real data', async ({ page }) => {
  await page.goto('./');
  // Default pair: microphone 0 -> 5. Numbers come from the Python engine on the real MIMII clips.
  await expect(page.locator('h2').first()).toHaveText('Choose the microphone change');
  await expect(page.locator('#result h2')).toHaveText('Microphone 0 \u2192 microphone 5');
  await expect(page.locator('#stat-far-source .value')).toHaveText('28/70 (40.0%)');
  await expect(page.locator('#stat-far-proposed .value')).toHaveText('7/70 (10.0%)');
  await expect(page.locator('#stat-recall-source .value')).toHaveText('37/50 (74.0%)');
  await expect(page.locator('#stat-recall-proposed .value')).toHaveText('18/50 (36.0%)');
  await expect(page.locator('#stat-auroc .value')).toHaveText('0.739');
  await expect(page.locator('#shift-flag')).toContainText('recalibration needs review');
  await expect(page.locator('#decision')).toContainText('Proposal rejected: recall loss');

  // Same-microphone control through the matrix: microphone 3 -> 3.
  await page.locator('button[data-pair="3-3"]').click();
  await expect(page.locator('#result h2')).toHaveText('Microphone 3 \u2192 microphone 3');
  await expect(page.locator('#stat-far-source .value')).toHaveText('13/70 (18.6%)');
  await expect(page.locator('#stat-recall-proposed .value')).toHaveText('44/50 (88.0%)');
  await expect(page.locator('#shift-flag')).toContainText('within tolerance');
  await expect(page.locator('#decision')).toContainText('Proposed threshold accepted');

  // Selects and the tolerance slider recompute the outcome: a looser recall tolerance accepts 0 -> 5.
  await page.selectOption('#source', '0');
  await page.selectOption('#target', '5');
  await expect(page.locator('#decision')).toContainText('rejected');
  await page.locator('#recall-tol').fill('0.4');
  await expect(page.locator('#decision')).toContainText('Proposed threshold accepted');
  await page.locator('#reset').click();
  await expect(page.locator('#decision')).toContainText('rejected');
  await expect(page.locator('#matrix button')).toHaveCount(64);
});

test('usable at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(1);
});

test('still renders when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
      },
    });
  });
  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await page.getByRole('button', { name: /theme/i }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
});
