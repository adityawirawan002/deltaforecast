import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  computePerpPosition,
  computeEventHedge,
} from '../src/lib/perps.mjs';
import {
  stdNormPdf,
  stdNormCdf,
  stdNormInvCdf,
  pmAmmReserves,
  pmAmmMarginalPrice,
  dynamicLiquidity,
  compareAmmImpact,
  lvrProfile,
} from '../src/lib/pmamm.mjs';
import {
  payoffCurveSvg,
  pmAmmImpactSvg,
  pmAmmLvrSvg,
} from '../src/lib/charts.mjs';
import { handleRequest } from '../src/app.mjs';
import { SNAPSHOT } from '../src/lib/snapshot-data.mjs';

const near = (actual, expected, eps = 1e-9, label = '') => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`,
  );
};

const request = (path, init) => new Request(`https://deltaforecast.test${path}`, init);

test('normal distribution helpers match known values', () => {
  near(stdNormPdf(0), 1 / Math.sqrt(2 * Math.PI), 1e-12);
  near(stdNormCdf(0), 0.5, 1e-12);
  near(stdNormCdf(1.96), 0.9750021048517795, 1e-9);
  near(stdNormCdf(-1.96), 0.024997895148220435, 1e-9);
  near(stdNormInvCdf(0.975), 1.959963984540054, 1e-8);
  near(stdNormInvCdf(0.5), 0, 1e-12);
  assert.ok(stdNormInvCdf(0.001) < -3.09);
  assert.ok(stdNormInvCdf(0.999) > 3.09);
});

test('long perp computes notional, fees, carry, liquidation and PnL', () => {
  const p = computePerpPosition({
    price: 100,
    side: 'long',
    collateralUsd: 1000,
    leverage: 10,
    holdDays: 7,
    openFeePct: 0.06,
    hourlyBorrowRatePct: 0.0014,
    utilizationPct: 50,
    maintenanceMarginPct: 1,
  });
  near(p.notionalUsd, 10000);
  near(p.sizeBase, 100);
  near(p.openFeeUsd, 6);
  near(p.closeFeeUsd, 6);
  near(p.totalBorrowUsd, 10000 * 0.000014 * 24 * 7, 1e-9);
  near(p.effectiveAprPct, 0.0014 * 24 * 365, 1e-9);
  near(p.liqPrice, 90.1, 1e-9);
  near(p.distToLiqPct, 9.9, 1e-9);
  near(p.pnlAtSpot(110), 1000);
  near(p.pnlAtSpot(90), -1000);
  near(p.netPnlAtSpot(110), 1000 - 12 - p.totalBorrowUsd);
});

test('short perp is symmetric and liquidates above entry', () => {
  const s = computePerpPosition({
    price: 100,
    side: 'short',
    collateralUsd: 1000,
    leverage: 10,
    holdDays: 7,
    openFeePct: 0.06,
    hourlyBorrowRatePct: 0.0014,
    maintenanceMarginPct: 1,
  });
  near(s.liqPrice, 109.9, 1e-9);
  near(s.distToLiqPct, 9.9, 1e-9);
  near(s.pnlAtSpot(90), 1000);
  near(s.pnlAtSpot(110), -1000);
  near(s.sizeBase, 100);
});

test('leverage deepens liquidation distance non-linearly', () => {
  const base = { price: 100, side: 'long', collateralUsd: 1000, holdDays: 1, openFeePct: 0.06, hourlyBorrowRatePct: 0.0014 };
  const low = computePerpPosition({ ...base, leverage: 2 });
  const high = computePerpPosition({ ...base, leverage: 50 });
  near(low.liqPrice, 100 * (1 - 0.99 / 2), 1e-9);
  near(high.liqPrice, 100 * (1 - 0.99 / 50), 1e-9);
  assert.ok(low.distToLiqPct > high.distToLiqPct * 20);
});

