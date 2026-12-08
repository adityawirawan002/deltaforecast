import { computePerpPosition, computeEventHedge } from './lib/perps.mjs';
import { payoffCurveSvg } from './lib/charts.mjs';
import { clamp, round } from './lib/util.mjs';
import { buildPmamm, demoDesk, deskJson, loadDesk, planRoute, rankEvents } from './lib/feeds.mjs';
import {
  renderDesk,
  renderEmbedImpact,
  renderEmbedPayoff,
  renderNotFound,
  renderVideo,
} from './lib/render.mjs';

const DEMO_PRICES = Object.freeze({ SOL: 59.27131596, BTC: 46915.44, ETH: 1436.65 });
const MARKETS = ['SOL', 'BTC', 'ETH'];
const SIDES = ['long', 'short'];
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
};
const SVG_HEADERS = {
  'content-type': 'image/svg+xml; charset=utf-8',
  'cache-control': 'public, max-age=60',
  'access-control-allow-origin': '*',
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...extra },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-cache',
    },
  });
}

function svg(body) {
  return new Response(body, { status: 200, headers: SVG_HEADERS });
}

function modeOf(url) {
  return url.searchParams.get('mode') === 'live' ? 'live' : 'demo';
}

function readNumber(params, key, fallback, details, label, min, max) {
  const raw = params.get(key);
  if (raw === null || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    details.push(`${label} must be a number between ${min} and ${max}`);
    return fallback;
  }
  return value;
}

function parseSimulation(params, desk) {
  const details = [];
  const mode = modeOf(new URL(`https://x.test/?${params.toString()}`));
  const market = (params.get('market') || desk.defaults.position.market || 'SOL').toUpperCase();
  if (!MARKETS.includes(market)) details.push(`market must be one of ${MARKETS.join(', ')}`);
  const side = (params.get('side') || desk.defaults.position.side || 'long').toLowerCase();
  if (!SIDES.includes(side)) details.push('side must be long or short');
  const collateralUsd = readNumber(params, 'collateral', desk.defaults.position.collateralUsd, details, 'collateral', 10, 5_000_000);
  const leverage = readNumber(params, 'leverage', desk.defaults.position.leverage, details, 'leverage', 1, 50);
  const holdDays = readNumber(params, 'holdDays', desk.defaults.position.holdDays, details, 'holdDays', 0, 365);
  const hedgeBudgetPct = readNumber(params, 'hedgeBudgetPct', desk.defaults.position.hedgeBudgetPct, details, 'hedgeBudgetPct', 0, 100);
  const eventProb = readNumber(params, 'eventProb', desk.defaults.position.eventProb, details, 'eventProb', 0.001, 0.999);
  const eventTriggerPct = readNumber(params, 'eventTriggerPct', desk.defaults.position.eventTriggerPct, details, 'eventTriggerPct', -35, 35);
  const p = readNumber(params, 'p', desk.defaults.pmamm.p, details, 'p', 0.01, 0.99);
  const L = readNumber(params, 'L', desk.defaults.pmamm.L, details, 'L', 100, 10_000_000);
  const tradeUsd = readNumber(params, 'tradeUsd', desk.defaults.pmamm.tradeUsd, details, 'tradeUsd', 100, 25_000);
  const tauDays = readNumber(params, 'tauDays', desk.defaults.pmamm.tauDays, details, 'tauDays', 0.01, 365);
  const totalDays = readNumber(params, 'totalDays', desk.defaults.pmamm.totalDays, details, 'totalDays', 0.01, 365);
  if (tauDays > totalDays) details.push('tauDays cannot exceed totalDays');

  return {
    details,
    mode,
    params: {
      mode,
      market,
      side,
      collateral: collateralUsd,
      leverage,
      holdDays,
      hedgeBudgetPct,
      eventProb,
      eventTriggerPct,
      p,
      L,
      tradeUsd,
      tauDays,
      totalDays,
    },
  };
}

function safePosition(position) {
  return {
    price: position.price,
    side: position.side,
    collateralUsd: position.collateralUsd,
    leverage: position.leverage,
    holdDays: position.holdDays,
    notionalUsd: position.notionalUsd,
    sizeBase: position.sizeBase,
    openFeePct: position.openFeePct,
    hourlyBorrowRatePct: position.hourlyBorrowRatePct,
    utilizationPct: position.utilizationPct,
    maintenanceMarginPct: position.maintenanceMarginPct,
    openFeeUsd: position.openFeeUsd,
    closeFeeUsd: position.closeFeeUsd,
    totalBorrowUsd: position.totalBorrowUsd,
    effectiveAprPct: position.effectiveAprPct,
    maintenanceUsd: position.maintenanceUsd,
    liqPrice: position.liqPrice,
    distToLiqPct: position.distToLiqPct,
  };
}

