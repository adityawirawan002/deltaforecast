import { clamp, escapeXml } from './util.mjs';

const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const INK = '#E2E8F0';
const MUTED = '#94A3B8';
const GRID = '#1E293B';
const CANVAS = '#0B0F17';
const COBALT = '#38bdf8';
const EMERALD = '#34d399';
const CRIMSON = '#f43f5e';
const AMBER = '#f59e0b';
const ORANGE = '#fb923c';

function frame(title, legend, width = 760, height = 320) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}">`,
    `<rect width="${width}" height="${height}" fill="${CANVAS}"/>`,
    `<rect x="0" y="0" width="${width}" height="46" fill="#0F172A"/>`,
    `<line x1="0" y1="46" x2="${width}" y2="46" stroke="${GRID}" stroke-width="1"/>`,
    `<text x="24" y="21" fill="${INK}" font-family="${FONT}" font-size="12" font-weight="700" letter-spacing="1.2">${escapeXml(title)}</text>`,
    ...legend,
  ].join('');
}

function legendItem(x, color, label, dashed = false, y = 20) {
  return [
    `<line x1="${x}" y1="${y}" x2="${x + 22}" y2="${y}" stroke="${color}" stroke-width="2.5"${dashed ? ' stroke-dasharray="5 4"' : ''}/>`,
    `<text x="${x + 29}" y="${y + 4}" fill="${MUTED}" font-family="${FONT}" font-size="10.5">${escapeXml(label)}</text>`,
  ].join('');
}

function axes({ x0, x1, y0, y1, yTicks, yFmt, xTicks, xFmt, xLabel, yLabel, xScale, yScale, compact = false }) {
  const fs = compact ? 12.5 : 9.5;
  const yLabelX = compact ? 15 : 15;
  const xLabelY = compact ? y1 + 42 : 312;
  const out = [];
  for (const tick of yTicks) {
    const y = yScale ? yScale(tick) : (y1 - ((tick - yTicks[0]) / (yTicks[yTicks.length - 1] - yTicks[0] || 1)) * (y1 - y0));
    out.push(`<line x1="${x0}" y1="${y.toFixed(2)}" x2="${x1}" y2="${y.toFixed(2)}" stroke="${GRID}" stroke-width="1"/>`);
    out.push(`<text x="${x0 - 7}" y="${(y + fs * 0.35).toFixed(2)}" fill="${MUTED}" font-family="${FONT}" font-size="${fs}" text-anchor="end">${escapeXml(yFmt(tick))}</text>`);
  }
  for (const tick of xTicks) {
    const x = xScale ? xScale(tick) : (x0 + ((tick - xTicks[0]) / (xTicks[xTicks.length - 1] - xTicks[0] || 1)) * (x1 - x0));
    out.push(`<line x1="${x.toFixed(2)}" y1="${y1}" x2="${x.toFixed(2)}" y2="${y1 + 5}" stroke="${GRID}" stroke-width="1"/>`);
    out.push(`<text x="${x.toFixed(2)}" y="${(y1 + (compact ? 20 : 18)).toFixed(2)}" fill="${MUTED}" font-family="${FONT}" font-size="${fs}" text-anchor="middle">${escapeXml(xFmt(tick))}</text>`);
  }
  out.push(`<text x="${(x0 + x1) / 2}" y="${xLabelY}" fill="${MUTED}" font-family="${FONT}" font-size="${compact ? 12.5 : 10}" text-anchor="middle">${escapeXml(xLabel)}</text>`);
  if (yLabel) out.push(`<text x="${yLabelX}" y="${(y0 + y1) / 2}" fill="${MUTED}" font-family="${FONT}" font-size="${compact ? 12.5 : 10}" text-anchor="middle" transform="rotate(-90 ${yLabelX} ${(y0 + y1) / 2})">${escapeXml(yLabel)}</text>`);
  return out.join('');
}