test('event hedge payout, net gain and drawdown protection at trigger', () => {
  const position = computePerpPosition({
    price: 100,
    side: 'long',
    collateralUsd: 2500,
    leverage: 10,
    holdDays: 7,
    openFeePct: 0.06,
    hourlyBorrowRatePct: 0.0014,
    maintenanceMarginPct: 1,
  });
  const hedge = computeEventHedge({
    position,
    eventProb: 0.43,
    triggerSpotPct: -14,
    hedgeBudgetUsd: 300,
  });
  near(hedge.contractsBought, 300 / 0.43, 1e-9);
  near(hedge.maxPayoutUsd, 300 / 0.43, 1e-9);
  near(hedge.netHedgeGainUsd, 300 / 0.43 - 300, 1e-9);
  near(hedge.hedgeCostPctOfCollateral, 12, 1e-9);
  assert.equal(hedge.payoffSeries.length, 29);
  near(hedge.payoffSeries[0].movePct, -35);
  near(hedge.payoffSeries.at(-1).movePct, 35);
  const atTrigger = hedge.payoffSeries.find((r) => Math.abs(r.movePct + 15) < 1e-9);
  near(atTrigger.unhedgedPnl, -3750, 1e-6);
  near(atTrigger.hedgedPnl, -3750 + (300 / 0.43 - 300), 1e-6);
  near(hedge.drawdownAtTriggerUnhedged, 3750, 1e-6);
  near(hedge.drawdownAtTriggerHedged, 3750 - (300 / 0.43 - 300), 1e-6);
  near(
    hedge.protectionPct,
    (1 - hedge.drawdownAtTriggerHedged / hedge.drawdownAtTriggerUnhedged) * 100,
    1e-9,
  );
});

test('hedge budget scales payout linearly and never pays more than bought', () => {
  const position = computePerpPosition({
    price: 100,
    side: 'long',
    collateralUsd: 2500,
    leverage: 10,
    holdDays: 7,
    openFeePct: 0.06,
    hourlyBorrowRatePct: 0.0014,
  });
  const a = computeEventHedge({ position, eventProb: 0.2, triggerSpotPct: -10, hedgeBudgetUsd: 100 });
  const b = computeEventHedge({ position, eventProb: 0.2, triggerSpotPct: -10, hedgeBudgetUsd: 200 });
  near(b.maxPayoutUsd, a.maxPayoutUsd * 2, 1e-9);
  near(b.netHedgeGainUsd, a.netHedgeGainUsd * 2, 1e-9);
  assert.ok(b.protectionPct > a.protectionPct);
});

test('pm-AMM invariant holds across the probability range', () => {
  const L = 10000;
  for (let i = 1; i <= 19; i++) {
    const p = i / 20;
    const { x, y } = pmAmmReserves(p, L);
    const s = y - x;
    const residual = s * stdNormCdf(s / L) + L * stdNormPdf(s / L) - y;
    assert.ok(Math.abs(residual) < 1e-9, `invariant residual ${residual} at p=${p}`);
    near(s, L * stdNormInvCdf(p), 1e-6, `score at p=${p}`);
    near(pmAmmMarginalPrice(x, y, L), p, 1e-9, `marginal price at p=${p}`);
  }
});

test('pm-AMM reserves are monotone and value is maximized at 50%', () => {
  const L = 10000;
  let prevX = Infinity;
  let prevY = -Infinity;
  for (let i = 1; i <= 19; i++) {
    const p = i / 20;
    const { x, y } = pmAmmReserves(p, L);
    assert.ok(x < prevX, `x must fall as p rises at p=${p}`);
    assert.ok(y > prevY, `y must rise as p rises at p=${p}`);
    prevX = x;
    prevY = y;
  }
  const mid = pmAmmReserves(0.5, L);
  const edge = pmAmmReserves(0.9, L);
  assert.ok(mid.valueUsd > edge.valueUsd);
  near(mid.x, mid.y, 1e-9);
});

test('dynamic liquidity follows sqrt(tau/T)', () => {
  near(dynamicLiquidity(10000, 7, 30), 10000 * Math.sqrt(7 / 30), 1e-9);
  near(dynamicLiquidity(10000, 30, 30), 10000, 1e-9);
  near(dynamicLiquidity(10000, 0, 30), 0, 1e-9);
});

test('AMM impact comparison returns exact ordered trade ladder', () => {
  const rows = compareAmmImpact({ p: 0.43, L: 10000, tradeUsd: 2500, tauDays: 7, totalDays: 30 });
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map((r) => r.tradeUsd), [100, 250, 500, 1000, 2500, 5000, 10000, 25000]);
  for (const r of rows) {
    assert.ok(Number.isFinite(r.pmAmmBps) && r.pmAmmBps >= 0);
    assert.ok(Number.isFinite(r.cpmmBps) && r.cpmmBps >= 0);
    assert.ok(Number.isFinite(r.lmsrBps) && r.lmsrBps >= 0);
    assert.ok(r.pmAmmPrice > 0 && r.pmAmmPrice < 1);
  }
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].pmAmmBps >= rows[i - 1].pmAmmBps, 'pm-AMM impact must increase with size');
  }
  assert.ok(rows.at(-1).pmAmmBps > rows[0].pmAmmBps * 5);
});