export function analyzeDesk(desk, p) {
  const market = desk.markets.find((m) => m.symbol === p.market) || desk.markets[0];
  const pool = market.pool;
  const borrowPct = p.side === 'long' ? pool.longBorrowRatePercent : pool.shortBorrowRatePercent;
  const utilizationPct = p.side === 'long' ? pool.longUtilizationPercent : pool.shortUtilizationPercent;
  const position = computePerpPosition({
    price: market.price,
    side: p.side,
    collateralUsd: p.collateral ?? p.collateralUsd,
    leverage: p.leverage,
    holdDays: p.holdDays,
    openFeePct: pool.openFeePercent,
    hourlyBorrowRatePct: borrowPct,
    utilizationPct,
    maintenanceMarginPct: 1,
  });
  const hedgeBudgetUsd = ((p.collateral ?? p.collateralUsd) * p.hedgeBudgetPct) / 100;
  const hedge = computeEventHedge({
    position,
    eventProb: p.eventProb,
    triggerSpotPct: p.eventTriggerPct,
    hedgeBudgetUsd,
  });
  const pmamm = buildPmamm(p);
  // Bind the catalyst that belongs to this market; a BTC strike is not the
  // hedge for a SOL position unless the trader explicitly picks it.
  const selected = desk.events.find((e) => e.id === p.marketId)
    || desk.events.find((e) => e.market === p.market)
    || desk.events[0]
    || null;
  // Does the catalyst strike land before the liquidation rail? For a long,
  // the hedge only rescues the position if the trigger is inside the liq
  // distance. maxLeverage = 0.99 / |trigger| because liqMove = 0.99/leverage.
  const adverseTriggerPct = p.side === 'long' ? Math.abs(Math.min(p.eventTriggerPct, 0)) : Math.abs(Math.max(p.eventTriggerPct, 0));
  const hedgeReachable = adverseTriggerPct > 0 && adverseTriggerPct < position.distToLiqPct;
  const maxLeverageForHedge = adverseTriggerPct > 0 ? Math.floor((0.99 / (adverseTriggerPct / 100)) * 10) / 10 : null;
  const hedgeGapPct = adverseTriggerPct - position.distToLiqPct;
  const payoffSvg = payoffCurveSvg(hedge.payoffSeries, {
    liqPct: -position.distToLiqPct,
    triggerPct: p.eventTriggerPct,
  });
  const payoffSvgCompact = payoffCurveSvg(hedge.payoffSeries, {
    liqPct: -position.distToLiqPct,
    triggerPct: p.eventTriggerPct,
    compact: true,
  });

  const kpis = {
    notionalUsd: round(position.notionalUsd, 2),
    liquidationPrice: round(position.liqPrice, 4),
    liquidationBufferPct: round(position.distToLiqPct, 2),
    borrowAprPct: round(position.effectiveAprPct, 2),
    carryUsd: round(position.totalBorrowUsd, 2),
    openCloseFeesUsd: round(position.openFeeUsd + position.closeFeeUsd, 2),
    hedgeBudgetUsd: round(hedge.budgetUsd, 2),
    hedgeMaxPayoutUsd: round(hedge.maxPayoutUsd, 2),
    drawdownAtTriggerUnhedged: round(hedge.drawdownAtTriggerUnhedged, 2),
    drawdownAtTriggerHedged: round(hedge.drawdownAtTriggerHedged, 2),
    drawdownCutPct: round(hedge.protectionPct, 2),
    protectionPct: round(hedge.protectionPct, 2),
    pmAmmImpactBps: round(pmamm.selected.pmAmmBps, 2),
    cpmmImpactBps: round(pmamm.selected.cpmmBps, 2),
    lmsrImpactBps: round(pmamm.selected.lmsrBps, 2),
    hedgeReachable,
    maxLeverageForHedge,
    hedgeGapPct: round(hedgeGapPct, 2),
    adverseTriggerPct: round(adverseTriggerPct, 2),
  };

  return {
    mode: desk.mode,
    source: desk.source,
    source_health: desk.source_health,
    capturedAt: desk.capturedAt,
    slot: desk.slot,
    params: {
      ...p,
      notionalUsd: round(position.notionalUsd, 2),
      hedgeBudgetUsd: round(hedgeBudgetUsd, 2),
    },
    market,
    selectedEvent: selected,
    events: desk.events,
    position: safePosition(position),
    hedge: {
      eventProb: hedge.eventProb,
      triggerSpotPct: hedge.triggerSpotPct,
      budgetUsd: hedge.budgetUsd,
      contractsBought: hedge.contractsBought,
      maxPayoutUsd: hedge.maxPayoutUsd,
      netHedgeGainUsd: hedge.netHedgeGainUsd,
      hedgeCostPctOfCollateral: hedge.hedgeCostPctOfCollateral,
      payoffSeries: hedge.payoffSeries,
      drawdownAtTriggerUnhedged: hedge.drawdownAtTriggerUnhedged,
      drawdownAtTriggerHedged: hedge.drawdownAtTriggerHedged,
      protectionPct: hedge.protectionPct,
      payoffBasis: hedge.payoffBasis,
      isDownEvent: hedge.isDownEvent,
    },
    pmamm: {
      params: pmamm.params,
      impact: pmamm.impact,
      lvr: pmamm.lvr,
      poolValueUsd: pmamm.poolValueUsd,
      dynamicL: pmamm.dynamicL,
      selected: pmamm.selected,
      note: pmamm.note,
    },
    charts: {
      payoffSvg,
      payoffSvgCompact,
      impactSvg: pmamm.charts.impactSvg,
      impactSvgCompact: pmamm.charts.impactSvgCompact,
      lvrSvg: pmamm.charts.lvrSvg,
      lvrSvgCompact: pmamm.charts.lvrSvgCompact,
    },
    reachability: {
      hedgeReachable,
      maxLeverageForHedge,
      hedgeGapPct: round(hedgeGapPct, 2),
      adverseTriggerPct: round(adverseTriggerPct, 2),
      liquidationDistancePct: round(position.distToLiqPct, 2),
    },
    kpis,
    privateKeys: false,
  };
}

