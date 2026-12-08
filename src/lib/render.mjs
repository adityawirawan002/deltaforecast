import { escapeXml } from './util.mjs';

const DEMO_VIDEO = 'https://github.com/adityawirawan002/deltaforecast/releases/download/v1.0.0/deltaforecast-demo.webm';

const CSS = `
:root{
  --canvas:#0B0F17;--card:#111827;--card2:#0F1622;--line:#1E293B;--line2:#273449;
  --cobalt:#38BDF8;--emerald:#10B981;--crimson:#F43F5E;--amber:#F59E0B;
  --ink:#E5EDF7;--muted:#8FA3BC;--dim:#64748B;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  --sans:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--canvas);color:var(--ink);font-family:var(--sans);-webkit-font-smoothing:antialiased}
section{scroll-margin-top:76px}
.chartwrap{overflow:hidden}
.chartwrap svg{display:block;width:100%;height:auto;margin:0 auto}
.chartwrap.wide svg{max-width:760px}
.chartwrap.compact svg{max-width:400px}
.chartwrap.compact{display:none}
@media(max-width:640px){.chartwrap.wide{display:none}.chartwrap.compact{display:block}}
body{min-height:100vh;overflow-x:hidden}
a{color:inherit;text-decoration:none}
button,input,select{font:inherit}
.wrap{width:min(1380px,100% - 48px);margin:0 auto}
.mono{font-family:var(--mono);font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
.eyebrow{font-family:var(--mono);font-size:10.5px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted)}
.top{border-bottom:1px solid var(--line);background:rgba(11,15,23,.94);position:sticky;top:0;z-index:30;backdrop-filter:blur(10px)}
.topin{display:flex;align-items:center;gap:22px;height:64px}
.brand{display:flex;align-items:center;gap:10px;font-family:var(--mono);font-size:14px;letter-spacing:.16em;font-weight:700;white-space:nowrap}
.brandmark{width:24px;height:24px;border:1px solid var(--cobalt);display:grid;place-items:center;color:var(--cobalt);font-size:11px;box-shadow:inset 0 0 12px rgba(56,189,248,.18)}
.brand span{color:var(--cobalt)}
.nav{display:flex;gap:18px;font-size:12px;color:var(--muted);margin-left:8px}
.nav a:hover{color:var(--ink)}
.topright{margin-left:auto;display:flex;align-items:center;gap:10px}
.mode{display:flex;border:1px solid var(--line);background:#0D1420}
.mode a{padding:7px 11px;font-family:var(--mono);font-size:10.5px;letter-spacing:.08em;color:var(--muted)}
.mode a.on{background:var(--cobalt);color:#06121B;font-weight:700}
.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);padding:5px 8px;font-family:var(--mono);font-size:9.5px;letter-spacing:.08em;color:var(--muted);white-space:nowrap;background:#0D1420}
.dot{width:6px;height:6px;border-radius:50%;background:var(--emerald);box-shadow:0 0 8px rgba(16,185,129,.8)}
.dot.warn{background:var(--amber);box-shadow:0 0 8px rgba(245,158,11,.7)}
.hero{padding:38px 0 26px;border-bottom:1px solid var(--line)}
.herogrid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(280px,.6fr);gap:34px;align-items:end}
h1{font-size:clamp(30px,4.2vw,56px);line-height:1.02;letter-spacing:-.035em;margin:10px 0 14px;font-weight:650}
h1 em{font-style:normal;color:var(--cobalt)}
.lede{color:var(--muted);font-size:14.5px;line-height:1.65;max-width:660px;margin:0}
.lede b{color:var(--ink);font-weight:600}
.herostats{border-left:1px solid var(--line);padding-left:24px;display:grid;gap:13px}
.stat{display:flex;justify-content:space-between;gap:16px;font-size:11.5px;color:var(--muted)}
.stat b{color:var(--ink);font-family:var(--mono);font-size:12px;text-align:right}
.prov{display:flex;gap:8px;flex-wrap:wrap;margin-top:22px}
.okmark{color:var(--emerald);font-family:var(--mono);font-size:8px;letter-spacing:.08em;margin-left:4px}
.prov .chip{color:#BBD7E8;border-color:#1D3A4C;background:#0C1A23}
.prov .chip strong{color:var(--cobalt);font-weight:700}
section{padding:28px 0}
.secthead{display:flex;align-items:baseline;gap:14px;margin-bottom:14px;flex-wrap:wrap}
.secthead h2{font-size:17px;margin:0;letter-spacing:-.01em;font-weight:600}
.secthead .idx{font-family:var(--mono);font-size:10px;color:var(--cobalt);letter-spacing:.14em}
.secthead p{margin:0;color:var(--dim);font-size:11.5px}
.tape{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.market{color:var(--ink);text-align:left;font-family:inherit;background:var(--card);border:1px solid var(--line);padding:15px 16px;cursor:pointer;position:relative;transition:border-color .15s,background .15s;min-width:0}
.market:hover{border-color:#2E4A63;background:#121B29}
.market.active{border-color:var(--cobalt);box-shadow:inset 0 0 0 1px rgba(56,189,248,.25)}
.market .mtop{display:flex;justify-content:space-between;align-items:center;gap:8px}
.msym{font-family:var(--mono);font-size:12px;letter-spacing:.1em;font-weight:700}
.msym small{color:var(--dim);font-weight:400;letter-spacing:.02em;margin-left:6px;font-size:9.5px}
.mprice{color:var(--ink);font-family:var(--mono);font-size:25px;letter-spacing:-.02em;margin:11px 0 2px;font-variant-numeric:tabular-nums}
.mchg{font-family:var(--mono);font-size:11px}
.up{color:var(--emerald)}.down{color:var(--crimson)}
.mmeta{display:flex;justify-content:space-between;gap:8px;margin-top:11px;font-family:var(--mono);font-size:9.5px;color:var(--dim);border-top:1px solid var(--line);padding-top:9px}
.bars{margin-top:11px;display:grid;gap:7px}
.barrow{display:grid;grid-template-columns:34px minmax(0,1fr) 38px;align-items:center;gap:7px;font-family:var(--mono);font-size:9px;color:var(--dim)}
.track{height:4px;background:#1A2536;position:relative;overflow:hidden}
.fill{position:absolute;left:0;top:0;bottom:0}
.fill.long{background:var(--emerald)}
.fill.short{background:var(--crimson)}
.barrow b{text-align:right;color:var(--muted);font-weight:500}
.borrow{margin-top:9px;display:flex;justify-content:space-between;font-family:var(--mono);font-size:9.5px;color:var(--dim)}
.borrow b{color:var(--amber);font-weight:500}
.layout{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);gap:14px;align-items:start}
.panel{background:var(--card);border:1px solid var(--line);min-width:0}
.panelhd{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:11px 14px;border-bottom:1px solid var(--line);background:var(--card2)}
.panelhd h3{margin:0;font-size:11px;font-family:var(--mono);letter-spacing:.13em;text-transform:uppercase;color:#B9C9DA;font-weight:600}
.panelhd span{font-family:var(--mono);font-size:9px;color:var(--dim);letter-spacing:.06em}
.panelbd{padding:14px}
.form{display:grid;gap:11px}
.frow{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-width:0}
.field{display:grid;gap:5px;min-width:0}
.field label{font-family:var(--mono);font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}
.field input,.field select{width:100%;min-width:0;background:#0A101A;border:1px solid #223146;color:var(--ink);padding:8px 9px;font-family:var(--mono);font-size:12px;border-radius:0;outline:none;appearance:none}
.field select{background-image:linear-gradient(45deg,transparent 50%,#64748B 50%),linear-gradient(135deg,#64748B 50%,transparent 50%);background-position:calc(100% - 14px) 50%,calc(100% - 9px) 50%;background-size:5px 5px,5px 5px;background-repeat:no-repeat;padding-right:26px}
.field input:focus,.field select:focus{border-color:var(--cobalt);box-shadow:0 0 0 2px rgba(56,189,248,.12)}
.seg{display:grid;grid-template-columns:1fr 1fr;border:1px solid #223146}
.seg button{background:#0A101A;border:0;color:var(--muted);padding:8px;font-family:var(--mono);font-size:11px;cursor:pointer}
.seg button.on{background:#132638;color:var(--cobalt)}
.kpis{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--line);border:1px solid var(--line);margin-top:12px}
.kpi{background:#0D1521;padding:10px 11px;min-width:0}
.kpi .k{font-family:var(--mono);font-size:8.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi .v{font-family:var(--mono);font-size:17px;margin-top:4px;letter-spacing:-.02em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.kpi .v.good{color:var(--emerald)}.kpi .v.warn{color:var(--amber)}.kpi .v.bad{color:var(--crimson)}
.kpi .s{font-family:var(--mono);font-size:8.5px;color:var(--dim);margin-top:2px}
.chartbox{background:var(--card);border:1px solid var(--line);min-width:0}
.chartbox .panelhd{padding:9px 12px}
.chartwrap{padding:8px;min-width:0;overflow:hidden}
.chartwrap svg{display:block;width:100%;height:auto;max-width:100%}
.chartnote{padding:0 14px 12px;font-family:var(--mono);font-size:9px;color:var(--dim);line-height:1.6}
.stack{display:grid;gap:12px;min-width:0}
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--line);background:var(--card)}
table{width:100%;border-collapse:collapse;font-family:var(--mono);font-size:10.5px;font-variant-numeric:tabular-nums}
th{text-align:left;font-size:8.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim);font-weight:500;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap;background:var(--card2)}
td{padding:9px 10px;border-bottom:1px solid #172132;color:#C8D6E5;white-space:nowrap}
tr:last-child td{border-bottom:0}
tr.sel td{background:rgba(56,189,248,.07);color:#E8F6FF}
td.q{white-space:normal;min-width:230px;font-family:var(--sans);font-size:11px;line-height:1.35;color:#D7E3F0}
td.pos{color:var(--emerald)}td.neg{color:var(--crimson)}
.tag{display:inline-block;border:1px solid #2A3B52;padding:1px 5px;font-size:8.5px;letter-spacing:.06em;color:#A9BED3}
.tag.hot{border-color:#4A2A35;color:#FF8FA8;background:#1B1016}
.tag.yes{border-color:#164A3A;color:#5EE2B0;background:#0B1A16}
.lab{display:grid;grid-template-columns:minmax(240px,300px) minmax(0,1fr);gap:14px;align-items:start}
.labcharts{display:grid;gap:12px;min-width:0}
.note{border:1px solid #1D3A4C;background:linear-gradient(180deg,#0B1A23,#0A131C);padding:13px 15px;font-size:11.5px;line-height:1.65;color:#A9C3D6}
.note b{color:var(--cobalt)}
.note .k{font-family:var(--mono);font-size:9px;letter-spacing:.13em;text-transform:uppercase;color:var(--dim);display:block;margin-bottom:6px}
.reach{display:flex;gap:8px;align-items:flex-start;border:1px solid #223146;background:#0A101A;padding:9px 10px;margin-top:10px;font-size:10.5px;line-height:1.45;color:var(--muted)}
.reach .ic{font-family:var(--mono);font-size:12px;line-height:1.1;flex:0 0 auto}
.reach.bad{border-color:#4A2A35;background:#1B1016;color:#FFB4C2}
.reach.good{border-color:#164A3A;background:#0B1A16;color:#8FE9C7}
.reach b{font-family:var(--mono);letter-spacing:.03em}
.inline-plan-body{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 12px;align-items:center}
.inline-plan-copy{font-size:10.5px;line-height:1.5;color:var(--muted);grid-column:1/-1}
.inline-plan-copy b{color:var(--ink);font-family:var(--mono)}
.inline-plan-out{grid-column:1/-1;font-family:var(--mono);font-size:9.5px;line-height:1.5;color:#9FB4C9;border-top:1px solid #172132;padding-top:8px;overflow-wrap:anywhere}
.inline-plan-out.ok{color:var(--emerald)}
.inline-plan-out.bad{color:var(--crimson)}
.plan{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}
.wallet{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.wallet input{flex:1 1 200px;min-width:0;background:#0A101A;border:1px solid #223146;color:var(--ink);padding:9px 10px;font-family:var(--mono);font-size:11px}
.btn{border:1px solid var(--cobalt);background:var(--cobalt);color:#06121B;font-family:var(--mono);font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:10px 13px;cursor:pointer;white-space:nowrap}
.btn:hover{filter:brightness(1.08)}
.btn.ghost{background:transparent;color:var(--cobalt)}
.btn:disabled{opacity:.55;cursor:wait}
.routelist{display:grid;gap:8px;margin-top:12px}
.route{display:grid;grid-template-columns:22px minmax(0,1fr);gap:9px;padding:9px 0;border-top:1px solid #172132}
.route .n{width:20px;height:20px;border:1px solid #2A3B52;display:grid;place-items:center;font-family:var(--mono);font-size:9px;color:var(--cobalt)}
.route b{display:block;font-size:11.5px;font-weight:600;margin-bottom:2px}
.route span{display:block;font-size:10.5px;color:var(--muted);line-height:1.45}
.planout{border:1px solid var(--line);background:#0A101A;padding:12px;min-height:120px;font-family:var(--mono);font-size:10px;color:#9FB4C9;line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap;max-height:320px;overflow:auto}
.planout .ok{color:var(--emerald)}
.planout .warn{color:var(--amber)}
.planout .bad{color:var(--crimson)}
.foot{border-top:1px solid var(--line);margin-top:24px;padding:24px 0 34px;color:var(--dim);font-size:10.5px}
.footgrid{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:24px}
.foot b{color:#A9BED3;font-family:var(--mono);font-size:9px;letter-spacing:.12em;text-transform:uppercase;display:block;margin-bottom:7px}
.foot p{margin:0 0 6px;line-height:1.6}
.formula{font-family:var(--mono);font-size:10px;color:#8FB3C9;line-height:1.8}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.videopage{max-width:980px;margin:0 auto;padding:38px 24px}
.videopage video{width:100%;border:1px solid var(--line);background:#000}
.videopage h1{font-size:34px}
.err{min-height:70vh;display:grid;place-items:center;text-align:center;padding:40px 24px}
.err .code{font-family:var(--mono);font-size:88px;letter-spacing:-.06em;color:#1E293B;line-height:1}
@media(max-width:1040px){
  .layout,.lab{grid-template-columns:1fr}
  .herogrid{grid-template-columns:1fr}
  .herostats{border-left:0;border-top:1px solid var(--line);padding:16px 0 0;grid-template-columns:1fr 1fr;gap:10px}
}
@media(max-width:820px){
  .wrap{width:calc(100% - 28px)}
  .nav{display:none}
  .topin{gap:12px;height:58px}
  .topright{gap:6px}
  .mode a{padding:6px 8px;font-size:9.5px}
  .chip.hideSm{display:none}
  .tape{grid-template-columns:1fr}
  .plan{grid-template-columns:1fr}
  .footgrid{grid-template-columns:1fr;gap:18px}
  h1{font-size:clamp(28px,9vw,42px)}
  section{padding:22px 0}
  .hero{padding:26px 0 20px}
  .herostats{grid-template-columns:1fr}
}
@media(max-width:430px){
  .wrap{width:calc(100% - 22px)}
  .brand{font-size:11.5px;letter-spacing:.1em}
  .brandmark{width:21px;height:21px}
  .prov{gap:6px}
  .okmark{color:var(--emerald);font-family:var(--mono);font-size:8px;letter-spacing:.08em;margin-left:4px}
.prov .chip{font-size:8.5px;padding:4px 6px}
  .frow{grid-template-columns:1fr}
  .kpis{grid-template-columns:1fr 1fr}
  .kpi .v{font-size:15px}
  .panelbd{padding:11px}
  .mprice{font-size:23px}
  td.q{min-width:190px}
  .btn{padding:9px 10px;font-size:9.5px}
}
`;

