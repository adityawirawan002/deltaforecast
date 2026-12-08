#!/usr/bin/env node
/**
 * Headless Chromium verification for DELTAFORECAST.
 *
 * - 1440x900 and 390x844
 * - 0 console.error, 0 pageerror, 0 failed requests
 * - scrollWidth <= innerWidth at both sizes
 * - exercises: market switch, leverage slider 10x -> 20x, catalyst click,
 *   unsigned Jupiter plan, pm-AMM time-to-expiry slider
 * - writes the four required screenshots into docs/screenshots/
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { handleRequest } from '../src/app.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/kkali/Music/Nib/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');

const OUT = path.resolve('docs/screenshots');
await fs.mkdir(OUT, { recursive: true });

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const url = `http://127.0.0.1:${server.address().port}${req.url}`;
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    });
    const response = await handleRequest(request, {});
    res.statusCode = response.status;
    for (const [key, value] of response.headers.entries()) res.setHeader(key, value);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.statusCode = 500;
    res.end(String(error));
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
console.log(`verify-ui: serving ${base}`);

const browser = await chromium.launch({
  executablePath: '/home/kkali/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
  headless: true,
});

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const checks = [];

function attach(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} -> ${r.failure()?.errorText}`));
}

async function overflow(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}

try {
  // ---------- Desktop 1440x900 ----------
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();
  attach(page);
  await page.goto(`${base}/?mode=live`, { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForTimeout(1000);

  const desk = await overflow(page);
  checks.push({ name: 'desktop-overflow', ...desk, pass: desk.scrollWidth <= desk.innerWidth });
  checks.push({ name: 'desktop-svg-count', value: await page.locator('svg').count() });
  checks.push({ name: 'desktop-programs', value: await page.locator('text=JUP PERPS').count() });

  await page.screenshot({ path: path.join(OUT, '01-perps-risk-desk.png') });

  // Section 02
  await page.evaluate(() => document.querySelector('#builder')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(350);

  // Switch BTC-PERP then back to SOL-PERP
  await page.locator('.market[data-asset="BTC"]').click();
  await page.waitForTimeout(600);
  const btcPrice = await page.locator('.market[data-asset="BTC"] .mprice').innerText();
  checks.push({ name: 'switch-btc', value: btcPrice, pass: btcPrice.startsWith('$') });
  await page.locator('.market[data-asset="SOL"]').click();
  await page.waitForTimeout(600);

  // Leverage slider: 10x -> 20x (spec), then back to the reachable 6x
  const leverage = page.locator('#f-leverage');
  await leverage.fill('10');
  await leverage.dispatchEvent('input');
  await page.waitForTimeout(600);
  await leverage.fill('20');
  await leverage.dispatchEvent('input');
  await page.waitForTimeout(700);
  const liq = await page.locator('[data-k="liquidationPrice"]').innerText();
  const notional = await page.locator('[data-k="notionalUsd"]').innerText();
  checks.push({ name: 'leverage-20', liq, notional, pass: notional.includes('50') });
  const reachBad = await page.locator('#reach').getAttribute('class');
  checks.push({ name: 'reach-warning', value: reachBad, pass: reachBad.includes('bad') });
  await page.locator('#f-leverage').fill('6');
  await page.locator('#f-leverage').dispatchEvent('input');
  await page.waitForTimeout(600);
  const reachGood = await page.locator('#reach').getAttribute('class');
  checks.push({ name: 'reach-ok-at-6x', value: reachGood, pass: reachGood.includes('good') });

  // Catalyst click (second row)
  const rows = page.locator('#catalyst-body tr');
  if (await rows.count() > 1) {
    await rows.nth(1).click();
    await page.waitForTimeout(700);
  }
  checks.push({ name: 'catalyst-selected', value: await page.locator('#catalyst-body tr.sel').count() });

  // Inline unsigned Jupiter plan inside Section 2
  await page.locator('#inline-plan-build').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#inline-plan-output');
    return el && /UNSIGNED/.test(el.textContent);
  }, { timeout: 30000 });
  const inlinePlan = await page.locator('#inline-plan-output').innerText();
  checks.push({ name: 'inline-plan-unsigned', value: inlinePlan.slice(0, 120), pass: inlinePlan.includes('private keys never requested') });

  // Full unsigned Jupiter plan builder
  await page.locator('#plan-quote').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#plan-output');
    return el && /UNSIGNED/.test(el.textContent);
  }, { timeout: 30000 });
  const planText = await page.locator('#plan-output').innerText();
  checks.push({ name: 'plan-unsigned', pass: planText.includes('PRIVATE KEYS NEVER REQUESTED') });
  await page.evaluate(() => document.querySelector('#builder .chartbox')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, '02-event-hedge-payoff.png') });

  // Section 03 + time-to-expiry slider
  await page.evaluate(() => document.querySelector('#paradigm')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(350);
  await page.locator('#p-tau').fill('3');
  await page.locator('#p-tau').dispatchEvent('input');
  await page.waitForTimeout(900);
  const dynamicL = await page.locator('#k-dl').innerText();
  checks.push({ name: 'tau-slider', value: dynamicL, pass: dynamicL.startsWith('$') });
  await page.screenshot({ path: path.join(OUT, '03-pmamm-lvr-lab.png') });

  await desktop.close();

  // ---------- Mobile 390x844 ----------
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const mpage = await mobile.newPage();
  attach(mpage);
  await mpage.goto(`${base}/?mode=live`, { waitUntil: 'networkidle', timeout: 45000 });
  await mpage.waitForTimeout(1000);
  const mobileMetrics = await overflow(mpage);
  checks.push({ name: 'mobile-overflow', ...mobileMetrics, pass: mobileMetrics.scrollWidth <= mobileMetrics.innerWidth });
  const compactVisible = await mpage.locator('#payoff-chart-compact').isVisible();
  const wideHidden = await mpage.locator('#payoff-chart').isHidden();
  checks.push({ name: 'mobile-compact-chart', pass: compactVisible && wideHidden });
  const compactFonts = await mpage.locator('#payoff-chart-compact svg text').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('font-size')));
  checks.push({ name: 'mobile-chart-font', value: compactFonts, pass: compactFonts.includes('13') });
  await mpage.locator('#payoff-chart-compact').scrollIntoViewIfNeeded();
  await mpage.waitForTimeout(250);
  await mpage.evaluate(() => window.scrollTo(0, 0));
  await mpage.waitForTimeout(250);
  await mpage.screenshot({ path: path.join(OUT, '04-mobile-risk-desk.png') });
  await mobile.close();

  const report = {
    base,
    desktop: desk,
    mobile: mobileMetrics,
    consoleErrors,
    pageErrors,
    failedRequests,
    checks,
    planExcerpt: planText.slice(0, 400),
  };
  await fs.writeFile(path.join(OUT, 'verify-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  const failed = checks.filter((c) => c.pass === false).length
    + consoleErrors.length + pageErrors.length + failedRequests.length;
  if (failed > 0) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
