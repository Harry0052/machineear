// Regenerates the README screenshot from the built site: `npm run build && npm run screenshot`.
// Set BASE_URL to capture the deployed site instead of the local build.
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const out = process.argv[2] ?? '../docs/assets/demo.png';
const server = process.env.BASE_URL ? null : await preview();
const url = process.env.BASE_URL ?? server.resolvedUrls.local[0];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  // EDIT: put the page in its most telling state (choose the scenario, run the core feature) first.
  await page.screenshot({ path: out, fullPage: true });
  console.log(`wrote ${out} from ${url}`);
} finally {
  await browser.close();
  await server?.close();
}