function fmtUsd(value, digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(Math.abs(n) >= 10_000 ? 1 : 2)}k`;
  return `$${n.toFixed(digits)}`;
}

function fmtNum(value, digits = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtPct(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`;
}

function healthChip(health, label) {
  const raw = typeof health === 'string' ? health : (health && health.status ? health.status : 'fixture');
  const status = raw === 'snapshot' ? 'fixture' : raw;
  const cls = status === 'live' ? 'dot' : 'dot warn';
  const text = status === 'live' ? 'LIVE' : status === 'fixture' ? 'FIXTURE' : 'FALLBACK';
  return `<span class="chip"><i class="${cls}"></i>${escapeXml(label)} · ${text}</span>`;
}

function marketCard(m, active) {
  const up = m.change24h >= 0;
  const longU = Math.max(0, Math.min(100, m.pool.longUtilizationPercent));
  const shortU = Math.max(0, Math.min(100, m.pool.shortUtilizationPercent));
  const decimals = m.price >= 1000 ? 2 : 4;
  return `<button class="market${active ? ' active' : ''}" data-asset="${escapeXml(m.symbol)}" type="button">
    <div class="mtop"><span class="msym">${escapeXml(m.symbol)}<small>${m.symbol === 'SOL' ? 'SOL-PERP' : m.symbol === 'BTC' ? 'BTC-PERP' : 'ETH-PERP'}</small></span><span class="tag">JLP</span></div>
    <div class="mprice">$${fmtNum(m.price, decimals)}</div>
    <div class="mchg ${up ? 'up' : 'down'}">${fmtPct(m.change24h, 2)} <span style="color:var(--dim)">24h</span></div>
    <div class="bars">
      <div class="barrow"><span>LONG</span><span class="track"><i class="fill long" style="width:${longU.toFixed(1)}%"></i></span><b>${longU.toFixed(1)}%</b></div>
      <div class="barrow"><span>SHORT</span><span class="track"><i class="fill short" style="width:${shortU.toFixed(1)}%"></i></span><b>${shortU.toFixed(1)}%</b></div>
    </div>
    <div class="mmeta"><span>VOL ${fmtUsd(m.volume24h)}</span><span>${escapeXml(m.source === 'live' ? 'LIVE' : 'SNAP')}</span></div>
    <div class="borrow"><span>BORROW L ${m.pool.longBorrowRatePercent.toFixed(4)}%/h</span><b>S ${m.pool.shortBorrowRatePercent.toFixed(4)}%/h</b></div>
  </button>`;
}