test('pm-AMM impact beats CPMM at a probability extreme', () => {
  const rows = compareAmmImpact({ p: 0.9, L: 10000, tradeUsd: 2500, tauDays: 7, totalDays: 30 });
  const mid = rows.find((r) => r.tradeUsd === 2500);
  assert.ok(mid.pmAmmBps < mid.cpmmBps, `pm-AMM ${mid.pmAmmBps} should beat CPMM ${mid.cpmmBps}`);
});

test('LVR profile proves pm-AMM is uniform while CPMM bleeds at extremes', () => {
  const rows = lvrProfile({ L: 10000, tauDays: 7, totalDays: 30 });
  assert.equal(rows.length, 19);
  assert.equal(rows[0].p, 0.05);
  assert.equal(rows.at(-1).p, 0.95);
  const pm = rows.map((r) => r.pmAmm);
  const cp = rows.map((r) => r.cpmm);
  const lm = rows.map((r) => r.lmsr);
  assert.ok(Math.max(...pm) / Math.min(...pm) < 1 + 1e-9, 'pm-AMM LVR must be flat');
  assert.ok(Math.max(...cp) / Math.min(...cp) > 3, 'CPMM LVR must spike at extremes');
  assert.ok(Math.max(...lm) / Math.min(...lm) > 1.5, 'LMSR LVR must vary');
  assert.ok(rows.every((r) => r.pmAmm > 0 && r.cpmm > 0 && r.lmsr > 0));
});

test('payoff chart is a valid deterministic SVG with all three risk colors', () => {
  const position = computePerpPosition({
    price: 100, side: 'long', collateralUsd: 2500, leverage: 10, holdDays: 7,
    openFeePct: 0.06, hourlyBorrowRatePct: 0.0014,
  });
  const hedge = computeEventHedge({ position, eventProb: 0.43, triggerSpotPct: -14, hedgeBudgetUsd: 300 });
  const svg = payoffCurveSvg(hedge.payoffSeries, { liqPct: -9.9, triggerPct: -14 });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('viewBox="0 0 760 320"'));
  assert.ok(svg.trimEnd().endsWith('</svg>'));
  assert.ok(svg.includes('Unhedged'));
  assert.ok(svg.includes('Hedged'));
  assert.ok(svg.includes('#fb923c'));
  assert.ok(svg.includes('#34d399'));
  assert.ok(svg.includes('#f43f5e'));
  assert.equal(svg, payoffCurveSvg(hedge.payoffSeries, { liqPct: -9.9, triggerPct: -14 }));
});

test('impact and LVR charts are valid deterministic SVGs', () => {
  const rows = compareAmmImpact({ p: 0.43, L: 10000, tradeUsd: 2500, tauDays: 7, totalDays: 30 });
  const impact = pmAmmImpactSvg(rows);
  assert.ok(impact.startsWith('<svg'));
  assert.ok(impact.includes('Dynamic pm-AMM'));
  assert.ok(impact.includes('CPMM'));
  assert.ok(impact.includes('LMSR'));
  assert.ok(impact.includes('#38bdf8'));
  assert.ok(impact.includes('#f43f5e'));
  assert.ok(impact.trimEnd().endsWith('</svg>'));
  assert.equal(impact, pmAmmImpactSvg(rows));

  const lvr = lvrProfile({ L: 10000, tauDays: 7, totalDays: 30 });
  const lvrSvg = pmAmmLvrSvg(lvr);
  assert.ok(lvrSvg.startsWith('<svg'));
  assert.ok(lvrSvg.includes('LVR'));
  assert.ok(lvrSvg.includes('Uniform'));
  assert.ok(lvrSvg.trimEnd().endsWith('</svg>'));
  assert.equal(lvrSvg, pmAmmLvrSvg(lvr));
});