function pathFor(points, xScale, yScale) {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${xScale(point.x).toFixed(2)},${yScale(point.y).toFixed(2)}`)
    .join(' ');
}

export function payoffCurveSvg(series, { liqPct = -9.9, triggerPct = -14, compact = false } = {}) {
  const W = compact ? 400 : 760;
  const H = compact ? 430 : 320;
  const x0 = compact ? 100 : 68;
  const x1 = compact ? 372 : 728;
  const y0 = compact ? 142 : 80;
  const y1 = compact ? 372 : 268;
  const fs = compact ? 13 : 9.5;
  const values = series.flatMap((row) => [row.unhedgedPnl, row.hedgedPnl, 0]);
  let min = Math.min(...values);
  let max = Math.max(...values);
  const pad = Math.max(1, (max - min) * 0.12);
  min -= pad;
  max += pad;
  const xScale = (move) => x0 + ((move + 35) / 70) * (x1 - x0);
  const yScale = (value) => y1 - ((value - min) / (max - min || 1)) * (y1 - y0);
  const yTicks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const xTicks = [-35, -25, -15, -5, 5, 15, 25, 35];
  const unhedged = series.map((row) => ({ x: row.movePct, y: row.unhedgedPnl }));
  const hedged = series.map((row) => ({ x: row.movePct, y: row.hedgedPnl }));

  const annotationY = Math.abs(liqPct - triggerPct) < 7 ? [59, 71] : [63, 63];

  const liqX = clamp(xScale(liqPct), x0 + 2, x1 - 2);
  const triggerX = clamp(xScale(triggerPct), x0 + 2, x1 - 2);

  return [
    frame(compact ? 'PERP + EVENT HEDGE PAYOFF · USD' : 'PERP + EVENT HEDGE PAYOFF', compact
      ? [
          legendItem(24, ORANGE, 'Unhedged', false, 46),
          legendItem(130, EMERALD, 'Hedged', false, 46),
          legendItem(222, CRIMSON, 'Risk rails', true, 46),
        ]
      : [
          legendItem(360, ORANGE, 'Unhedged'),
          legendItem(500, EMERALD, 'Hedged'),
          legendItem(620, CRIMSON, 'Risk rails', true),
        ], W, H),
    axes({
      x0, x1, y0, y1,
      yTicks,
      yFmt: (v) => (Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${Math.round(v)}`),
      xTicks,
      xFmt: (v) => `${v > 0 ? '+' : ''}${v}%`,
      xLabel: 'Spot move from entry',
      yLabel: compact ? '' : 'Gross perp PnL (USD)',
      xScale,
      yScale,
      compact,
    }),
    `<line x1="${x0}" y1="${yScale(0).toFixed(2)}" x2="${x1}" y2="${yScale(0).toFixed(2)}" stroke="#334155" stroke-width="1.2"/>`,
    `<path d="${pathFor(unhedged, xScale, yScale)}" fill="none" stroke="${ORANGE}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<path d="${pathFor(hedged, xScale, yScale)}" fill="none" stroke="${EMERALD}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<line x1="${liqX.toFixed(2)}" y1="${y0}" x2="${liqX.toFixed(2)}" y2="${y1}" stroke="${CRIMSON}" stroke-width="1.4" stroke-dasharray="5 5"/>`,
    `<line x1="${triggerX.toFixed(2)}" y1="${y0}" x2="${triggerX.toFixed(2)}" y2="${y1}" stroke="${AMBER}" stroke-width="1.2" stroke-dasharray="2 5"/>`,
    ...(compact
      ? (() => {
          const liqLabel = `Liq ${liqPct.toFixed(1)}%`;
          const trigLabel = `Trigger ${triggerPct.toFixed(1)}%`;
          const lw = liqLabel.length * fs * 0.58 + 10;
          const tw = trigLabel.length * fs * 0.58 + 10;
          const lx = Math.min(Math.max(x0, liqX - lw / 2), x1 - lw);
          const tx = Math.min(Math.max(x0, triggerX - tw / 2), x1 - tw);
          return [
            `<rect x="${lx.toFixed(2)}" y="${y0 + 4}" width="${lw.toFixed(2)}" height="18" rx="2" fill="${CANVAS}"/>`,
            `<rect x="${tx.toFixed(2)}" y="${y0 + 24}" width="${tw.toFixed(2)}" height="18" rx="2" fill="${CANVAS}"/>`,
            `<text x="${(lx + 5).toFixed(2)}" y="${y0 + 17}" fill="${CRIMSON}" font-family="${FONT}" font-size="${fs}">${liqLabel}</text>`,
            `<text x="${(tx + 5).toFixed(2)}" y="${y0 + 37}" fill="${AMBER}" font-family="${FONT}" font-size="${fs}">${trigLabel}</text>`,
          ];
        })()
      : [
          `<text x="${liqX.toFixed(2)}" y="${annotationY[0]}" fill="${CRIMSON}" font-family="${FONT}" font-size="${fs}" text-anchor="middle">Liq ${liqPct.toFixed(1)}%</text>`,
          `<text x="${triggerX.toFixed(2)}" y="${annotationY[1]}" fill="${AMBER}" font-family="${FONT}" font-size="${fs}" text-anchor="middle">Trigger ${triggerPct.toFixed(1)}%</text>`,
        ]),
    `<circle cx="${xScale(0).toFixed(2)}" cy="${yScale(0).toFixed(2)}" r="3.2" fill="${COBALT}"/>`,
    '</svg>',
  ].join('');
}