function eventRows(events, selectedId) {
  return events
    .map((e, i) => {
      const p = Math.round(e.probability * 100);
      const chg = e.oneDayPriceChange;
      return `<tr class="${e.id === selectedId ? 'sel' : ''}" data-event-id="${escapeXml(e.id)}">
        <td>${String(i + 1).padStart(2, '0')}</td>
        <td class="q">${escapeXml(e.question)}</td>
        <td>${escapeXml(e.theme)}</td>
        <td>${p}¢</td>
        <td class="${e.triggerPct < 0 ? 'neg' : 'pos'}">${fmtPct(e.triggerPct, 1)}</td>
        <td><span class="tag ${e.hedgeSide === 'YES' ? 'yes' : ''}">${escapeXml(e.hedgeSide)}</span></td>
        <td>${e.liquidationOverlap.toFixed(0)}</td>
        <td>${fmtUsd(e.volume24h)}</td>
        <td class="${chg < 0 ? 'neg' : chg > 0 ? 'pos' : ''}">${fmtPct(chg * 100, 1)}</td>
      </tr>`;
    })
    .join('');
}

function pmammRows(impact) {
  return impact
    .map(
      (r) => `<tr>
      <td>${fmtUsd(r.tradeUsd)}</td>
      <td class="pos">${r.pmAmmBps.toFixed(1)}</td>
      <td>${r.cpmmBps.toFixed(1)}</td>
      <td>${r.lmsrBps.toFixed(1)}</td>
      <td>${(r.pmAmmPrice * 100).toFixed(2)}¢</td>
    </tr>`,
    )
    .join('');
}

function catalystOptions(events, selectedId) {
  return events
    .map(
      (e) =>
        `<option value="${escapeXml(e.id)}" data-prob="${e.probability}" data-trigger="${e.triggerPct}" data-asset="${e.market}"${e.id === selectedId ? ' selected' : ''}>${escapeXml(
          `${Math.round(e.probability * 100)}¢ · ${e.question.slice(0, 76)}`,
        )}</option>`,
    )
    .join('');
}

