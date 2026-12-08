# DELTAFORECAST

**Event-Risk Hedge Engine & Paradigm `pm-AMM` Liquidity Simulator for Solana Perpetuals.**

Entry for the Solana Foundation **Perps and Prediction Markets** hackathon.

![Perps risk desk](docs/screenshots/01-perps-risk-desk.png)

## The problem

A Jupiter Perps trader who is long SOL at 10× is liquidated around a 9.9% adverse move. The catalyst that actually threatens that position — a Polymarket strike at −15% or a hawkish FOMC surprise — arrives *after* the liquidation rail. A stop-loss does not help when the wick gaps through it, and the hedge that would have paid out is not sized against the position's real liquidation geometry.

DELTAFORECAST makes that gap the product: it joins live Jupiter Perps position risk to live binary event markets, prices the hedge, and tells the trader the maximum leverage at which the hedge can still pay before liquidation.

## The wedge

1. **Position risk, not a chart.** Notional, open/close fees, hourly JLP borrow carry, exact 1% maintenance liquidation price, and distance-to-liquidation for SOL, BTC, and ETH perps.
2. **Event hedge with reachability.** A binary YES position bought at probability `p` pays `budget / p` if the catalyst resolves. The desk computes the payoff curve from −35% to +35%, the drawdown reduction at the trigger, and whether the trigger lands **before** the liquidation rail. If it does not, the UI states the maximum leverage that keeps the hedge reachable.
3. **Paradigm `pm-AMM` liquidity lab.** Exact Gaussian invariant reserves, dynamic `L(τ) = L₀√(τ/T)` liquidity, integrated trade impact for `$100–$25,000`, and normalized LVR across `p ∈ [5%, 95%]` compared with CPMM and LMSR at the same pool value.
4. **Non-custodial execution prep.** Live Jupiter Lite `USDC → SOL/BTC/ETH` quote and an optional unsigned transaction for Phantom/Solflare. No private key is ever requested, transmitted, or stored.

## Live data (zero API keys)

| Source | Endpoint | Used for |
|---|---|---|
| Jupiter Perps | `perps-api.jup.ag/v1/market-stats`, `/pool-info` | SOL/BTC/ETH mark, 24h change and volume, JLP long/short utilization and hourly borrow |
| Polymarket Gamma | `gamma-api.polymarket.com` | Crypto price strikes and Fed/macro catalysts |
| Solana Mainnet RPC | `solana-rpc.publicnode.com` | `getSlot` + `getAccountInfo` liveness for Jupiter Perps, JLP pool, Predict pm-AMM |
| Jupiter Lite Swap | `lite-api.jup.ag/swap/v1` | USDC collateral quote and unsigned swap assembly |

Outbound calls are capped at **5 concurrent requests** per wave and cached for 20 seconds. `?mode=demo` performs **zero sockets** and renders a byte-identical frozen snapshot (`src/lib/snapshot-data.mjs`).

## Mathematics

**Perp liquidation.** With collateral `C`, notional `N = C·ℓ`, maintenance margin `M = 1%·C`:

```
liq_long  = P·(1 − (C − M)/N) = P·(1 − 0.99/ℓ)
liq_short = P·(1 + 0.99/ℓ)
```

Fees are `0.06%` of notional at open and close; carry is `hourlyBorrowRate · 24 · holdDays · N`. A hedge at trigger `t` is reachable only when `|t| < 0.99/ℓ`, i.e. `ℓ < 0.99/|t|`.

**Binary event hedge.** Buying `B` dollars of YES at probability `p` gives `B/p` shares, each settling at `$1`:

```
max_payout = B / p
net_gain   = B/p − B
```

**Paradigm static pm-AMM.** With `u = Φ⁻¹(p)`:

```
x(p) = L·(u·p + φ(u) − u)
y(p) = L·(u·p + φ(u))
invariant: (y − x)·Φ((y − x)/L) + L·φ((y − x)/L) − y = 0
```

The implementation verifies the invariant residual to `< 1e-9` across `p = 5%…95%` and confirms the marginal price `Φ((y − x)/L) = p`.