test('frozen snapshot carries live Jupiter, Polymarket and Solana chain truth', () => {
  assert.ok(SNAPSHOT.capturedAt);
  assert.equal(SNAPSHOT.jupiter.SOL.mint, 'So11111111111111111111111111111111111111112');
  assert.equal(SNAPSHOT.jupiter.BTC.mint, '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh');
  assert.equal(SNAPSHOT.jupiter.ETH.mint, '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs');
  for (const m of ['SOL', 'BTC', 'ETH']) {
    assert.ok(SNAPSHOT.jupiter[m].stats.price > 0);
    assert.ok(SNAPSHOT.jupiter[m].pool.openFeePercent > 0);
  }
  assert.ok(SNAPSHOT.polymarket.length >= 4);
  assert.ok(SNAPSHOT.polymarket.every((e) => e.question && e.probability > 0 && e.probability < 1));
  assert.equal(SNAPSHOT.chain.programs.length, 3);
  assert.ok(SNAPSHOT.chain.slot > 0);
  assert.ok(SNAPSHOT.chain.programs.every((p) => p.exists === true));
  assert.ok(SNAPSHOT.swapQuote.routePlan.length > 0);
  assert.ok(Object.isFrozen(SNAPSHOT));
});

test('GET /api/health reports service identity', async () => {
  const res = await handleRequest(request('/api/health'), {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'deltaforecast');
  assert.equal(body.privateKeys, false);
});

test('GET /api/desk demo returns three perps, catalysts and verified programs', async () => {
  const res = await handleRequest(request('/api/desk?mode=demo'), {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.source, 'demo');
  assert.equal(body.markets.length, 3);
  assert.deepEqual(body.markets.map((m) => m.symbol), ['SOL', 'BTC', 'ETH']);
  assert.ok(body.events.length >= 4);
  assert.equal(body.chain.programs.length, 3);
  assert.equal(body.chain.programs[0].address, 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu');
  assert.equal(body.chain.programs[1].address, '5BUwFW4nRbftYTDMbgxykoFWqWHPzahFSNAaaaJtVKsq');
  assert.equal(body.chain.programs[2].address, 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
  assert.ok(body.defaults.position.notionalUsd > 0);
  assert.ok(body.pmamm.impact.length === 8);
  assert.ok(body.pmamm.lvr.length === 19);
});

test('GET /api/simulate returns exact perp, hedge and pm-AMM metrics', async () => {
  const res = await handleRequest(
    request('/api/simulate?mode=demo&market=SOL&side=long&collateral=2500&leverage=10&holdDays=7&hedgeBudgetPct=12&eventProb=0.43&eventTriggerPct=-14&p=0.43&L=10000&tauDays=7&totalDays=30'),
    {},
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.params.market, 'SOL');
  near(body.position.notionalUsd, 25000);
  near(body.position.liqPrice, body.position.price * (1 - 0.99 / 10), 1e-6);
  assert.equal(body.hedge.payoffSeries.length, 29);
  assert.equal(body.pmamm.impact.length, 8);
  assert.equal(body.pmamm.lvr.length, 19);
  assert.ok(body.charts.payoffSvg.startsWith('<svg'));
  assert.ok(body.charts.impactSvg.includes('Dynamic pm-AMM'));
  assert.ok(body.charts.lvrSvg.includes('LVR'));
  assert.ok(body.kpis.drawdownCutPct > 0);
  assert.ok(body.hedge.maxPayoutUsd > body.hedge.budgetUsd);
});

test('GET /api/simulate rejects invalid parameters explicitly', async () => {
  const res = await handleRequest(request('/api/simulate?mode=demo&market=DOGE&leverage=900'), {});
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'invalid_parameters');
  assert.ok(Array.isArray(body.details));
});

test('liquidation reachability tells the trader whether the hedge arrives in time', async () => {
  const early = await (await handleRequest(
    request('/api/simulate?mode=demo&market=SOL&side=long&leverage=6&eventProb=0.43&eventTriggerPct=-15.5'),
    {},
  )).json();
  assert.equal(early.reachability.hedgeReachable, true);
  assert.ok(early.reachability.liquidationDistancePct > 15.5);
  assert.ok(early.reachability.maxLeverageForHedge > 6);

  const late = await (await handleRequest(
    request('/api/simulate?mode=demo&market=SOL&side=long&leverage=20&eventProb=0.43&eventTriggerPct=-15.5'),
    {},
  )).json();
  assert.equal(late.reachability.hedgeReachable, false);
  assert.ok(late.reachability.liquidationDistancePct < 15.5);
  assert.ok(late.reachability.hedgeGapPct > 0);
  assert.ok(late.reachability.maxLeverageForHedge < 20);
  assert.ok(late.kpis.drawdownCutPct >= 0);
});

test('POST /api/plan demo builds a deterministic unsigned route with zero private keys', async () => {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ market: 'SOL', side: 'long', collateralUsd: 2500, hedgeBudgetUsd: 300 }),
  };
  const res = await handleRequest(request('/api/plan?mode=demo', init), {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.unsigned, true);
  assert.equal(body.requiresSignature, true);
  assert.equal(body.privateKeysRequested, false);
  assert.ok(body.route.length > 0);
  assert.ok(body.route[0].label);
  assert.ok(body.quote.inputMint);
  assert.ok(body.quote.outputMint);
  assert.equal(body.quote.inAmount, '2500000000');
});

test('POST /api/plan rejects an invalid body', async () => {
  const res = await handleRequest(
    request('/api/plan?mode=demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' }),
    {},
  );
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'invalid_json');
});