export function renderDesk({ desk, analysis, mode }) {
  const { markets, events, chain, source_health: health } = desk;
  const p = analysis.params;
  const k = analysis.kpis;
  const selected = events.find((e) => e.id === analysis.params.marketId)
    || events.find((e) => e.id === analysis.selectedEvent?.id)
    || events.find((e) => e.market === p.market)
    || events[0];
  const quote = desk.defaults;
  const activeMarket = markets.find((m) => m.symbol === p.market) || markets[0];
  const captured = String(desk.capturedAt || '').replace('T', ' ').replace(/\.\d+Z$/, 'Z');
  const modeQuery = mode === 'live' ? 'live' : 'demo';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<title>DELTAFORECAST · Event-risk hedges for Solana perps</title>
<meta name="description" content="Non-custodial event-risk hedge engine and Paradigm pm-AMM liquidity lab for Jupiter Perps on Solana."/>
<meta name="theme-color" content="#0B0F17"/>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%230B0F17'/%3E%3Cpath d='M7 24 16 6l9 18' stroke='%2338BDF8' stroke-width='2.5' fill='none'/%3E%3C/svg%3E"/>
<style>${CSS}
#paradigm table th,#paradigm table td{padding:6px 4px;font-size:10.5px;white-space:nowrap}
</style>
</head>
<body>
<header class="top">
  <div class="wrap topin">
    <div class="brand"><span class="brandmark">Δ</span>DELTA<span>FORECAST</span></div>
    <nav class="nav">
      <a href="#tape">Tape</a><a href="#builder">Hedge Builder</a><a href="#paradigm">pm-AMM Lab</a><a href="#plan">Collateral</a><a href="/video">Video</a>
    </nav>
    <div class="topright">
      <span class="chip hideSm"><i class="dot"></i>SOLANA MAINNET</span>
      <div class="mode"><a href="/?mode=demo" class="${mode === 'demo' ? 'on' : ''}">DEMO</a><a href="/?mode=live" class="${mode === 'live' ? 'on' : ''}">LIVE</a></div>
    </div>
  </div>
</header>

<main>
<div class="wrap">
  <div class="hero">
    <div class="herogrid">
      <div>
        <div class="eyebrow">Solana Perps · Event-Risk Desk · v1.0</div>
        <h1>Hedge the <em>catalyst</em>,<br/>not the headline.</h1>
        <p class="lede">DELTAFORECAST joins <b>Jupiter Perps</b> position risk with binary event markets and a <b>Paradigm pm-AMM</b> liquidity model. Size the liquidation gap, buy the exact tail that threatens it, and quote the probability curve without bleeding LVR at the extremes.</p>
        <div class="prov">
          <span class="chip"><strong>JUP PERPS</strong> · market-stats + pool-info <b class="okmark">VERIFIED</b></span>
          <span class="chip"><strong>JLP POOL</strong> · 5BUw…VKsq <b class="okmark">VERIFIED</b></span>
          <span class="chip"><strong>PREDICT pm-AMM</strong> · GV1F…N16y <b class="okmark">VERIFIED</b></span>
        </div>
      </div>
      <div class="herostats">
        <div class="stat"><span>Mode</span><b>${mode === 'live' ? 'LIVE FETCH · 20s TTL' : 'DETERMINISTIC FIXTURE'}</b></div>
        <div class="stat"><span>Solana slot</span><b>${fmtNum(chain.slot || desk.slot, 0)}</b></div>
        <div class="stat"><span>Captured</span><b>${escapeXml(captured)}</b></div>
        <div class="stat"><span>Private keys</span><b style="color:var(--emerald)">NEVER REQUESTED</b></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${healthChip(health.jupiter, 'JUP')}${healthChip(health.polymarket, 'GAMMA')}${healthChip(health.solana || health.solana_rpc, 'RPC')}</div>
      </div>
    </div>
  </div>

  <section id="tape">
    <div class="secthead"><span class="idx">01 / TAPE</span><h2>Live Jupiter Perps Tape</h2><p>Click a market to bind the hedge builder · JLP utilization and hourly borrow carry.</p></div>
    <div class="tape" id="tape-grid">${markets.map((m) => marketCard(m, m.symbol === p.market)).join('')}</div>
  </section>

  <section id="builder">
    <div class="secthead"><span class="idx">02 / HEDGE</span><h2>Position Risk Engine + Event-Risk Hedge Matcher</h2><p>Catalysts ranked by liquidation overlap: distance between the event strike and the 1% maintenance liq rail, weighted by probability and 24h volume.</p></div>
    <div class="layout">
      <div class="panel">
        <div class="panelhd"><h3>Hedge Builder</h3><span>${escapeXml(p.market)} · ${escapeXml(p.side.toUpperCase())}</span></div>
        <div class="panelbd">
          <div class="form">
            <div class="frow">
              <div class="field"><label for="f-asset">Asset</label><select id="f-asset">${markets.map((m) => `<option value="${m.symbol}"${m.symbol === p.market ? ' selected' : ''}>${m.symbol} PERP</option>`).join('')}</select></div>
              <div class="field"><label>Side</label><div class="seg" id="f-side"><button type="button" data-side="long" class="${p.side === 'long' ? 'on' : ''}">LONG</button><button type="button" data-side="short" class="${p.side === 'short' ? 'on' : ''}">SHORT</button></div></div>
            </div>
            <div class="frow">
              <div class="field"><label for="f-collateral">Collateral USD</label><input id="f-collateral" type="number" min="10" step="50" value="${p.collateral ?? p.collateralUsd ?? 2500}"/></div>
              <div class="field"><label for="f-leverage">Leverage ×</label><input id="f-leverage" type="number" min="1" max="50" step="1" value="${p.leverage}"/></div>
            </div>
            <div class="frow">
              <div class="field"><label for="f-hold">Hold days</label><input id="f-hold" type="number" min="0" max="365" step="1" value="${p.holdDays}"/></div>
              <div class="field"><label for="f-hedge">Hedge % of collateral</label><input id="f-hedge" type="number" min="0" max="100" step="1" value="${p.hedgeBudgetPct}"/></div>
            </div>
            <div class="field"><label for="f-catalyst">Live catalyst · ranked by liq overlap</label><select id="f-catalyst">${catalystOptions(events, selected?.id)}</select></div>
          </div>
          <div class="kpis" id="kpis">
            <div class="kpi"><div class="k">Notional</div><div class="v" data-k="notionalUsd">${fmtUsd(k.notionalUsd)}</div><div class="s">collateral × leverage</div></div>
            <div class="kpi"><div class="k">Liq price</div><div class="v warn" data-k="liquidationPrice">$${fmtNum(k.liquidationPrice, activeMarket.price >= 1000 ? 2 : 3)}</div><div class="s" data-k="liquidationBufferPct">${fmtNum(k.liquidationBufferPct, 2)}% buffer</div></div>
            <div class="kpi"><div class="k">Carry · ${p.holdDays}d</div><div class="v" data-k="carryUsd">${fmtUsd(k.carryUsd, 2)}</div><div class="s" data-k="borrowAprPct">${fmtNum(k.borrowAprPct, 1)}% APR</div></div>
            <div class="kpi"><div class="k">Hedge budget</div><div class="v" data-k="hedgeBudgetUsd">${fmtUsd(k.hedgeBudgetUsd, 2)}</div><div class="s">binary YES/NO shares</div></div>
            <div class="kpi"><div class="k">Max payout</div><div class="v good" data-k="hedgeMaxPayoutUsd">${fmtUsd(k.hedgeMaxPayoutUsd, 2)}</div><div class="s">at $1 settlement</div></div>
            <div class="kpi"><div class="k">Drawdown cut</div><div class="v good" data-k="drawdownCutPct">${fmtNum(k.drawdownCutPct, 1)}%</div><div class="s">at trigger strike</div></div>
          </div>
          <div class="reach ${k.hedgeReachable ? 'good' : 'bad'}" id="reach">
            <span class="ic">${k.hedgeReachable ? '✓' : '!'}</span>
            <span id="reach-text">${k.hedgeReachable
              ? `Catalyst lands <b>${fmtNum(Math.abs(k.hedgeGapPct), 2)}pp before</b> the liquidation rail. The hedge pays while the position is still alive.`
              : `Catalyst strikes <b>${fmtNum(Math.abs(k.hedgeGapPct), 2)}pp beyond</b> the liquidation rail. Cap leverage at <b>${fmtNum(k.maxLeverageForHedge, 1)}×</b> or the position is liquidated before the hedge pays.`}</span>
          </div>
        </div>
      </div>
      <div class="stack">
        <div class="chartbox">
          <div class="panelhd"><h3>Payoff · unhedged vs hedged</h3><span id="payoff-meta">TRIGGER ${fmtPct(p.eventTriggerPct, 1)} · PROB ${(p.eventProb * 100).toFixed(0)}¢</span></div>
          <div class="chartwrap wide" id="payoff-chart">${analysis.charts.payoffSvg}</div>
          <div class="chartwrap compact" id="payoff-chart-compact">${analysis.charts.payoffSvgCompact || analysis.charts.payoffSvg}</div>
          <div class="chartnote">Gross perp PnL before fees and carry. Hedge leg pays (budget / p) − budget when the catalyst resolves; otherwise the premium is lost. Liq rail is the 1% maintenance margin threshold.</div>
        </div>
        <div class="panel inline-plan">
          <div class="panelhd"><h3>Unsigned Jupiter collateral prep</h3><span id="inline-plan-status">POST /api/plan</span></div>
          <div class="panelbd inline-plan-body">
            <div class="inline-plan-copy">USDC → <b id="inline-plan-market">${escapeXml(p.market)}</b> · collateral <b>${fmtUsd(analysis.position.collateralUsd)}</b> · hedge <b>${fmtUsd(k.hedgeBudgetUsd)}</b>. Build a live quote and optional unsigned transaction for Phantom/Solflare.</div>
            <button class="btn" id="inline-plan-build" type="button">Build unsigned plan</button>
            <div class="inline-plan-out" id="inline-plan-output">No plan yet. Private keys are never requested.</div>
          </div>
        </div>
        <div class="panel">
          <div class="panelhd"><h3>Catalyst table · liquidation overlap</h3><span>${events.length} LIVE CATALYSTS</span></div>
          <div class="tablewrap">
            <table>
              <thead><tr><th>#</th><th>Catalyst</th><th>Theme</th><th>P(YES)</th><th>Strike Δ</th><th>Hedge</th><th>Overlap</th><th>24h Vol</th><th>Δ 24h</th></tr></thead>
              <tbody id="catalyst-body">${eventRows(events, selected?.id)}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section id="paradigm">
    <div class="secthead"><span class="idx">03 / PARADIGM</span><h2>Paradigm pm-AMM vs CPMM vs LMSR</h2><p>Dynamic liquidity L(τ) = L₀·√(τ/T). Trade size walks the exact cost curve; impact is post-trade price in bps.</p></div>
    <div class="lab">
      <div class="panel">
        <div class="panelhd"><h3>Liquidity Lab</h3><span id="lab-meta">p₀ ${p.p.toFixed(2)} · L ${fmtUsd(p.L)}</span></div>
        <div class="panelbd">
          <div class="form">
            <div class="frow">
              <div class="field"><label for="p-p">Initial p₀</label><input id="p-p" type="number" min="0.01" max="0.99" step="0.01" value="${p.p}"/></div>
              <div class="field"><label for="p-L">Liquidity L</label><input id="p-L" type="number" min="100" step="500" value="${p.L}"/></div>
            </div>
            <div class="frow">
              <div class="field"><label for="p-order">Order size USD</label><input id="p-order" type="number" min="100" step="100" value="${p.tradeUsd}"/></div>
              <div class="field"><label for="p-tau">Time remaining τ (d)</label><input id="p-tau" type="number" min="0.01" step="0.5" value="${p.tauDays}"/></div>
            </div>
            <div class="field"><label for="p-total">Total horizon T (d)</label><input id="p-total" type="number" min="0.01" step="1" value="${p.totalDays}"/></div>
          </div>
          <div class="kpis">
            <div class="kpi"><div class="k">pm-AMM impact</div><div class="v good" id="k-pm">${k.pmAmmImpactBps.toFixed(1)} bps</div><div class="s">at selected size</div></div>
            <div class="kpi"><div class="k">CPMM impact</div><div class="v bad" id="k-cp">${k.cpmmImpactBps.toFixed(1)} bps</div><div class="s">same pool value</div></div>
            <div class="kpi"><div class="k">LMSR impact</div><div class="v warn" id="k-lm">${k.lmsrImpactBps.toFixed(1)} bps</div><div class="s">same pool value</div></div>
            <div class="kpi"><div class="k">Dynamic L</div><div class="v" id="k-dl">${fmtUsd(analysis.pmamm.dynamicL)}</div><div class="s">√(τ/T) scaled</div></div>
          </div>
          <div class="tablewrap" style="margin-top:12px">
            <table>
              <thead><tr><th>Size</th><th>pm-AMM</th><th>CPMM</th><th>LMSR</th><th>pm Price</th></tr></thead>
              <tbody id="impact-body">${pmammRows(analysis.pmamm.impact)}</tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="labcharts">
        <div class="chartbox">
          <div class="panelhd"><h3>Impact ladder · bps</h3><span>LOG SIZE</span></div>
          <div class="chartwrap wide" id="impact-chart">${analysis.charts.impactSvg}</div>
          <div class="chartwrap compact" id="impact-chart-compact">${analysis.charts.impactSvgCompact || analysis.charts.impactSvg}</div>
        </div>
        <div class="chartbox">
          <div class="panelhd"><h3>LVR / pool value · normalized</h3><span>LOG SCALE</span></div>
          <div class="chartwrap wide" id="lvr-chart">${analysis.charts.lvrSvg}</div>
          <div class="chartwrap compact" id="lvr-chart-compact">${analysis.charts.lvrSvgCompact || analysis.charts.lvrSvg}</div>
        </div>
        <div class="note"><span class="k">Solana / Predict pm-AMM note</span>${escapeXml(analysis.pmamm.note)}</div>
      </div>
    </div>
  </section>

  <section id="plan">
    <div class="secthead"><span class="idx">04 / EXECUTION</span><h2>Non-Custodial Collateral Prep</h2><p>Jupiter Lite quote → optional unsigned swap transaction. DELTAFORECAST never sees a private key and never signs.</p></div>
    <div class="plan">
      <div class="panel">
        <div class="panelhd"><h3>Unsigned Route Builder</h3><span>POST /api/plan</span></div>
        <div class="panelbd">
          <div class="form">
            <div class="frow">
              <div class="field"><label for="pl-market">Collateral asset</label><select id="pl-market"><option value="SOL"${p.market === 'SOL' ? ' selected' : ''}>USDC → SOL</option><option value="BTC"${p.market === 'BTC' ? ' selected' : ''}>USDC → BTC</option><option value="ETH"${p.market === 'ETH' ? ' selected' : ''}>USDC → ETH</option></select></div>
              <div class="field"><label for="pl-amount">Collateral USD</label><input id="pl-amount" type="number" min="10" step="50" value="${analysis.position.collateralUsd}"/></div>
            </div>
            <div class="field"><label for="pl-wallet">Solana wallet public key · optional</label><input id="pl-wallet" type="text" spellcheck="false" autocomplete="off" placeholder="Paste a public key for unsigned tx preview"/></div>
            <div class="wallet">
              <button class="btn ghost" id="connect-phantom" type="button">Connect Phantom</button>
              <button class="btn" id="plan-quote" type="button">Quote unsigned route</button>
            </div>
          </div>
          <div class="routelist" id="route-list">${analysis ? '' : ''}<div class="route"><span class="n">1</span><div><b>Acquire SOL collateral</b><span>Jupiter Lite swap quote · no account, no custody.</span></div></div><div class="route"><span class="n">2</span><div><b>Open leveraged perp</b><span>Jupiter Perps · unsigned position request.</span></div></div><div class="route"><span class="n">3</span><div><b>Buy binary event hedge</b><span>Predict pm-AMM · YES/NO shares settle at $1.</span></div></div></div>
        </div>
      </div>
      <div class="panel">
        <div class="panelhd"><h3>Quote / transaction preview</h3><span id="plan-status">IDLE</span></div>
        <div class="panelbd"><div class="planout" id="plan-output">No request yet. Quote the route to fetch a live Jupiter Lite price and optional unsigned swap transaction. The response is deterministic in <span class="ok">mode=demo</span>.</div></div>
      </div>
    </div>
  </section>

  <section>
    <div class="secthead"><span class="idx">05 / PROVENANCE</span><h2>Mainnet truth</h2><p>Every account read is public chain state; every quote is unsigned.</p></div>
    <div class="tablewrap">
      <table>
        <thead><tr><th>Program</th><th>Address</th><th>Executable</th><th>Lamports</th><th>Owner</th><th>Slot</th></tr></thead>
        <tbody>${chain.programs
          .map(
            (prog) => `<tr><td>${escapeXml(prog.label)}</td><td>${escapeXml(prog.address)}</td><td class="${prog.executable ? 'pos' : ''}">${prog.executable ? 'YES' : 'NO'}</td><td>${fmtNum(prog.lamports, 0)}</td><td>${escapeXml(String(prog.owner || '—').slice(0, 18))}…</td><td>${fmtNum(prog.slot || desk.slot, 0)}</td></tr>`,
          )
          .join('')}</tbody>
      </table>
    </div>
  </section>
</div>
</main>

<footer class="foot"><div class="wrap footgrid">
  <div><b>DELTAFORECAST</b><p>Event-risk hedge engine and pm-AMM liquidity simulator for Solana perpetuals. Built for the Solana Foundation Perps and Prediction Markets Hackathon.</p><p class="mono" style="color:#5E7A92">Solana Mainnet · Jupiter Perps · Polymarket Gamma · Predict pm-AMM</p></div>
  <div><b>Formulas</b><p class="formula">liq = P·(1 − (C − M)/N)<br/>LVR_pm = 1/(2τ)<br/>L(τ) = L₀·√(τ/T)<br/>payout = budget / p</p></div>
  <div><b>Verify</b><p class="mono">npm test<br/>npm start<br/>GET /api/health<br/>GET /video</p><p><a href="/?mode=live" style="color:var(--cobalt)">Live desk →</a></p></div>
</div></footer>

<script>
(function(){
  var state = {mode:${JSON.stringify(modeQuery)},side:${JSON.stringify(p.side)},asset:${JSON.stringify(p.market)},eventId:${JSON.stringify(selected ? selected.id : '')}};
  var $ = function(id){return document.getElementById(id);};
  var debounceTimer = null;
  function qs(){
    var params = new URLSearchParams();
    params.set('mode', state.mode);
    params.set('market', state.asset);
    params.set('side', state.side);
    params.set('collateral', $('f-collateral').value || '2500');
    params.set('leverage', $('f-leverage').value || '10');
    params.set('holdDays', $('f-hold').value || '7');
    params.set('hedgeBudgetPct', $('f-hedge').value || '12');
    var opt = $('f-catalyst').options[$('f-catalyst').selectedIndex];
    if(opt){params.set('eventProb', opt.getAttribute('data-prob'));params.set('eventTriggerPct', opt.getAttribute('data-trigger'));}
    params.set('p', $('p-p').value || '0.43');
    params.set('L', $('p-L').value || '10000');
    params.set('tradeUsd', $('p-order').value || '2500');
    params.set('tauDays', $('p-tau').value || '7');
    params.set('totalDays', $('p-total').value || '30');
    return params;
  }
  function syncCatalyst(asset){
    var sel=$('f-catalyst');if(!sel)return;
    for(var i=0;i<sel.options.length;i++){
      if(sel.options[i].getAttribute('data-asset')===asset){sel.selectedIndex=i;return;}
    }
  }
  function money(v,d){var n=Number(v);if(!isFinite(n))return '—';if(Math.abs(n)>=1000000)return '$'+(n/1000000).toFixed(2)+'M';if(Math.abs(n)>=1000)return '$'+(n/1000).toFixed(Math.abs(n)>=10000?1:2)+'k';return '$'+n.toFixed(d==null?0:d);}
  function num(v,d){var n=Number(v);if(!isFinite(n))return '—';return n.toLocaleString('en-US',{minimumFractionDigits:d==null?2:d,maximumFractionDigits:d==null?2:d});}
  function pct(v,d){var n=Number(v);if(!isFinite(n))return '—';return (n>=0?'+':'−')+Math.abs(n).toFixed(d==null?1:d)+'%';}
  function setText(k,v,cls){var el=document.querySelector('[data-k="'+k+'"]');if(!el)return;el.textContent=v;if(cls){el.className='v '+cls;}}
  function setKpi(id,text,cls){var el=$(id);if(!el)return;el.textContent=text;if(cls){el.className='v '+cls;}}
  function renderCatalysts(rows,selectedId){
    var body=$('catalyst-body');if(!body)return;
    body.innerHTML=rows.map(function(e,i){
      var chg=Number(e.oneDayPriceChange)||0;
      return '<tr class="'+(e.id===selectedId?'sel':'')+'" data-event-id="'+e.id+'"><td>'+String(i+1).padStart(2,'0')+'</td><td class="q">'+e.question.replace(/[<>&]/g,'')+'</td><td>'+e.theme+'</td><td>'+Math.round(e.probability*100)+'¢</td><td class="'+(e.triggerPct<0?'neg':'pos')+'">'+pct(e.triggerPct,1)+'</td><td><span class="tag '+(e.hedgeSide==='YES'?'yes':'')+'">'+e.hedgeSide+'</span></td><td>'+Number(e.liquidationOverlap).toFixed(0)+'</td><td>'+money(e.volume24h)+'</td><td class="'+(chg<0?'neg':chg>0?'pos':'')+'">'+pct(chg*100,1)+'</td></tr>';
    }).join('');
  }
  function renderImpact(rows){
    var body=$('impact-body');if(!body)return;
    body.innerHTML=rows.map(function(r){
      return '<tr><td>'+money(r.tradeUsd)+'</td><td class="pos">'+r.pmAmmBps.toFixed(1)+'</td><td>'+r.cpmmBps.toFixed(1)+'</td><td>'+r.lmsrBps.toFixed(1)+'</td><td>'+(r.pmAmmPrice*100).toFixed(2)+'¢</td></tr>';
    }).join('');
  }
  function runAnalyze(){
    var params=qs();
    fetch('/api/analyze?'+params.toString()).then(function(r){return r.json();}).then(function(body){
      if(!body||body.error)return;
      var k=body.kpis;
      setText('notionalUsd',money(k.notionalUsd));
      setText('liquidationPrice','$'+num(k.liquidationPrice,body.market.price>=1000?2:3),'warn');
      setText('liquidationBufferPct',num(k.liquidationBufferPct,2)+'% buffer');
      setText('carryUsd',money(k.carryUsd,2));
      setText('borrowAprPct',num(k.borrowAprPct,1)+'% APR');
      setText('hedgeBudgetUsd',money(k.hedgeBudgetUsd,2));
      setText('hedgeMaxPayoutUsd',money(k.hedgeMaxPayoutUsd,2),'good');
      setText('drawdownCutPct',num(k.drawdownCutPct,1)+'%','good');
      var reach=$('reach');var reachText=$('reach-text');
      if(reach&&body.reachability){
        var r=body.reachability;
        reach.className='reach '+(r.hedgeReachable?'good':'bad');
        reach.querySelector('.ic').textContent=r.hedgeReachable?'✓':'!';
        reachText.innerHTML=r.hedgeReachable
          ? 'Catalyst lands <b>'+num(Math.abs(r.hedgeGapPct),2)+'pp before</b> the liquidation rail. The hedge pays while the position is still alive.'
          : 'Catalyst strikes <b>'+num(Math.abs(r.hedgeGapPct),2)+'pp beyond</b> the liquidation rail. Cap leverage at <b>'+num(r.maxLeverageForHedge,1)+'×</b> or the position is liquidated before the hedge pays.';
      }
      $('payoff-chart').innerHTML=body.charts.payoffSvg;
      if($('payoff-chart-compact'))$('payoff-chart-compact').innerHTML=body.charts.payoffSvgCompact||body.charts.payoffSvg;
      if($('inline-plan-market'))$('inline-plan-market').textContent=body.params.market;
      $('payoff-meta').textContent='TRIGGER '+pct(body.params.eventTriggerPct,1)+' · PROB '+Math.round(body.params.eventProb*100)+'¢';
      renderCatalysts(body.events,body.selectedEvent?body.selectedEvent.id:'');
      setKpi('k-pm',k.pmAmmImpactBps.toFixed(1)+' bps','good');
      setKpi('k-cp',k.cpmmImpactBps.toFixed(1)+' bps','bad');
      setKpi('k-lm',k.lmsrImpactBps.toFixed(1)+' bps','warn');
      setKpi('k-dl',money(body.pmamm.dynamicL));
      $('impact-chart').innerHTML=body.charts.impactSvg;
      $('lvr-chart').innerHTML=body.charts.lvrSvg;
      if($('impact-chart-compact'))$('impact-chart-compact').innerHTML=body.charts.impactSvgCompact||body.charts.impactSvg;
      if($('lvr-chart-compact'))$('lvr-chart-compact').innerHTML=body.charts.lvrSvgCompact||body.charts.lvrSvg;
      if($('impact-chart-compact'))$('impact-chart-compact').innerHTML=body.charts.impactSvgCompact||body.charts.impactSvg;
      if($('lvr-chart-compact'))$('lvr-chart-compact').innerHTML=body.charts.lvrSvgCompact||body.charts.lvrSvg;
      renderImpact(body.pmamm.impact);
    }).catch(function(){});
  }
  function runPmamm(){
    var params=qs();
    fetch('/api/pmamm?'+params.toString()).then(function(r){return r.json();}).then(function(body){
      if(!body||body.error)return;
      $('impact-chart').innerHTML=body.charts.impactSvg;
      $('lvr-chart').innerHTML=body.charts.lvrSvg;
      if($('impact-chart-compact'))$('impact-chart-compact').innerHTML=body.charts.impactSvgCompact||body.charts.impactSvg;
      if($('lvr-chart-compact'))$('lvr-chart-compact').innerHTML=body.charts.lvrSvgCompact||body.charts.lvrSvg;
      if($('impact-chart-compact'))$('impact-chart-compact').innerHTML=body.charts.impactSvgCompact||body.charts.impactSvg;
      if($('lvr-chart-compact'))$('lvr-chart-compact').innerHTML=body.charts.lvrSvgCompact||body.charts.lvrSvg;
      renderImpact(body.impact);
      setKpi('k-pm',body.selected.pmAmmBps.toFixed(1)+' bps','good');
      setKpi('k-cp',body.selected.cpmmBps.toFixed(1)+' bps','bad');
      setKpi('k-lm',body.selected.lmsrBps.toFixed(1)+' bps','warn');
      setKpi('k-dl',money(body.dynamicL));
      $('lab-meta').textContent='p₀ '+Number(body.params.p).toFixed(2)+' · L '+money(body.params.L);
    }).catch(function(){});
  }
  function schedule(fn){clearTimeout(debounceTimer);debounceTimer=setTimeout(fn,160);}
  ['f-collateral','f-leverage','f-hold','f-hedge','f-asset','f-catalyst'].forEach(function(id){
    var el=$(id);if(!el)return;
    el.addEventListener('input',function(){if(id==='f-asset')state.asset=el.value;schedule(runAnalyze);});
    el.addEventListener('change',function(){
      if(id==='f-asset'){state.asset=el.value;syncCatalyst(state.asset);}
      if(id==='f-catalyst'){var o=el.options[el.selectedIndex];if(o&&o.getAttribute('data-asset')){state.asset=o.getAttribute('data-asset');var sel=$('f-asset');if(sel){sel.value=state.asset;}cards.forEach(function(c){c.classList.toggle('active',c.getAttribute('data-asset')===state.asset);});}}
      runAnalyze();
    });
  });
  ['p-p','p-L','p-order','p-tau','p-total'].forEach(function(id){
    var el=$(id);if(!el)return;
    el.addEventListener('input',function(){schedule(runPmamm);});
    el.addEventListener('change',function(){runPmamm();});
  });
  var sideButtons=document.querySelectorAll('#f-side button');
  sideButtons.forEach(function(btn){
    btn.addEventListener('click',function(){
      state.side=btn.getAttribute('data-side');
      sideButtons.forEach(function(b){b.classList.toggle('on',b===btn);});
      runAnalyze();
    });
  });
  var cards=document.querySelectorAll('.market');
  cards.forEach(function(card){
    card.addEventListener('click',function(){
      state.asset=card.getAttribute('data-asset');
      cards.forEach(function(c){c.classList.toggle('active',c===card);});
      var sel=$('f-asset');if(sel)sel.value=state.asset;
      syncCatalyst(state.asset);
      runAnalyze();
    });
  });
  function inlinePlan(){
    var out=$('inline-plan-output');var status=$('inline-plan-status');var btn=$('inline-plan-build');
    if(!out||!btn)return;
    btn.disabled=true;status.textContent='QUOTING';out.className='inline-plan-out';out.textContent='Requesting Jupiter quote…';
    fetch('/api/plan?mode='+state.mode,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({market:$('f-asset').value||state.asset,side:state.side,collateralUsd:Number($('f-collateral').value)||2500,hedgeBudgetUsd:Number($('f-collateral').value)*Number($('f-hedge').value)/100})})
      .then(function(r){return r.json();})
      .then(function(body){
        btn.disabled=false;
        if(body.error){status.textContent='REJECTED';out.className='inline-plan-out bad';out.textContent=body.error+' · '+(body.details||[]).join(' ');return;}
        status.textContent=body.mode==='live'?'LIVE QUOTE':'DEMO QUOTE';
        var q=body.quote;
        out.className='inline-plan-out ok';
        out.textContent='UNSIGNED · '+(body.mode==='live'?'live':'demo')+' Jupiter route · '+body.market+' '+String(body.side).toUpperCase()+' · in '+q.inAmount+' USDC base units → out '+q.outAmount+' base units · slippage '+q.slippageBps+' bps · '+(body.route.length?body.route.map(function(r){return r.label;}).join(' → '):'direct')+' · private keys never requested';
      }).catch(function(err){btn.disabled=false;status.textContent='ERROR';out.className='inline-plan-out bad';out.textContent=String(err&&err.message?err.message:err);});
  }
  if($('inline-plan-build'))$('inline-plan-build').addEventListener('click',inlinePlan);
  function plan(){
    var out=$('plan-output');var status=$('plan-status');var btn=$('plan-quote');
    var wallet=$('pl-wallet').value.trim();
    btn.disabled=true;status.textContent='QUOTING';
    out.textContent='Requesting Jupiter quote…';
    fetch('/api/plan?mode='+state.mode,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({market:$('pl-market').value,side:state.side,collateralUsd:Number($('pl-amount').value)||2500,hedgeBudgetUsd:Number($('f-collateral').value)*Number($('f-hedge').value)/100,walletPubkey:wallet})})
      .then(function(r){return r.json();})
      .then(function(body){
        btn.disabled=false;
        if(body.error){status.textContent='REJECTED';out.innerHTML='<span class="bad">'+body.error+'</span>\\n'+(body.details||[]).join('\\n');return;}
        status.textContent=body.mode==='live'?'LIVE QUOTE':'DEMO QUOTE';
        var q=body.quote;
        var lines=[];
        lines.push('<span class="ok">UNSIGNED · REQUIRES SIGNATURE · PRIVATE KEYS NEVER REQUESTED</span>');
        lines.push('');
        lines.push('mode             '+body.mode);
        lines.push('market           '+body.market+'  '+body.side.toUpperCase());
        lines.push('collateralUsd    '+money(body.collateralUsd,2));
        lines.push('hedgeBudgetUsd   '+money(body.hedgeBudgetUsd,2));
        lines.push('input            '+q.inputMint);
        lines.push('output           '+q.outputMint);
        lines.push('inAmount         '+q.inAmount+'  (USDC base units)');
        lines.push('outAmount        '+(q.outHuman!=null?(q.outHuman+' '+body.market+'  ('+q.outAmount+' base units)'):(q.outAmount+'  (base units)')));
        lines.push('slippageBps      '+q.slippageBps);
        lines.push('priceImpactPct   '+q.priceImpactPct);
        lines.push('route            '+(body.route.length?body.route.map(function(r){return r.label+(r.percent!=null?' '+r.percent+'%':'');}).join(' → '):'direct'));
        lines.push('');
        lines.push('walletPubkey     '+(body.walletPubkey||'not supplied · quote only'));
        lines.push('swapTransaction  '+(body.swapTransaction?body.swapTransaction.slice(0,72)+'… (base64, unsigned)':'not requested'));
        lines.push('');
        lines.push(body.note||'');
        out.innerHTML=lines.join('\\n');
        $('route-list').innerHTML=body.route.map(function(r,i){return '<div class="route"><span class="n">'+(i+1)+'</span><div><b>'+r.label+'</b><span>'+(r.detail||(r.percent!=null?r.percent+'% of the route':'Jupiter Lite'))+'</span></div></div>';}).join('');
      }).catch(function(err){btn.disabled=false;status.textContent='ERROR';out.innerHTML='<span class="bad">network error</span>\\n'+String(err&&err.message?err.message:err);});
  }
  $('plan-quote').addEventListener('click',plan);
  $('connect-phantom').addEventListener('click',function(){
    var out=$('plan-output');var status=$('plan-status');
    if(window.solana&&window.solana.connect){
      window.solana.connect().then(function(res){
        var key=res.publicKey.toString();
        $('pl-wallet').value=key;
        status.textContent='WALLET LINKED';
        out.innerHTML='<span class="ok">Phantom public key linked.</span>\\n'+key+'\\n\\nNo signature requested yet. Quote the route to build an unsigned transaction.';
      }).catch(function(){status.textContent='WALLET DECLINED';});
    }else{
      status.textContent='NO PROVIDER';
      out.innerHTML='<span class="warn">No injected Solana wallet in this browser.</span>\\nPaste a public key above, or install Phantom. Public keys are safe; private keys are never requested.';
    }
  });
  document.querySelectorAll('a[href^="#"]').forEach(function(a){
    a.addEventListener('click',function(e){var t=document.querySelector(a.getAttribute('href'));if(t){e.preventDefault();t.scrollIntoView({behavior:'smooth',block:'start'});}});
  });
})();
</script>
</body>
</html>`;
}

export function renderVideo() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>DELTAFORECAST · Walkthrough</title>
<style>${CSS}</style></head>
<body>
<header class="top"><div class="wrap topin"><div class="brand"><span class="brandmark">Δ</span>DELTA<span>FORECAST</span></div><div class="topright"><a class="chip" href="/?mode=live"><i class="dot"></i>OPEN LIVE DESK</a></div></div></header>
<div class="videopage">
  <div class="eyebrow">Walkthrough · v1.0.0</div>
  <h1>Event-risk hedging on Solana, end to end.</h1>
  <p class="lede" style="margin-bottom:22px">Jupiter Perps tape → liquidation-aware catalyst selection → binary hedge payoff → Paradigm pm-AMM liquidity lab → non-custodial Jupiter Lite collateral quote.</p>
  <video controls preload="metadata" playsinline poster="">
    <source src="${DEMO_VIDEO}" type="video/webm"/>
    Your browser cannot play this WebM. <a href="${DEMO_VIDEO}">Download the walkthrough</a>.
  </video>
  <p class="mono" style="color:var(--dim);font-size:10.5px;margin-top:12px">Release asset · ${DEMO_VIDEO}</p>
  <p><a href="/?mode=live" style="color:var(--cobalt)">← Return to the live desk</a></p>
</div>
</body></html>`;
}

export function renderNotFound(path) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>404 · DELTAFORECAST</title><style>${CSS}</style></head>
<body>
<header class="top"><div class="wrap topin"><div class="brand"><span class="brandmark">Δ</span>DELTA<span>FORECAST</span></div><div class="topright"><a class="chip" href="/?mode=live">LIVE DESK</a></div></div></header>
<div class="err"><div>
  <div class="code">404</div>
  <div class="eyebrow" style="margin:10px 0">DELTAFORECAST · ROUTE NOT FOUND</div>
  <h1 style="font-size:28px;margin:0 0 10px">That tape does not exist.</h1>
  <p class="lede" style="margin:0 auto 18px">No route matches <span class="mono">${escapeXml(path)}</span>. Try the live desk, the API health probe, or the walkthrough.</p>
  <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
    <a class="btn" href="/?mode=live">OPEN LIVE DESK</a>
    <a class="btn ghost" href="/api/health">API HEALTH</a>
    <a class="btn ghost" href="/video">WATCH VIDEO</a>
  </div>
</div></div>
</body></html>`;
}

export function renderEmbedPayoff(svg) {
  return svg;
}

export function renderEmbedImpact(svg) {
  return svg;
}
