const puppeteer = require('puppeteer');
const { SCRAPE_DELAY } = require('./config');

let browser = null;
let page = null;

/**
 * Launch a headless browser and create a single reusable page.
 */
async function initBrowser() {
  browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });

  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
  );

  return browser;
}

/**
 * Navigate to a URL and wait for content to render.
 * Reuses the same page instance (no page creation/cleanup per request).
 * Recreates the page if the internal frame gets detached (Squarespace SPA navigation issue).
 */
async function navigateTo(url, options = {}) {
  const { scroll = false, waitUntil = 'networkidle2' } = options;

  // Recreate page if the internal frame is detached
  try {
    await page.evaluate(() => true);
  } catch {
    // Frame is detached — create a fresh page
    console.log('  ⚠️  Page frame detached, recreating page...');
    try { await page.close(); } catch {}
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
    );
  }

  console.log(`  Navigating to ${url}...`);
  await page.goto(url, { waitUntil, timeout: 60000 });

  // Wait for main content
  await page.waitForSelector('main', { timeout: 30000 }).catch(() => {});

  // Extra wait for lazy-loaded Squarespace content
  await new Promise((r) => setTimeout(r, 1500));

  // Optional: scroll to load lazy content (for standalone pages)
  if (scroll) {
    console.log(`  Scrolling to load all content...`);
    for (let i = 0; i < 20; i++) {
      await page.evaluate(() => {
        window.scrollBy(0, 800);
      });
      await new Promise((r) => setTimeout(r, 300));
    }
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await new Promise((r) => setTimeout(r, 500));
  }
}

/**
 * Scrape an event page and parse it.
 * Reuses the single page instance.
 */
async function scrapeEvent(url, parseFn) {
  await new Promise((r) => setTimeout(r, SCRAPE_DELAY));
  await navigateTo(url);
  const data = await parseFn(page);
  return data;
}

/**
 * Scrape the standalone Age of Krakoa page.
 * Scrolls to load all lazy content.
 */
async function scrapeStandalone(url, parseFn) {
  await new Promise((r) => setTimeout(r, SCRAPE_DELAY));
  await navigateTo(url, { scroll: true });
  const data = await parseFn(page);
  return data;
}

/**
 * Close the browser and clean up.
 */
async function closeBrowser() {
  if (page) {
    await page.close();
    page = null;
  }
  if (browser) {
    await browser.close();
    browser = null;
  }
}

module.exports = {
  initBrowser,
  scrapeEvent,
  scrapeStandalone,
  closeBrowser,
  navigateTo,
};
