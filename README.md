# DELTAFORECAST

**Event-Risk Hedge Engine & Paradigm `pm-AMM` Liquidity Simulator for Solana Perpetuals.**

Built for the official **Solana Foundation Perps and Prediction Markets Hackathon**.

- **Live Mainnet Desk (Zero API Keys Required):** https://deltaforecast.moni-craft.workers.dev/?mode=live
- **Walkthrough Video:** https://deltaforecast.moni-craft.workers.dev/video
- **Source Code:** https://github.com/adityawirawan002/deltaforecast
- **Embeddable SVGs:** [`/embed/payoff.svg`](https://deltaforecast.moni-craft.workers.dev/embed/payoff.svg) · [`/embed/pmamm.svg`](https://deltaforecast.moni-craft.workers.dev/embed/pmamm.svg)

---

## The Problem

Solana perpetuals traders on **Jupiter Perps** (`$200M+` daily volume across `SOL`, `BTC`, `ETH`) face two structural failure modes around discrete catalysts (FOMC rate decisions, BTC crash thresholds):

1. **Gap-through liquidations:** Continuous stop-losses slip or gap past maintenance rails during sudden event wicks, while JLP borrow carry compounds every hour.
2. **Broken binary AMM liquidity at the tails:** Constant-product AMMs (`x · y = k`) concentrate depth at `p = 50¢` and starve the `10¢–43¢` tail probabilities where crash hedges actually trade, while bleeding asymmetric Loss-Versus-Rebalancing (LVR).

## What DELTAFORECAST Does

DELTAFORECAST unifies **live Jupiter Perps position risk**, **live binary event catalysts**, **Paradigm's Gaussian `pm-AMM` invariant**, and **non-custodial Jupiter Swap collateral routing** into one zero-custody Solana trading desk:

1. **Live Jupiter Perps Tape (`SOL`, `BTC`, `ETH`)** — Real-time spot mark, 24h change & volume, JLP Long/Short utilization bars, and hourly borrow rates straight from `perps-api.jup.ag/v1`.
2. **Position Risk Engine + Event-Risk Hedge Matcher** — Computes exact notional, `1%` maintenance liquidation price, 7-day JLP borrow carry, and ranks active crypto/macro prediction markets (`gamma-api.polymarket.com`) by liquidation overlap. Renders a deterministic **Unhedged vs. Event-Hedged Payoff SVG** showing exact drawdown reduction at the catalyst trigger.
3. **Paradigm Static & Dynamic `pm-AMM` Liquidity Lab** — Solves the exact Paradigm Gaussian invariant:
   $$(y - x)\,\Phi\!\left(\frac{y - x}{L}\right) + L\,\phi\!\left(\frac{y - x}{L}\right) - y = 0$$
   with dynamic time-decay scaling $L(\tau) = L_0\sqrt{\tau / T}$, comparing integrated swap impact (bps) across `$100–$25,000` order sizes and normalized LP LVR (`1 / 2τ` uniform for `pm-AMM` vs. tail blow-up for `CPMM` and `LMSR`) at identical initial probability $p_0$ and pool dollar value.
4. **Non-Custodial Collateral & Hedge Prep (`POST /api/plan`)** — Quotes live `USDC → SOL/BTC/ETH` collateral routes via `lite-api.jup.ag/swap/v1/quote` and optionally assembles an **unsigned VersionedTransaction** via `/swap/v1/swap` when a Solana public key is provided. Private keys are never requested or stored.
5. **Live Solana Mainnet On-Chain Verification** — Verifies live mainnet slot and account state via Solana RPC (`getMultipleAccounts`) for:
   - **Jupiter Perps Program:** `PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu` (executable)
   - **Jupiter JLP Pool:** `5BUwFW4nRbftYTDMbgxykoFWqWHPzahFSNAaaaJtVKsq`
   - **Predict `pm-AMM` Program:** `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (executable)

---

## Screenshots

| Live Perps Tape & Hero | Event-Risk Payoff & Catalyst Matcher |
|---|---|
| ![Hero](docs/screenshots/01-desktop-hero.png) | ![Payoff](docs/screenshots/02-desktop-payoff.png) |

| Paradigm `pm-AMM` Impact & LVR Lab | Non-Custodial Collateral Route & On-Chain Proof |
|---|---|
| ![pm-AMM Lab](docs/screenshots/03-desktop-pmamm.png) | ![Collateral Plan](docs/screenshots/04-desktop-plan.png) |

---

## Quickstart & Verification (Zero Dependencies, Zero API Keys)

```bash
git clone https://github.com/adityawirawan002/deltaforecast.git
cd deltaforecast
npm test     # builds dist/worker.mjs and runs all 26 unit + integration + worker-bundle tests
npm start    # starts local server on http://127.0.0.1:8787 (?mode=live by default, ?mode=demo offline)
```

### HTTP API Endpoints

| Route | Description |
|---|---|
| `GET /` | Interactive trading desk (`?mode=live` default, `?mode=demo` deterministic offline snapshot) |
| `GET /api/health` | Service status, Solana slot, and runtime mode |
| `GET /api/desk` | Full Jupiter Perps markets, ranked event catalysts, Solana program proofs, and `pm-AMM` ladder |
| `GET /api/simulate` | Recomputes perp risk, event hedge payoff, `pm-AMM` curves, and inline SVGs |
| `GET /api/pmamm` | Standalone Paradigm `pm-AMM` vs `CPMM` vs `LMSR` impact & LVR profile |
| `POST /api/plan` | Non-custodial Jupiter Swap quote + optional unsigned versioned transaction |
| `GET /embed/payoff.svg` | Standalone embeddable Unhedged vs. Hedged Payoff SVG (`image/svg+xml`) |
| `GET /embed/pmamm.svg` | Standalone embeddable Dynamic `pm-AMM` Impact SVG (`image/svg+xml`) |
| `GET /video` | Captioned HD walkthrough demo page |

---

## License

MIT — see [LICENSE](LICENSE).