export function pmAmmImpactSvg(rows, { compact = false } = {}) {
  const W = compact ? 400 : 760;
  const H = compact ? 430 : 320;
  const x0 = compact ? 100 : 68;
  const x1 = compact ? 372 : 728;
  const y0 = compact ? 110 : 80;
  const y1 = compact ? 372 : 268;
  const maxBps = Math.max(1, ...rows.map((r) => Math.max(r.pmAmmBps, r.cpmmBps, r.lmsrBps)));
  const yMax = maxBps * 1.12;
  const xScale = (size) => x0 + (Math.log10(size) - 2) / (Math.log10(25000) - 2) * (x1 - x0);
  const yScale = (bps) => y1 - (bps / yMax) * (y1 - y0);
  const yTicks = Array.from({ length: 5 }, (_, i) => (yMax * i) / 4);
  const xTicks = [100, 500, 2500, 10000, 25000];
  const pm = rows.map((r) => ({ x: r.tradeUsd, y: r.pmAmmBps }));
  const cp = rows.map((r) => ({ x: r.tradeUsd, y: r.cpmmBps }));
  const lm = rows.map((r) => ({ x: r.tradeUsd, y: r.lmsrBps }));

  return [
    frame(compact ? 'DYNAMIC pm-AMM IMPACT · BPS' : 'DYNAMIC pm-AMM IMPACT', compact
      ? [
          legendItem(24, COBALT, 'pm-AMM', false, 46),
          legendItem(126, CRIMSON, 'CPMM', false, 46),
          legendItem(210, AMBER, 'LMSR', false, 46),
        ]
      : [
          legendItem(360, COBALT, 'Dynamic pm-AMM'),
          legendItem(520, CRIMSON, 'CPMM'),
          legendItem(620, AMBER, 'LMSR'),
        ], W, H),
    axes({
      x0, x1, y0, y1,
      yTicks,
      yFmt: (v) => `${Math.round(v)}`,
      xTicks,
      xFmt: (v) => (v >= 1000 ? `${v / 1000}k` : `${v}`),
      xLabel: 'Trade size (USDC, log scale)',
      yLabel: compact ? '' : 'Price impact (bps)',
      xScale,
      yScale,
      compact,
    }),
    `<path d="${pathFor(pm, xScale, yScale)}" fill="none" stroke="${COBALT}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<path d="${pathFor(cp, xScale, yScale)}" fill="none" stroke="${CRIMSON}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<path d="${pathFor(lm, xScale, yScale)}" fill="none" stroke="${AMBER}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    ...rows.map((row) => `<circle cx="${xScale(row.tradeUsd).toFixed(2)}" cy="${yScale(row.pmAmmBps).toFixed(2)}" r="3" fill="${COBALT}"/>`),
    '</svg>',
  ].join('');
}

export function pmAmmLvrSvg(rows, { compact = false } = {}) {
  const W = compact ? 400 : 760;
  const H = compact ? 430 : 320;
  const x0 = compact ? 100 : 68;
  const x1 = compact ? 372 : 728;
  const y0 = compact ? 110 : 80;
  const y1 = compact ? 372 : 268;
  const normalizedMax = Math.max(1, ...rows.map((r) => Math.max(r.pmAmmNorm, r.cpmmNorm, r.lmsrNorm)));
  const yMaxLog = Math.log10(normalizedMax + 1) * 1.08;
  const xScale = (p) => x0 + ((p - 0.05) / 0.9) * (x1 - x0);
  const yScale = (value) => y1 - (Math.log10(value + 1) / yMaxLog) * (y1 - y0);
  const yTicks = [1, 10, 100, 1000].filter((v) => v <= normalizedMax * 1.2);
  if (yTicks.length < 3) yTicks.push(normalizedMax);
  const xTicks = [0.05, 0.2, 0.4, 0.6, 0.8, 0.95];
  const pm = rows.map((r) => ({ x: r.p, y: r.pmAmmNorm }));
  const cp = rows.map((r) => ({ x: r.p, y: r.cpmmNorm }));
  const lm = rows.map((r) => ({ x: r.p, y: r.lmsrNorm }));

  return [
    frame(compact ? 'LVR / POOL VALUE · × pm-AMM' : 'LVR / POOL VALUE', compact
      ? [
          legendItem(24, COBALT, 'pm-AMM', false, 46),
          legendItem(126, CRIMSON, 'CPMM', false, 46),
          legendItem(210, AMBER, 'LMSR', false, 46),
        ]
      : [
          legendItem(360, COBALT, 'Uniform pm-AMM'),
          legendItem(520, CRIMSON, 'CPMM'),
          legendItem(620, AMBER, 'LMSR'),
        ], W, H),
    axes({
      x0, x1, y0, y1,
      yTicks,
      yFmt: (v) => (v >= 1000 ? `${v / 1000}k` : `${v}`),
      xTicks,
      xFmt: (v) => `${Math.round(v * 100)}%`,
      xLabel: 'Implied probability p',
      yLabel: compact ? '' : 'Normalized LVR (log)',
      xScale,
      yScale,
      compact,
    }),
    `<path d="${pathFor(pm, xScale, yScale)}" fill="none" stroke="${COBALT}" stroke-width="3" stroke-linecap="round"/>`,
    `<path d="${pathFor(cp, xScale, yScale)}" fill="none" stroke="${CRIMSON}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<path d="${pathFor(lm, xScale, yScale)}" fill="none" stroke="${AMBER}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<text x="${x1 - 4}" y="${y0 + (compact ? 18 : 14)}" fill="${MUTED}" font-family="${FONT}" font-size="${compact ? 12 : 9.5}" text-anchor="end">1.0x = pm-AMM uniform rate</text>`,
    '</svg>',
  ].join('');
}
