#!/usr/bin/env node
/**
 * Live verification against the real, zero-key upstreams:
 *  - Jupiter Perps market-stats + pool-info for SOL/BTC/ETH
 *  - Polymarket Gamma crypto/macro catalysts
 *  - Solana Mainnet getSlot + getAccountInfo for all three programs
 *
 * Prints the literal observed numbers and exits non-zero if anything is not live.
 */
import { loadDesk, clearFeedCache } from '../src/lib/feeds.mjs';

clearFeedCache();
const started = Date.now();
const desk = await loadDesk({ mode: 'live' });
const elapsed = Date.now() - started;

const failures = [];
if (desk.source !== 'live') failures.push(`source=${desk.source} (expected live)`);
if (!(desk.slot > 0)) failures.push('missing Solana slot');
for (const symbol of ['SOL', 'BTC', 'ETH']) {
  const m = desk.markets.find((x) => x.symbol === symbol);
  if (!m) { failures.push(`missing ${symbol} market`); continue; }
  if (!(m.price > 0)) failures.push(`${symbol} price not positive`);
  if (!(m.pool.openFeePercent > 0)) failures.push(`${symbol} open fee missing`);
  if (!(m.volume24h > 0)) failures.push(`${symbol} volume missing`);
}
if (desk.events.length < 4) failures.push(`only ${desk.events.length} catalysts`);
for (const p of desk.chain.programs) {
  if (!p.exists) failures.push(`${p.short} account missing`);
}
if (!desk.chain.programs.some((p) => p.executable)) failures.push('no executable program observed');

const report = {
  elapsedMs: elapsed,
  capturedAt: desk.capturedAt,
  source: desk.source,
  slot: desk.slot,
  markets: desk.markets.map((m) => ({
    symbol: m.symbol,
    price: m.price,
    change24hPct: m.change24h,
    volume24h: m.volume24h,
    longUtilizationPct: m.pool.longUtilizationPercent,
    shortUtilizationPct: m.pool.shortUtilizationPercent,
    longBorrowRatePct: m.pool.longBorrowRatePercent,
    shortBorrowRatePct: m.pool.shortBorrowRatePercent,
    openFeePct: m.pool.openFeePercent,
  })),
  programs: desk.chain.programs.map((p) => ({
    name: p.short,
    address: p.address,
    exists: p.exists,
    executable: p.executable,
    lamports: p.lamports,
    owner: p.owner,
    space: p.space,
  })),
  catalysts: desk.events.map((e) => ({
    market: e.market,
    probability: e.probability,
    triggerPct: e.triggerPct,
    volume24h: e.volume24h,
    question: e.question,
  })),
  failures,
};
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;