function defaultsFromDesk(desk) {
  return {
    ...desk.defaults.position,
    ...desk.defaults.pmamm,
    // The UI has a single catalyst selector; bind it to the desk's default.
    eventProb: desk.events.find((e) => e.id === desk.defaults.position.marketId)?.probability
      ?? desk.defaults.position.eventProb,
    eventTriggerPct: desk.events.find((e) => e.id === desk.defaults.position.marketId)?.triggerPct
      ?? desk.defaults.position.eventTriggerPct,
    marketId: desk.defaults.position.marketId,
  };
}

function simulationFromRequest(params, desk) {
  const parsed = parseSimulation(params, desk);
  if (parsed.details.length) {
    return { error: json({ error: 'invalid_parameters', details: parsed.details }, 400) };
  }
  return { body: analyzeDesk(desk, parsed.params) };
}

async function parseJsonBody(request) {
  const text = await request.text();
  if (!text) return { value: {} };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { error: json({ error: 'invalid_json', details: ['request body must be valid JSON'] }, 400) };
  }
}

function planPayloadFromBody(body, url, desk) {
  const details = [];
  const market = String(body.market || desk.defaults.position.market || 'SOL').toUpperCase();
  if (!MARKETS.includes(market)) details.push(`market must be one of ${MARKETS.join(', ')}`);
  const side = String(body.side || 'long').toLowerCase();
  if (!SIDES.includes(side)) details.push('side must be long or short');
  const collateralUsd = Number(body.collateralUsd ?? 2500);
  if (!Number.isFinite(collateralUsd) || collateralUsd < 10 || collateralUsd > 5_000_000) details.push('collateralUsd must be between 10 and 5000000');
  const hedgeBudgetUsd = Number(body.hedgeBudgetUsd ?? 300);
  if (!Number.isFinite(hedgeBudgetUsd) || hedgeBudgetUsd < 0 || hedgeBudgetUsd > 5_000_000) details.push('hedgeBudgetUsd must be non-negative');
  const walletPubkey = typeof body.walletPubkey === 'string' ? body.walletPubkey.trim() : '';
  if (walletPubkey && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(walletPubkey)) details.push('walletPubkey must be a base58 Solana public key');
  return { details, market, side, collateralUsd, hedgeBudgetUsd, walletPubkey, mode: modeOf(url) };
}

