import { clamp } from './util.mjs';

/**
 * Paradigm pm-AMM, CPMM and LMSR analytics.
 *
 * A pm-AMM quotes a Gaussian score u with price p = Phi(u). Reserves satisfy
 * y - x = L*u, so the marginal price is Phi((y-x)/L) and the pool value is
 * V = L*phi(u). LVR is exactly 1/(2*tau) for every p: the defining property
 * that keeps market makers whole at probability extremes.
 */

const SQRT_2PI = Math.sqrt(2 * Math.PI);
const SQRT_2 = Math.SQRT2;
const SQRT_PI = Math.sqrt(Math.PI);

function erfSeries(x) {
  let sum = x;
  let term = x;
  for (let n = 1; n < 300; n += 1) {
    term *= (-x * x) / n;
    const add = term / (2 * n + 1);
    sum += add;
    if (Math.abs(add) < 1e-18 * Math.max(1, Math.abs(sum))) break;
  }
  return (2 / Math.sqrt(Math.PI)) * sum;
}

function erfcContinuedFraction(x) {
  const tiny = 1e-300;
  let f = x;
  let c = x;
  let d = 0;
  for (let n = 1; n <= 300; n += 1) {
    const a = n / 2;
    d = x + a * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = x + a / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = c * d;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / Math.sqrt(Math.PI) / f;
}

function erf(x) {
  if (x < 0) return -erf(-x);
  if (x < 1) return erfSeries(x);
  return 1 - erfcContinuedFraction(x);
}

export function stdNormPdf(z) {
  return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

export function stdNormCdf(z) {
  return 0.5 * (1 + erf(z / SQRT_2));
}

/**
 * Acklam's rational approximation with one Halley refinement.
 * Accurate well below 1e-12 on the open unit interval.
 */
export function stdNormInvCdf(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;

  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let x;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    x =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  const error = stdNormCdf(x) - p;
  const u = error * SQRT_2PI * Math.exp(0.5 * x * x);
  return x - u / (1 + 0.5 * x * u);
}

export function pmAmmReserves(p, L) {
  if (!(p > 0 && p < 1)) throw new Error('p must be between 0 and 1');
  if (!(L > 0)) throw new Error('L must be positive');
  const u = stdNormInvCdf(p);
  const phi = stdNormPdf(u);
  const x = L * (u * p + phi - u);
  const y = L * (u * p + phi);
  const score = y - x;
  const invariantResidual = score * stdNormCdf(score / L) + L * stdNormPdf(score / L) - y;
  return {
    p,
    L,
    u,
    phi,
    x,
    y,
    score,
    valueUsd: p * x + (1 - p) * y,
    invariantResidual,
  };
}

export function pmAmmMarginalPrice(x, y, L) {
  return stdNormCdf((y - x) / L);
}

export function dynamicLiquidity(L0, tauDays, totalDays) {
  if (!(L0 >= 0)) throw new Error('L0 must be >= 0');
  if (!(totalDays > 0)) throw new Error('totalDays must be positive');
  const tau = Math.max(0, tauDays);
  return L0 * Math.sqrt(Math.min(tau, totalDays) / totalDays);
}

const TRADE_SIZES = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];

function bisect(fn, target, lo0, hi) {
  let lo = lo0;
  const top = fn(hi);
  if (target >= top) return { x: hi, value: top, capped: true };
  for (let i = 0; i < 90; i += 1) {
    const mid = (lo + hi) / 2;
    if (fn(mid) < target) lo = mid;
    else hi = mid;
  }
  const x = (lo + hi) / 2;
  return { x, value: fn(x), capped: false };
}

// H(u) = integral of Phi = u*Phi(u) + phi(u). Cumulative USD cost of walking
// the score from u0 to u1 with share density L per unit score.
function pmAmmCostIntegral(u) {
  return u * stdNormCdf(u) + stdNormPdf(u);
}

function pmAmmTrade(p, L, targetCost) {
  const u0 = stdNormInvCdf(p);
  const h0 = pmAmmCostIntegral(u0);
  const costAt = (u1) => L * (pmAmmCostIntegral(u1) - h0);
  const res = bisect(costAt, targetCost, u0, 9);
  return { shares: L * (res.x - u0), cost: res.value, price: stdNormCdf(res.x), capped: res.capped };
}

function cpmmTrade(p, L, targetCost) {
  const l = L / (2 * Math.sqrt(p * (1 - p)));
  const rootK = l;
  const x0 = l * Math.sqrt((1 - p) / p);
  const costAt = (shares) =>
    rootK * (Math.atan(x0 / rootK) - Math.atan((x0 - shares) / rootK));
  const res = bisect(costAt, targetCost, 0, x0 * 0.999999);
  const x1 = x0 - res.x;
  const y1 = (rootK * rootK) / x1;
  return { shares: res.x, cost: res.value, price: y1 / (x1 + y1), capped: res.capped };
}

function lmsrTrade(p, L, targetCost) {
  const costAt = (shares) => L * Math.log(1 + p * (Math.exp(shares / L) - 1));
  const res = bisect(costAt, targetCost, 0, 40 * L);
  const e = Math.exp(res.x / L);
  return { shares: res.x, cost: res.value, price: (p * e) / (p * e + 1 - p), capped: res.capped };
}

/**
 * Like-for-like impact at identical initial probability and pool value.
 * Every leg integrates its own exact cost curve, so the ladder is not a
 * first-order Taylor approximation.
 */
export function compareAmmImpact({ p, L, tradeUsd, tauDays, totalDays }) {
  if (!(p > 0 && p < 1)) throw new Error('p must be between 0 and 1');
  if (!(L > 0)) throw new Error('L must be positive');
  if (!(tradeUsd > 0)) throw new Error('tradeUsd must be positive');

  const Ld = dynamicLiquidity(L, tauDays, totalDays);
  const pm = pmAmmReserves(p, Ld);
  const value = pm.valueUsd;
  const entropyBits = -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
  const lmsrL = value / entropyBits;
  const cpL = value / (2 * Math.sqrt(p * (1 - p)));

  return TRADE_SIZES.map((size) => {
    const a = pmAmmTrade(p, Ld, size);
    const b = cpmmTrade(p, cpL, size);
    const c = lmsrTrade(p, lmsrL, size);
    return {
      tradeUsd: size,
      pmAmmPrice: a.price,
      pmAmmBps: Math.max(0, (a.price / p - 1) * 10000),
      pmAmmCapped: a.capped,
      cpmmPrice: b.price,
      cpmmBps: Math.max(0, (b.price / p - 1) * 10000),
      cpmmCapped: b.capped,
      lmsrPrice: c.price,
      lmsrBps: Math.max(0, (c.price / p - 1) * 10000),
      lmsrCapped: c.capped,
      poolValueUsd: value,
      dynamicL: Ld,
    };
  });
}

/**
 * LVR as a fraction of pool value under Gaussian score dynamics.
 * pm-AMM is exactly 1/(2*tau) at every price; CPMM and LMSR are evaluated
 * from their value functions and normalized to the pm-AMM rate.
 */
export function lvrProfile({ L, tauDays, totalDays }) {
  if (!(L > 0)) throw new Error('L must be positive');
  if (!(tauDays > 0)) throw new Error('tauDays must be positive');
  if (!(totalDays > 0)) throw new Error('totalDays must be positive');
  const tau = Math.min(tauDays, totalDays);
  const rows = [];
  for (let i = 1; i <= 19; i += 1) {
    const p = i / 20;
    const u = stdNormInvCdf(p);
    const phi = stdNormPdf(u);
    const sigma2 = 1 / tau;
    const pmAmm = 1 / (2 * tau);
    const q = p * (1 - p);
    const cpmm = sigma2 / (8 * q * q);
    const entropyBits = -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
    const lmsr = sigma2 / (2 * Math.LN2 * q * entropyBits);
    rows.push({
      p,
      pmAmm,
      cpmm,
      lmsr,
      pmAmmNorm: 1,
      cpmmNorm: cpmm / pmAmm,
      lmsrNorm: lmsr / pmAmm,
    });
  }
  return rows;
}

export { TRADE_SIZES };