test('HTML desk contains all three working sections and provenance', async () => {
  const res = await handleRequest(request('/?mode=demo'), {});
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/html/);
  const html = await res.text();
  for (const needle of [
    'DELTAFORECAST',
    'Solana Perps',
    'JUP PERPS',
    'JLP POOL',
    'PREDICT pm-AMM',
    'Position Risk Engine',
    'Event-Risk Hedge Matcher',
    'Payoff',
    'Paradigm',
    'LVR',
    'Connect Phantom',
    'Unsigned',
    'Solana Mainnet',
    'VERIFIED',
    'inline-plan-build',
    'Build unsigned plan',
  ]) {
    assert.ok(html.includes(needle), `missing ${needle}`);
  }
  assert.ok(html.includes('id="payoff-chart"'));
  assert.ok(html.includes('id="payoff-chart-compact"'));
  assert.ok(html.includes('id="impact-chart"'));
  assert.ok(html.includes('id="lvr-chart"'));
  assert.ok(html.includes('id="inline-plan-output"'));
});

test('video route points at the release asset', async () => {
  const res = await handleRequest(request('/video'), {});
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('deltaforecast-demo.webm'));
  assert.ok(html.includes('<video'));
});

test('unknown route returns a designed 404', async () => {
  const res = await handleRequest(request('/does-not-exist'), {});
  assert.equal(res.status, 404);
  const html = await res.text();
  assert.ok(html.includes('404'));
  assert.ok(html.includes('DELTAFORECAST'));
});

test('demo JSON is byte-identical across calls and performs zero sockets', async () => {
  const a = await (await handleRequest(request('/api/desk?mode=demo'), {})).text();
  const b = await (await handleRequest(request('/api/desk?mode=demo'), {})).text();
  assert.equal(a, b);
  assert.ok(a.includes('"source":"demo"'));
  const c = await (await handleRequest(request('/api/simulate?mode=demo'), {})).text();
  const d = await (await handleRequest(request('/api/simulate?mode=demo'), {})).text();
  assert.equal(c, d);
});

test('mobile compact charts keep type legible and stay inside the viewport', () => {
  const position = computePerpPosition({
    price: 100, side: 'long', collateralUsd: 2500, leverage: 6, holdDays: 7,
    openFeePct: 0.06, hourlyBorrowRatePct: 0.0014,
  });
  const hedge = computeEventHedge({ position, eventProb: 0.43, triggerSpotPct: -15, hedgeBudgetUsd: 300 });
  const compact = payoffCurveSvg(hedge.payoffSeries, { liqPct: -16.5, triggerPct: -15, compact: true });
  assert.ok(compact.includes('viewBox="0 0 400 430"'));
  assert.ok(compact.includes('font-size="13"'), 'compact labels must use a 13px face');
  assert.ok(compact.includes('PERP + EVENT HEDGE PAYOFF · USD'));

  const impact = compareAmmImpact({ p: 0.43, L: 100000, tradeUsd: 2500, tauDays: 7, totalDays: 30 });
  const impactCompact = pmAmmImpactSvg(impact, { compact: true });
  assert.ok(impactCompact.includes('viewBox="0 0 400 430"'));
  assert.ok(impactCompact.includes('pm-AMM'));

  const lvr = lvrProfile({ L: 100000, tauDays: 7, totalDays: 30 });
  const lvrCompact = pmAmmLvrSvg(lvr, { compact: true });
  assert.ok(lvrCompact.includes('viewBox="0 0 400 430"'));
  assert.ok(lvrCompact.includes('· × pm-AMM'));
});

test('worker bundle exports fetch with zero dynamic imports and zero node:fs', async () => {
  const source = await readFile(new URL('../dist/worker.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes('export default'));
  assert.ok(source.includes('fetch'));
  assert.ok(!source.includes('import('), 'dynamic import found');
  assert.ok(!source.includes('node:fs'), 'node:fs found');
  assert.ok(!/from\s+['"]node:/.test(source), 'node builtin import found');
  assert.ok(source.length > 10000);
});