function planFromRequest(body, url, desk) {
  const parsed = planPayloadFromBody(body, url, desk);
  if (parsed.details.length) return json({ error: 'invalid_parameters', details: parsed.details }, 400);
  return planRoute(parsed).then((result) => json(result));
}

export async function handleRequest(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET,POST,OPTIONS',
        'access-control-allow-headers': 'content-type',
      },
    });
  }

  if (path === '/favicon.ico') {
    return new Response(null, { status: 204, headers: { 'cache-control': 'public, max-age=86400' } });
  }

  if (path === '/api/health') {
    const mode = modeOf(url);
    return json({
      ok: true,
      service: 'deltaforecast',
      privateKeys: false,
      version: '1.0.0',
      mode,
      time: new Date().toISOString(),
      upstreams: ['jupiter-perps', 'polymarket-gamma', 'solana-mainnet-rpc', 'jupiter-lite-swap'],
      apiKeysRequired: 0,
    });
  }

  if (path === '/api/markets') {
    const desk = await loadDesk({ mode: modeOf(url) });
    return json({ source: desk.source, markets: desk.markets, events: desk.events, source_health: desk.source_health });
  }

  if (path === '/api/desk') {
    const desk = await loadDesk({ mode: modeOf(url) });
    return json(deskJson(desk));
  }

  if (path === '/api/analyze' || path === '/api/simulate') {
    const desk = await loadDesk({ mode: modeOf(url) });
    if (path === '/api/analyze' && request.method === 'POST') {
      const parsed = await parseJsonBody(request);
      if (parsed.error) return parsed.error;
      const merged = new URLSearchParams();
      for (const [key, value] of Object.entries(parsed.value || {})) {
        if (value !== undefined && value !== null) merged.set(key, String(value));
      }
      for (const [key, value] of url.searchParams) merged.set(key, value);
      const result = simulationFromRequest(merged, desk);
      return result.error || json(result.body);
    }
    const result = simulationFromRequest(url.searchParams, desk);
    return result.error || json(result.body);
  }

  if (path === '/api/pmamm') {
    const desk = await loadDesk({ mode: modeOf(url) });
    const parsed = parseSimulation(url.searchParams, desk);
    if (parsed.details.length) return json({ error: 'invalid_parameters', details: parsed.details }, 400);
    const pmamm = buildPmamm(parsed.params);
    return json({
      mode: desk.mode,
      source: desk.source,
      params: pmamm.params,
      impact: pmamm.impact,
      lvr: pmamm.lvr,
      selected: pmamm.selected,
      poolValueUsd: pmamm.poolValueUsd,
      dynamicL: pmamm.dynamicL,
      note: pmamm.note,
      charts: pmamm.charts,
    });
  }

  if (path === '/api/plan') {
    if (request.method !== 'POST') return json({ error: 'method_not_allowed', details: ['POST required'] }, 405);
    const desk = await loadDesk({ mode: modeOf(url) });
    const parsed = await parseJsonBody(request);
    if (parsed.error) return parsed.error;
    return planFromRequest(parsed.value, url, desk);
  }

  if (path === '/embed/payoff.svg') {
    const desk = await loadDesk({ mode: modeOf(url) });
    const result = simulationFromRequest(url.searchParams, desk);
    if (result.error) return svg(payoffCurveSvg([], {}));
    return svg(result.body.charts.payoffSvg);
  }

  if (path === '/embed/pmamm.svg') {
    const desk = await loadDesk({ mode: modeOf(url) });
    const parsed = parseSimulation(url.searchParams, desk);
    if (parsed.details.length) return svg(buildPmamm(defaultsFromDesk(desk)).charts.impactSvg);
    return svg(buildPmamm(parsed.params).charts.impactSvg);
  }

  if (path === '/video') return html(renderVideo());

  if (path === '/' || path === '/index.html') {
    const mode = modeOf(url);
    const desk = await loadDesk({ mode });
    const params = defaultsFromDesk(desk);
    const analysis = analyzeDesk(desk, params);
    return html(renderDesk({ desk, analysis, mode, origin: url.origin }));
  }

  return html(renderNotFound(path), 404);
}

export { renderEmbedImpact, renderEmbedPayoff };
