/**
 * DELTAFORECAST — live/demo data layer.
 *
 * Live mode calls only permissionless, zero-key endpoints:
 *  - Jupiter Perps market-stats + pool-info
 *  - Polymarket Gamma search + markets
 *  - Solana Mainnet getSlot + getAccountInfo (dataSlice length 0)
 *  - Jupiter Lite quote/swap for unsigned collateral prep
 *
 * Concurrency never exceeds 5 per wave. Any failure falls back per source to
 * the frozen snapshot so the desk always renders. No filesystem, no dynamic
 * imports, no API keys.
 */
import { SNAPSHOT } from './snapshot-data.mjs';
import { compareAmmImpact, dynamicLiquidity, lvrProfile, pmAmmReserves } from './pmamm.mjs';
import { pmAmmImpactSvg, pmAmmLvrSvg } from './charts.mjs';

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const JUPITER_PERPS_PROGRAM = 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu';
export const JLP_POOL = '5BUwFW4nRbftYTDMbgxykoFWqWHPzahFSNAaaaJtVKsq';
export const PREDICT_PMAMM_PROGRAM = 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y';
export const PROGRAM_ADDRESSES = Object.freeze([
  { label: 'Jupiter Perps Program', short: 'JUP PERPS', address: JUPITER_PERPS_PROGRAM },
  { label: 'Jupiter JLP Pool', short: 'JLP POOL', address: JLP_POOL },
  { label: 'Predict pm-AMM Program', short: 'PREDICT pm-AMM', address: PREDICT_PMAMM_PROGRAM },
]);
export const JUPITER_MINTS = Object.freeze({
  SOL: 'So11111111111111111111111111111111111111112',
  BTC: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
  ETH: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
});
export const DEMO_PRICES = Object.freeze({ SOL: 59.27131596, BTC: 46915.44, ETH: 1436.65 });

const JUP = 'https://perps-api.jup.ag/v1';
const GAMMA = 'https://gamma-api.polymarket.com';
const RPC_LIST = ['https://solana.api.pocket.network', 'https://solana-rpc.publicnode.com'];
const RPC = RPC_LIST[0];
const SWAP = 'https://lite-api.jup.ag/swap/v1';
const CACHE_TTL_MS = 20_000;
const cache = new Map();

const num = (v, fallback = 0) => {
  const n = Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
};

function cacheGet(key) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (hit) cache.delete(key);
  return null;
}

function cacheSet(key, value) {
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
  return value;
}

export function clearFeedCache() {
  cache.clear();
}