**Dynamic pm-AMM.** `L(τ) = L₀·√(τ/T)` keeps expected LVR constant through expiry. Static pm-AMM LVR is exactly `1/(2τ)` of pool value at every price; CPMM and LMSR are evaluated from their value functions and normalized to that rate. At the tails, CPMM LVR is roughly `1.85×` and LMSR roughly `1.23×` the pm-AMM rate over `p ∈ [5%, 95%]`.

## Quickstart

```bash
npm test        # build dist/worker.mjs + 28 unit, integration and bundle tests
npm start       # http://127.0.0.1:8787/?mode=live (or ?mode=demo)
npm run capture # refresh fixtures/snapshot.json and src/lib/snapshot-data.mjs
npm run verify  # headless Chromium: 1440×900 + 390×844, screenshots, interaction checks
npm run verify:live # literal live Jupiter / Polymarket / Solana RPC numbers
```

No dependencies, no API keys, no build toolchain. `npm test` builds `dist/worker.mjs` with a zero-dependency static ESM bundler and fails if the bundle contains any dynamic `import()`, `node:fs`, or bare specifier.

## Routes

| Route | Description |
|---|---|
| `GET /` | Single-screen risk desk, cleanly scrollable; `?mode=live` (default) or `?mode=demo` |
| `GET /video` | Walkthrough player for the `v1.0.0` release asset |
| `GET /api/health` | Service identity, mode, upstream list, zero-key confirmation |
| `GET /api/desk` | Markets, catalysts, verified programs, defaults, pm-AMM ladder |
| `GET /api/simulate` | Position, hedge payoff series, reachability, pm-AMM impact/LVR, inline SVGs |
| `GET /api/pmamm` | Standalone pm-AMM vs CPMM vs LMSR impact and LVR profile |
| `POST /api/plan` | Unsigned Jupiter collateral quote/transaction; never touches a private key |
| `GET /embed/payoff.svg` | Standalone payoff SVG |
| `GET /embed/pmamm.svg` | Standalone impact SVG |

`GET /api/simulate` accepts `market`, `side`, `collateral`, `leverage`, `holdDays`, `hedgeBudgetPct`, `eventProb`, `eventTriggerPct`, `p`, `L`, `tradeUsd`, `tauDays`, `totalDays`.

## Verification

- `npm test`: **28/28 pass** (math, charts, HTTP routes, demo determinism, worker bundle).
- `npm run verify:live` (2026-12-08T05:06:30Z): slot **478,867,583**; SOL **$59.5953** (−3.39%, $114.95M 24h), BTC **$47,198.72** (−0.47%, $71.60M), ETH **$1,442.14** (−2.65%, $13.73M); JLP long utilization **7.38% / 16.47% / 6.46%**, short **50.21%**; Jupiter Perps `PERPHj…2QJu` and Predict pm-AMM `GV1FM…N16y` executable, JLP pool `5BUwF…VKsq` owned by the perps program.
- `npm run verify`: 1440×900 and 390×844, **0 console errors, 0 page errors, 0 failed requests, 0px horizontal overflow**, and interaction checks for BTC/SOL switching, leverage 6×→20× (warning) →6× (reachable), catalyst selection, unsigned plan, and the pm-AMM τ slider.
- `npm run verify:live`: confirms all three Jupiter Perps markets, live Polymarket crypto/macro catalysts, and all three Solana Mainnet accounts are live.

Screenshots: [`01-perps-risk-desk.png`](docs/screenshots/01-perps-risk-desk.png) · [`02-event-hedge-payoff.png`](docs/screenshots/02-event-hedge-payoff.png) · [`03-pmamm-lvr-lab.png`](docs/screenshots/03-pmamm-lvr-lab.png) · [`04-mobile-risk-desk.png`](docs/screenshots/04-mobile-risk-desk.png)

## Architecture

```
src/worker.mjs      Cloudflare Workers entry (export default { fetch })
src/server.mjs      local Node HTTP dev server
src/app.mjs         routes, validation, analysis assembly
src/lib/perps.mjs   pure perp + binary hedge math
src/lib/pmamm.mjs   normal CDF/quantile, exact reserves, impact, LVR
src/lib/charts.mjs  deterministic inline SVG charts
src/lib/feeds.mjs   live/demo sources, curation, unsigned plan
src/lib/render.mjs  server-rendered desk, video page, 404
scripts/            capture, static bundler, UI + live verification
```

Non-custodial analytics only. MIT licensed.
