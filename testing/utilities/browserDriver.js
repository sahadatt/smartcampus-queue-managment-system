import fs from 'fs';
import { chromium } from 'playwright-core';

const EDGE_PATHS = [
  process.env.QA_BROWSER_PATH || '',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);

export function findBrowserExecutable() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function withHeadlessBrowser(fn) {
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw Object.assign(new Error('No Chromium/Edge executable found for Playwright browser automation.'), {
      code: 'NO_BROWSER'
    });
  }
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu']
  });
  try {
    return await fn(browser);
  } finally {
    await browser.close();
  }
}