/** Always call globalThis.fetch; never bind bare fetch to an object property. */
async function fetchJson(url, init = {}, timeoutMs = 9_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await globalThis.fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { accept: 'application/json', ...(init.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function rpc(method, params) {
  let lastErr;
  for (const endpoint of RPC_LIST) {
    try {
      const payload = await fetchJson(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
      return payload.result;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function marketFromSnapshot(symbol) {
  const raw = SNAPSHOT.jupiter[symbol];
  return {
    symbol,
    name: raw.name,
    mint: raw.mint,
    swapMint: raw.swapMint,
    price: raw.stats.price,
    change24h: raw.stats.priceChange24h ?? raw.stats.priceChange24H,
    high24h: raw.stats.high24h ?? raw.stats.priceHigh24H,
    low24h: raw.stats.low24h ?? raw.stats.priceLow24H,
    volume24h: raw.stats.volume24h ?? raw.stats.volume24H,
    pool: { ...raw.pool },
    source: 'snapshot',
  };
}

function marketFromLive(symbol, stats, pool) {
  const raw = SNAPSHOT.jupiter[symbol];
  return {
    symbol,
    name: raw.name,
    mint: raw.mint,
    swapMint: raw.swapMint,
    price: num(stats.price),
    change24h: num(stats.priceChange24H),
    high24h: num(stats.priceHigh24H),
    low24h: num(stats.priceLow24H),
    volume24h: num(stats.volume),
    pool: {
      longAvailableLiquidity: num(pool.longAvailableLiquidity),
      shortAvailableLiquidity: num(pool.shortAvailableLiquidity),
      longBorrowRatePercent: num(pool.longBorrowRatePercent),
      shortBorrowRatePercent: num(pool.shortBorrowRatePercent),
      longUtilizationPercent: num(pool.longUtilizationPercent),
      shortUtilizationPercent: num(pool.shortUtilizationPercent),
      openFeePercent: num(pool.openFeePercent),
      maxPriceImpactFeePercent: num(pool.maxPriceImpactFeePercent),
    },
    source: 'live',
  };
}

function enrichEvent(e, markets) {
  const asset = e.market;
  const spot = e.spotPrice ?? markets.find((m) => m.symbol === asset)?.price ?? null;
  const strike = e.targetPrice ?? null;
  const shockPct = e.triggerPct ?? (spot && strike ? Number((((strike / spot) - 1) * 100).toFixed(2)) : -10);
  const theme = asset === 'MACRO' ? 'MACRO' : `${asset} PRICE`;
  const marketKind = asset === 'MACRO' ? 'macro' : 'price';
  return {
    ...e,
    entryPrice: e.probability,
    kind: marketKind,
    strike,
    shockPct,
    theme,
    hedgeSide: 'YES',
    liquidationOverlap: Math.max(0, Math.min(100, Math.round(e.probability * 100))),
    oneDayPriceChange: e.oneDayPriceChange ?? 0,
  };
}

export function demoDesk() {
  const markets = ['SOL', 'BTC', 'ETH'].map(marketFromSnapshot);
  const events = SNAPSHOT.polymarket.map((e) => enrichEvent(e, markets));
  const preferred = events.find((e) => e.market === 'SOL' && e.probability >= 0.2 && e.probability <= 0.8)
    || events.find((e) => e.market === 'BTC' && e.probability >= 0.2 && e.probability <= 0.8)
    || events.find((e) => e.market !== 'MACRO')
    || events[0];
  const defaults = {
    position: {
      market: 'SOL',
      side: 'long',
      collateralUsd: 2500,
      leverage: 6,
      notionalUsd: 25000,
      holdDays: 7,
      hedgeBudgetPct: 12,
      eventProb: preferred?.probability ?? 0.43,
      eventTriggerPct: preferred?.triggerPct ?? -14,
      marketId: preferred?.id ?? '',
      notionalUsd: 25000,
    },
    pmamm: { p: 0.43, L: 100000, tradeUsd: 2500, tauDays: 7, totalDays: 30 },
  };
  return {
    mode: 'demo',
    source: 'demo',
    notice: `Frozen snapshot captured ${SNAPSHOT.capturedAt}. Live mode fetches Jupiter Perps, Polymarket Gamma and Solana Mainnet.`,
    capturedAt: SNAPSHOT.capturedAt,
    slot: SNAPSHOT.chain.slot,
    markets,
    events,
    chain: {
      ...SNAPSHOT.chain,
      programs: (SNAPSHOT.chain.programs || []).map((p, i) => ({ ...p, short: PROGRAM_ADDRESSES[i]?.short ?? p.label, label: PROGRAM_ADDRESSES[i]?.label ?? p.label })),
      source: 'snapshot',
    },
    defaults,
    provenance: {
      jupiter: 'https://perps-api.jup.ag/v1',
      polymarket: 'https://gamma-api.polymarket.com',
      solana: 'https://solana-rpc.publicnode.com',
      swap: 'https://lite-api.jup.ag/swap/v1',
    },
    source_health: { jupiter: 'snapshot', polymarket: 'snapshot', solana_rpc: 'snapshot' },
    liveSources: 0,
    totalSources: 4,
  };
}

function classify(question) {
  if (/\bfed\b|fomc|interest rate|rate hike|rate cut/i.test(question)) return 'MACRO';
  if (/\bbitcoin\b|\bbtc\b/i.test(question)) return 'BTC';
  if (/\bsolana\b|\bsol\b/i.test(question)) return 'SOL';
  if (/\bethereum\b|\beth\b/i.test(question)) return 'ETH';
  return null;
}

function parseStrike(question) {
  const m = String(question).match(/\$([\d,]+(?:\.\d+)?)/);
  return m ? Number(m[1].replaceAll(',', '')) : null;
}

function liveEvents(poly, markets) {
  const candidates = [];
  const seen = new Set();
  for (const m of poly) {
    const question = m.question || '';
    if (seen.has(question)) continue;
    const asset = classify(question);
    if (!asset) continue;
    const probability = num(JSON.parse(m.outcomePrices || '[]')[0], NaN);
    if (!(probability > 0 && probability < 1)) continue;
    const volume = num(m.volume24hr);
    if (volume < 1000) continue;
    const strike = parseStrike(question);
    if (asset !== 'MACRO' && (!(strike > 0) || !/dip|below|less than|under/i.test(question))) continue;
    const spot = asset === 'MACRO' ? null : markets.find((x) => x.symbol === asset)?.price ?? null;
    const shockPct = spot ? Number((((strike / spot) - 1) * 100).toFixed(2)) : -9;
    seen.add(question);
    candidates.push(enrichEvent({
      id: String(m.id),
      question,
      slug: m.slug,
      market: asset,
      targetPrice: strike,
      spotPrice: spot,
      triggerPct: shockPct,
      shockPct,
      strike,
      probability,
      entryPrice: probability,
      volume24h: volume,
      endDate: m.endDate,
      kind: asset === 'MACRO' ? 'macro' : 'price',
      oneDayPriceChange: num(m.oneDayPriceChange),
    }, markets));
  }
  return candidates;
}

function curateLive(events) {
  const actionable = (e) => e.probability >= 0.02 && e.probability <= 0.85;
  const pick = (asset, limit) => events
    .filter((e) => e.market === asset)
    .sort((a, b) => Number(actionable(b)) - Number(actionable(a)) || b.volume24h - a.volume24h)
    .slice(0, limit);
  const selected = [
    ...pick('SOL', 2),
    ...pick('BTC', 2),
    ...pick('ETH', 2),
    ...pick('MACRO', 2),
  ];
  return selected.length ? selected : events.slice(0, 8);
}

/**
 * Live desk. Waves never exceed 5 concurrent calls:
 *  1. three Jupiter stats + Solana slot + headline Gamma tape (5)
 *  2. three Jupiter pool-info (3)
 *  3. three Polymarket per-asset searches (3)
 *  4. three Solana program accounts (3)
 * Any failure falls back to the frozen snapshot so the desk always renders.
 */
export async function loadDesk({ mode = 'live' } = {}) {
  const normalized = String(mode).toLowerCase() === 'demo' ? 'demo' : 'live';
  const cacheKey = `desk:${normalized}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };
  if (normalized === 'demo') return cacheSet(cacheKey, { ...demoDesk(), cached: false });

  try {
    const [solStats, btcStats, ethStats, slot, poly] = await Promise.all([
      fetchJson(`${JUP}/market-stats?mint=${JUPITER_MINTS.SOL}`),
      fetchJson(`${JUP}/market-stats?mint=${JUPITER_MINTS.BTC}`),
      fetchJson(`${JUP}/market-stats?mint=${JUPITER_MINTS.ETH}`),
      rpc('getSlot', []),
      fetchJson(`${GAMMA}/markets?active=true&closed=false&limit=100&order=volume24hr&ascending=false`),
    ]);
    const [solPool, btcPool, ethPool] = await Promise.all([
      fetchJson(`${JUP}/pool-info?mint=${JUPITER_MINTS.SOL}`),
      fetchJson(`${JUP}/pool-info?mint=${JUPITER_MINTS.BTC}`),
      fetchJson(`${JUP}/pool-info?mint=${JUPITER_MINTS.ETH}`),
    ]);
    const searches = await Promise.all([
      fetchJson(`${GAMMA}/public-search?q=bitcoin&limit_per_type=20&events_status=active`),
      fetchJson(`${GAMMA}/public-search?q=solana&limit_per_type=20&events_status=active`),
      fetchJson(`${GAMMA}/public-search?q=ethereum&limit_per_type=20&events_status=active`),
    ]);
    const accounts = await Promise.all(
      PROGRAM_ADDRESSES.map((p) =>
        rpc('getAccountInfo', [p.address, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }]),
      ),
    );

    const markets = [
      marketFromLive('SOL', solStats, solPool),
      marketFromLive('BTC', btcStats, btcPool),
      marketFromLive('ETH', ethStats, ethPool),
    ];
    const polyMarkets = Array.isArray(poly) ? [...poly] : [];
    for (const search of searches) {
      for (const event of search.events || []) {
        for (const market of event.markets || []) polyMarkets.push(market);
      }
    }
    const events = curateLive(liveEvents(polyMarkets, markets));
    const demo = demoDesk();
    const preferred = events.find((e) => e.market === 'SOL' && e.probability >= 0.02 && e.probability <= 0.85)
      || events.find((e) => e.market === 'BTC' && e.probability >= 0.02 && e.probability <= 0.85)
      || events[0];
    const body = {
      mode: 'live',
      source: 'live',
      notice: null,
      capturedAt: new Date().toISOString(),
      slot,
      markets,
      events,
      chain: {
        rpc: RPC,
        slot,
        source: 'live',
        programs: PROGRAM_ADDRESSES.map((p, i) => ({
          label: p.label,
          short: p.short,
          address: p.address,
          exists: Boolean(accounts[i]?.value),
          executable: Boolean(accounts[i]?.value?.executable),
          owner: accounts[i]?.value?.owner ?? null,
          lamports: accounts[i]?.value?.lamports ?? 0,
          space: accounts[i]?.value?.space ?? 0,
        })),
      },
      defaults: {
        ...demo.defaults,
        position: {
          ...demo.defaults.position,
          eventProb: preferred?.probability ?? demo.defaults.position.eventProb,
          eventTriggerPct: preferred?.triggerPct ?? demo.defaults.position.eventTriggerPct,
          marketId: preferred?.id ?? demo.defaults.position.marketId,
        },
      },
      provenance: {
        jupiter: JUP,
        polymarket: GAMMA,
        solana: RPC,
        swap: SWAP,
      },
      source_health: { jupiter: 'live', polymarket: 'live', solana_rpc: 'live' },
      liveSources: 4,
      totalSources: 4,
    };
    return cacheSet(cacheKey, { ...body, cached: false });
  } catch (error) {
    const demo = demoDesk();
    return {
      ...demo,
      mode: 'live',
      source: 'demo',
      notice: `Live upstream unavailable (${String(error?.message || error).slice(0, 160)}). Showing the frozen ${SNAPSHOT.capturedAt} snapshot.`,
      liveError: String(error?.message || error).slice(0, 180),
    };
  }
}

export function rankEvents(events, { side = 'long', triggerPct = null } = {}) {
  return [...events]
    .map((e) => {
      const shock = triggerPct != null ? triggerPct : e.triggerPct;
      const isDown = shock < 0;
      const aligns = side === 'long' ? isDown : !isDown;
      return { ...e, aligns, distance: Math.abs(shock) };
    })
    .sort((a, b) => {
      const aActionable = a.probability >= 0.05 && a.probability <= 0.80 ? 1 : 0;
      const bActionable = b.probability >= 0.05 && b.probability <= 0.80 ? 1 : 0;
      return bActionable - aActionable || Number(b.aligns) - Number(a.aligns) || b.volume24h - a.volume24h;
    });
}

export function buildPmamm({ p = 0.43, L = 2500000, tradeUsd = 2500, tauDays = 7, totalDays = 30 } = {}) {
  const rows = compareAmmImpact({ p, L, tradeUsd, tauDays, totalDays });
  const lvr = lvrProfile({ L, tauDays, totalDays });
  const dynamicL = dynamicLiquidity(L, tauDays, totalDays);
  const reserves = pmAmmReserves(p, dynamicL);
  const selected = rows.reduce((best, row) => (Math.abs(row.tradeUsd - tradeUsd) < Math.abs(best.tradeUsd - tradeUsd) ? row : best), rows[0]);
  return {
    params: { p, L, tradeUsd, tauDays, totalDays, dynamicL },
    reserves,
    impact: rows,
    lvr,
    selected,
    poolValueUsd: reserves.valueUsd,
    dynamicL,
    note: 'Static pm-AMM has uniform LVR of 1/(2τ) in pool value; dynamic liquidity L(τ)=L₀√(τ/T) keeps expected LVR constant through expiry.',
    charts: {
      impactSvg: pmAmmImpactSvg(rows),
      impactSvgCompact: pmAmmImpactSvg(rows, { compact: true }),
      lvrSvg: pmAmmLvrSvg(lvr),
      lvrSvgCompact: pmAmmLvrSvg(lvr, { compact: true }),
    },
  };
}

export function deskJson(desk) {
  return {
    mode: desk.mode,
    source: desk.source,
    notice: desk.notice ?? null,
    capturedAt: desk.capturedAt,
    slot: desk.slot,
    markets: desk.markets,
    events: desk.events,
    chain: desk.chain,
    defaults: desk.defaults,
    pmamm: buildPmamm(desk.defaults.pmamm),
    provenance: desk.provenance,
    source_health: desk.source_health,
    privateKeys: false,
  };
}

export const BASE58_PUBKEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidWalletPubkey(value) {
  return typeof value === 'string' && BASE58_PUBKEY.test(value);
}

export async function planRoute({ market = 'SOL', side = 'long', collateralUsd = 2500, hedgeBudgetUsd = 300, walletPubkey = null, mode = 'demo' } = {}) {
  const symbol = String(market).toUpperCase();
  const ASSET_DECIMALS = { SOL: 9, BTC: 8, ETH: 8 };
  const outDecimals = ASSET_DECIMALS[symbol] ?? 9;
  if (!JUPITER_MINTS[symbol]) throw new Error('market must be SOL, BTC or ETH');
  const wallet = isValidWalletPubkey(walletPubkey) ? walletPubkey : null;
  const amount = Math.max(1, Math.round(collateralUsd * 1_000_000));
  if (String(mode).toLowerCase() === 'demo') {
    const q = SNAPSHOT.swapQuote;
    return {
      mode: 'demo',
      unsigned: true,
      requiresSignature: true,
      privateKeysRequested: false,
      walletPubkey: wallet,
      market: symbol,
      side,
      collateralUsd,
      hedgeBudgetUsd,
      quote: {
        inputMint: q.inputMint,
        outputMint: JUPITER_MINTS[symbol],
        inAmount: String(amount),
        outAmount: q.outAmount,
        slippageBps: q.slippageBps,
        priceImpactPct: q.priceImpactPct,
      },
      route: q.routePlan.map((r) => ({ ...r, step: r.label })),
      swapTransaction: null,
      note: 'Deterministic demo route from the frozen Jupiter quote. No transaction is built in demo mode.',
    };
  }

  const params = new URLSearchParams({
    inputMint: USDC_MINT,
    outputMint: JUPITER_MINTS[symbol],
    amount: String(amount),
    slippageBps: '50',
    swapMode: 'ExactIn',
  });
  const quote = await fetchJson(`${SWAP}/quote?${params.toString()}`);
  let swapTransaction = null;
  if (wallet) {
    try {
      const swap = await fetchJson(`${SWAP}/swap`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ quoteResponse: quote, userPublicKey: wallet, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true }),
      });
      swapTransaction = swap.swapTransaction || null;
    } catch {
      swapTransaction = null;
    }
  }
  return {
    mode: 'live',
    unsigned: true,
    requiresSignature: true,
    privateKeysRequested: false,
    walletPubkey: wallet,
    market: symbol,
    side,
    collateralUsd,
    hedgeBudgetUsd,
    source_health: { quote: { status: 'live' } },
    quote: {
      source: 'jupiter-lite-v1',
      inputMint: quote.inputMint,
      outputMint: quote.outputMint,
      inAmount: quote.inAmount,
      outAmount: quote.outAmount,
      outDecimals,
      outHuman: Number((Number(quote.outAmount) / Math.pow(10, outDecimals)).toFixed(6)),
      slippageBps: quote.slippageBps,
      priceImpactPct: quote.priceImpactPct,
      swapUsdValue: quote.swapUsdValue,
      contextSlot: quote.contextSlot,
      routePlan: quote.routePlan || [],
    },
    route: [
      { step: 1, label: `Swap ${collateralUsd.toLocaleString()} USDC → ${(Number(quote.outAmount) / Math.pow(10, outDecimals)).toFixed(4)} ${symbol}`, detail: `Jupiter Lite live route (${(quote.routePlan || []).map((r) => r.swapInfo?.label || 'AMM').join(' → ') || 'Direct'})`, status: 'live' },
      { step: 2, label: `Reserve ${hedgeBudgetUsd.toLocaleString()} USDC event hedge leg`, detail: 'Outcome shares priced on Paradigm pm-AMM curve', status: 'ready' },
      { step: 3, label: wallet ? 'Unsigned VersionedTransaction ready' : 'Sign locally in Solana wallet', detail: wallet ? `Prepared for ${wallet.slice(0, 6)}…${wallet.slice(-4)} · zero private keys` : 'Supply a Solana pubkey to assemble an unsigned tx', status: swapTransaction ? 'unsigned_ready' : 'unsigned' },
    ],
    swapTransaction,
    swapStatus: swapTransaction ? 'unsigned_ready' : wallet ? 'quote_only' : 'no_wallet',
    note: 'Live Jupiter quote. The unsigned transaction is assembled only when a wallet public key is supplied.',
  };
}

export const feeds = {
  loadDesk,
  demoDesk,
  deskJson,
  buildPmamm,
  rankEvents,
  planRoute,
  isValidWalletPubkey,
  clearFeedCache,
  PROGRAM_ADDRESSES,
  JUPITER_MINTS,
  USDC_MINT,
};

export default feeds;
