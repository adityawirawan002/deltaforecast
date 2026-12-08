import { clamp } from './util.mjs';

/**
 * Jupiter Perps position math.
 *
 * maintenanceMarginPct is expressed as a percentage of posted collateral
 * (the initial margin), so a 10x long with 1% maintenance liquidates after
 * a 9.9% adverse move. Fees are charged on notional at open and close;
 * borrow carry is charged hourly on notional.
 */
export function computePerpPosition({
  price,
  side,
  collateralUsd,
  leverage,
  holdDays,
  openFeePct = 0.06,
  hourlyBorrowRatePct = 0.0014,
  utilizationPct = 0,
  maintenanceMarginPct = 1.0,
}) {
  if (!(price > 0)) throw new Error('price must be positive');
  if (side !== 'long' && side !== 'short') throw new Error('side must be long or short');
  if (!(collateralUsd > 0)) throw new Error('collateralUsd must be positive');
  if (!(leverage >= 1)) throw new Error('leverage must be >= 1');
  if (!(holdDays >= 0)) throw new Error('holdDays must be >= 0');

  const notionalUsd = collateralUsd * leverage;
  const sizeBase = notionalUsd / price;
  const openFeeUsd = notionalUsd * (openFeePct / 100);
  const closeFeeUsd = notionalUsd * (openFeePct / 100);
  const totalBorrowUsd = notionalUsd * (hourlyBorrowRatePct / 100) * 24 * holdDays;
  const effectiveAprPct = hourlyBorrowRatePct * 24 * 365;
  const maintenanceUsd = collateralUsd * (maintenanceMarginPct / 100);
  const liqMove = (collateralUsd - maintenanceUsd) / notionalUsd;
  const liqPrice = side === 'long' ? price * (1 - liqMove) : price * (1 + liqMove);
  const distToLiqPct = Math.abs(liqPrice / price - 1) * 100;

  const pnlAtSpot = (targetPrice) =>
    side === 'long'
      ? (targetPrice - price) * sizeBase
      : (price - targetPrice) * sizeBase;

  const netPnlAtSpot = (targetPrice) =>
    pnlAtSpot(targetPrice) - openFeeUsd - closeFeeUsd - totalBorrowUsd;

  const roeAtSpot = (targetPrice) => (netPnlAtSpot(targetPrice) / collateralUsd) * 100;

  return {
    price,
    side,
    collateralUsd,
    leverage,
    holdDays,
    notionalUsd,
    sizeBase,
    openFeePct,
    hourlyBorrowRatePct,
    utilizationPct,
    maintenanceMarginPct,
    openFeeUsd,
    closeFeeUsd,
    totalBorrowUsd,
    effectiveAprPct,
    maintenanceUsd,
    liqPrice,
    distToLiqPct,
    pnlAtSpot,
    netPnlAtSpot,
    roeAtSpot,
  };
}

/**
 * Binary event hedge: buy YES shares at the market probability. Each share
 * pays $1 if the catalyst triggers, so contracts = budget / probability and
 * max payout = contracts. The payoff curve compares gross perp PnL with and
 * without the hedge; fees and carry remain visible in the position panel.
 */
export function computeEventHedge({
  position,
  eventProb,
  triggerSpotPct,
  hedgeBudgetUsd,
}) {
  if (!(eventProb > 0 && eventProb < 1)) throw new Error('eventProb must be between 0 and 1');
  if (!(hedgeBudgetUsd >= 0)) throw new Error('hedgeBudgetUsd must be >= 0');

  const budgetUsd = hedgeBudgetUsd;
  const contractsBought = budgetUsd / eventProb;
  const maxPayoutUsd = contractsBought;
  const netHedgeGainUsd = maxPayoutUsd - budgetUsd;
  const hedgeCostPctOfCollateral = (budgetUsd / position.collateralUsd) * 100;
  const isDownEvent = triggerSpotPct < 0;

  const payoffSeries = [];
  for (let step = -35; step <= 35.0001; step += 2.5) {
    const movePct = Math.round(step * 10) / 10;
    const spot = position.price * (1 + movePct / 100);
    const unhedgedPnl = position.pnlAtSpot(spot);
    const triggered = isDownEvent ? movePct <= triggerSpotPct : movePct >= triggerSpotPct;
    const hedgedPnl = unhedgedPnl + (triggered ? netHedgeGainUsd : -budgetUsd);
    payoffSeries.push({
      movePct,
      spot,
      unhedgedPnl,
      hedgedPnl,
      triggered,
    });
  }

  // Evaluate drawdown on the payoff grid at the nearest triggered strike so
  // the KPI is exactly reproducible from the plotted series.
  const triggerTarget = position.price * (1 + triggerSpotPct / 100);
  const unhedgedAtTrigger = position.pnlAtSpot(triggerTarget);
  const triggeredRows = payoffSeries.filter((row) => row.triggered);
  const nearest =
    triggeredRows.length > 0
      ? triggeredRows.reduce((best, row) =>
          Math.abs(row.movePct - triggerSpotPct) < Math.abs(best.movePct - triggerSpotPct) ? row : best,
        )
      : null;
  const drawdownAtTriggerUnhedged = nearest
    ? Math.max(0, -nearest.unhedgedPnl)
    : Math.max(0, -unhedgedAtTrigger);
  const drawdownAtTriggerHedged = nearest
    ? Math.max(0, -nearest.hedgedPnl)
    : Math.max(0, -(unhedgedAtTrigger + netHedgeGainUsd));
  const protectionPct =
    drawdownAtTriggerUnhedged > 0
      ? clamp((1 - drawdownAtTriggerHedged / drawdownAtTriggerUnhedged) * 100, 0, 100)
      : 0;

  return {
    eventProb,
    triggerSpotPct,
    budgetUsd,
    contractsBought,
    maxPayoutUsd,
    netHedgeGainUsd,
    hedgeCostPctOfCollateral,
    payoffSeries,
    drawdownAtTriggerUnhedged,
    drawdownAtTriggerHedged,
    protectionPct,
    payoffBasis: 'gross perp PnL before fees and carry',
    isDownEvent,
  };
}
