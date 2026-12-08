#!/usr/bin/env node
/**
 * Captures a frozen, zero-key snapshot from Jupiter Perps, Polymarket Gamma and
 * Solana Mainnet RPC. Writes fixtures/snapshot.json and src/lib/snapshot-data.mjs.
 *
 * The generated module contains no fetch, no FS access and no dynamic imports,
 * so dist/worker.mjs bundles cleanly for Cloudflare Workers.
 *
 * Usage:
 *   node scripts/capture-fixtures.mjs                  # live capture
 *   node scripts/capture-fixtures.mjs --from fixtures/snapshot.json
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RPC = 'https://solana-rpc.publicnode.com';
const JUP = 'https://perps-api.jup.ag/v1';
const GAMMA = 'https://gamma-api.polymarket.com';
const SWAP = 'https://lite-api.jup.ag/swap/v1';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const MARKETS = {
  SOL: { name: 'Solana', mint: 'So11111111111111111111111111111111111111112', decimals: 9 },
  BTC: { name: 'Bitcoin', mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh', decimals: 8 },
  ETH: { name: 'Ethereum', mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', decimals: 8 },
};

const PROGRAMS = [
  { label: 'Jupiter Perps Program', address: 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu' },
  { label: 'Jupiter JLP Pool', address: '5BUwFW4nRbftYTDMbgxykoFWqWHPzahFSNAaaaJtVKsq' },
  { label: 'Predict pm-AMM Program', address: 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y' },
];

const PRIORITY = [
  'Will Bitcoin dip to $40,000 by December 31, 2026?',
  'Will Solana dip to $50 by December 31, 2026?',
  'Will Ethereum dip to $1,000 by December 31, 2026?',
  'Will the Fed increase interest rates by 25 bps after the December 2026 meeting?',
  'Will Bitcoin dip to $35,000 by December 31, 2026?',
  'Will the Fed decrease interest rates by 25 bps after the December 2026 meeting?',
];

async function getJson(url, init = {}, attempts = 4) {
  let last;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      last = error;
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
  throw last;
}

async function rpc(method, params) {
  return getJson(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

const num = (v, fallback = 0) => {
  const n = Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
};

function classify(question) {
  if (/\bfed\b|fomc|interest rate|rate hike|rate cut/i.test(question)) return 'MACRO';
  if (/\bbitcoin\b|\bbtc\b/i.test(question)) return 'BTC';
  if (/\bsolana\b|\bsol\b/i.test(question)) return 'SOL';
  if (/\bethereum\b|\beth\b/i.test(question)) return 'ETH';
  return null;
}

function parseTarget(question) {
  const m = String(question).match(/\$([\d,]+(?:\.\d+)?)/);
  return m ? Number(m[1].replaceAll(',', '')) : null;
}

async function capture() {
  const capturedAt = new Date().toISOString();
  const symbols = Object.keys(MARKETS);

  // Wave 1: 3 stats (concurrency 3).
  const stats = await Promise.all(symbols.map((s) => getJson(`${JUP}/market-stats?mint=${MARKETS[s].mint}`)));
  // Wave 2: 3 pool-info (concurrency 3).
  const pools = await Promise.all(symbols.map((s) => getJson(`${JUP}/pool-info?mint=${MARKETS[s].mint}`)));

  const jupiter = {};
  symbols.forEach((symbol, i) => {
    jupiter[symbol] = {
      symbol,
      name: MARKETS[symbol].name,
      mint: MARKETS[symbol].mint,
      swapMint: MARKETS[symbol].mint,
      decimals: MARKETS[symbol].decimals,
      stats: {
        price: num(stats[i].price),
        priceChange24H: num(stats[i].priceChange24H),
        priceHigh24H: num(stats[i].priceHigh24H),
        priceLow24H: num(stats[i].priceLow24H),
        volume24H: num(stats[i].volume),
      },
      pool: {
        longAvailableLiquidity: num(pools[i].longAvailableLiquidity),
        shortAvailableLiquidity: num(pools[i].shortAvailableLiquidity),
        longBorrowRatePercent: num(pools[i].longBorrowRatePercent),
        shortBorrowRatePercent: num(pools[i].shortBorrowRatePercent),
        longUtilizationPercent: num(pools[i].longUtilizationPercent),
        shortUtilizationPercent: num(pools[i].shortUtilizationPercent),
        openFeePercent: num(pools[i].openFeePercent),
        maxPriceImpactFeePercent: num(pools[i].maxPriceImpactFeePercent),
      },
    };
  });

  // Wave 3: 4 Polymarket searches + Solana slot (5 calls).
  const [btcSearch, solSearch, ethSearch, fedSearch, slotRes] = await Promise.all([
    getJson(`${GAMMA}/public-search?q=bitcoin&limit_per_type=20&events_status=active`),
    getJson(`${GAMMA}/public-search?q=solana&limit_per_type=20&events_status=active`),
    getJson(`${GAMMA}/public-search?q=ethereum&limit_per_type=20&events_status=active`),
    getJson(`${GAMMA}/public-search?q=Fed%20decision&limit_per_type=10&events_status=active`),
    rpc('getSlot', []),
  ]);
  // Wave 4: 3 program accounts (concurrency 3).
  const accounts = await Promise.all(
    PROGRAMS.map((p) => rpc('getAccountInfo', [p.address, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }])),
  );

  const chain = {
    rpc: RPC,
    slot: slotRes.result,
    programs: PROGRAMS.map((p, i) => {
      const value = accounts[i]?.result?.value;
      return {
        label: p.label,
        address: p.address,
        exists: Boolean(value),
        executable: Boolean(value?.executable),
        owner: value?.owner ?? null,
        lamports: value?.lamports ?? 0,
        space: value?.space ?? 0,
      };
    }),
  };

  const all = new Map();
  for (const search of [btcSearch, solSearch, ethSearch, fedSearch]) {
    for (const event of search.events || []) {
      for (const market of event.markets || []) all.set(market.question, market);
    }
  }

  const picked = [];
  const seen = new Set();
  const add = (market) => {
    if (!market) return;
    const question = market.question || '';
    if (seen.has(question)) return;
    const kind = classify(question);
    if (!kind) return;
    const probability = num(JSON.parse(market.outcomePrices || '[]')[0], NaN);
    if (!(probability > 0 && probability < 1)) return;
    const volume = num(market.volume24hr);
    if (volume < 1000) return;
    const target = parseTarget(question);
    if (kind !== 'MACRO' && (!(target > 0) || !/dip|below|less than|under/i.test(question))) return;
    const spot = kind === 'MACRO' ? null : jupiter[kind].stats.price;
    const triggerPct = spot ? Number((((target / spot) - 1) * 100).toFixed(2)) : -9;
    seen.add(question);
    picked.push({
      id: String(market.id),
      slug: market.slug,
      question,
      market: kind,
      kind: kind === 'MACRO' ? 'macro' : 'price',
      targetPrice: target,
      spotPrice: spot,
      triggerPct,
      probability,
      volume24h: volume,
      endDate: market.endDate,
    });
  };

  for (const q of PRIORITY) add(all.get(q));
  for (const market of all.values()) {
    if (picked.length >= 8) break;
    add(market);
  }
  const events = picked.slice(0, 8);

  const quote = await getJson(
    `${SWAP}/quote?inputMint=${USDC}&outputMint=${MARKETS.SOL.mint}&amount=2500000000&slippageBps=50&swapMode=ExactIn`,
  );
  const swapQuote = {
    inputMint: quote.inputMint,
    outputMint: quote.outputMint,
    inAmount: quote.inAmount,
    outAmount: quote.outAmount,
    slippageBps: quote.slippageBps,
    priceImpactPct: quote.priceImpactPct,
    swapUsdValue: quote.swapUsdValue,
    contextSlot: quote.contextSlot,
    routePlan: (quote.routePlan || []).map((r) => ({
      label: r.swapInfo?.label ?? 'Route',
      percent: r.percent ?? null,
      inputMint: r.swapInfo?.inputMint,
      outputMint: r.swapInfo?.outputMint,
      inAmount: r.swapInfo?.inAmount,
      outAmount: r.swapInfo?.outAmount,
    })),
  };

  return {
    capturedAt,
    provenance: { jupiter: JUP, polymarket: GAMMA, solana: RPC, swap: SWAP },
    jupiter,
    polymarket: events,
    chain,
    swapQuote,
  };
}

async function emit(snapshot) {
  const module = `// AUTO-GENERATED by scripts/capture-fixtures.mjs at ${snapshot.capturedAt}.
// Frozen snapshot for deterministic demo mode and zero-FS Cloudflare Workers.
// Re-capture with: npm run capture
const DATA = ${JSON.stringify(snapshot, null, 2)};

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

export const SNAPSHOT = deepFreeze(DATA);
export default SNAPSHOT;
`;
  await mkdir(resolve(ROOT, 'fixtures'), { recursive: true });
  await mkdir(resolve(ROOT, 'src/lib'), { recursive: true });
  await writeFile(resolve(ROOT, 'fixtures/snapshot.json'), `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  await writeFile(resolve(ROOT, 'src/lib/snapshot-data.mjs'), module, 'utf8');
}

const fromIdx = process.argv.indexOf('--from');
if (fromIdx !== -1) {
  const file = process.argv[fromIdx + 1] || 'fixtures/snapshot.json';
  const snapshot = JSON.parse(await readFile(resolve(ROOT, file), 'utf8'));
  await emit(snapshot);
  console.log(`snapshot module regenerated from ${file} (${snapshot.polymarket.length} catalysts)`);
} else {
  const snapshot = await capture();
  await emit(snapshot);
  console.log(JSON.stringify({
    capturedAt: snapshot.capturedAt,
    prices: Object.fromEntries(Object.entries(snapshot.jupiter).map(([k, v]) => [k, v.stats.price])),
    slot: snapshot.chain.slot,
    programs: snapshot.chain.programs.map((p) => `${p.label}:${p.exists ? 'live' : 'missing'}`),
    catalysts: snapshot.polymarket.map((e) => `${e.market} ${e.probability} @ ${e.triggerPct}%`),
    route: snapshot.swapQuote.routePlan.map((r) => `${r.label} ${r.percent}%`),
  }, null, 2));
}
