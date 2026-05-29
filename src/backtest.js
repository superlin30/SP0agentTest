import { ValidationError, requireFund } from "./funds.js";

const dayMs = 24 * 60 * 60 * 1000;

export function runBacktest({ fundCode, amount, frequency, startDate, endDate, records }) {
  const fund = requireFund(fundCode);
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new ValidationError("amount must be greater than 0");
  }
  const start = parseDate(startDate, "startDate");
  const end = parseDate(endDate, "endDate");
  if (start > end) {
    throw new ValidationError("startDate must be on or before endDate");
  }
  if (!["weekly", "monthly"].includes(frequency)) {
    throw new ValidationError("frequency must be weekly or monthly");
  }

  const navRecords = normalizeRecords(records, start, end);
  if (!navRecords.length) {
    throw new ValidationError("no net value data in requested date range");
  }

  const contributions = buildContributions(parsedAmount, frequency, start, end, navRecords);
  if (!contributions.length) {
    throw new ValidationError("no successful contribution dates in requested date range");
  }

  const totalInvested = contributions.length * parsedAmount;
  const totalShares = contributions.reduce((sum, item) => sum + item.shares, 0);
  const [finalNavDate, finalNav] = navRecords.at(-1);
  const [lumpTradeDate, lumpNav] = firstOnOrAfter(navRecords, start);
  const lumpShares = totalInvested / lumpNav;
  const finalAsset = totalShares * finalNav;
  const lumpFinalAsset = lumpShares * finalNav;
  const { dcaAsset, lumpSumAsset, profit } = buildCurves({
    navRecords,
    contributions,
    totalInvested,
    lumpShares
  });

  return {
    fund,
    input: {
      fundCode,
      amount: parsedAmount,
      frequency,
      startDate: formatDate(start),
      endDate: formatDate(end)
    },
    metrics: {
      dca: metrics(totalInvested, finalAsset, dcaAsset),
      lumpSum: metrics(totalInvested, lumpFinalAsset, lumpSumAsset),
      finalNavDate: formatDate(finalNavDate),
      lumpSumTradeDate: formatDate(lumpTradeDate)
    },
    series: {
      nav: navRecords.map(([date, nav]) => ({ date: formatDate(date), nav })),
      dcaAsset,
      lumpSumAsset,
      profit
    },
    contributions: contributions.map((item) => ({
      scheduled_date: formatDate(item.scheduledDate),
      trade_date: formatDate(item.tradeDate),
      amount: round(item.amount),
      nav: round(item.nav),
      shares: round(item.shares)
    }))
  };
}

export function parseDate(value, fieldName = "date") {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError(`${fieldName} must use YYYY-MM-DD`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || formatDate(date) !== value) {
    throw new ValidationError(`${fieldName} must be a valid date`);
  }
  return date;
}

function normalizeRecords(records, start, end) {
  const byDate = new Map();
  for (const record of records || []) {
    const date = parseDate(record.date);
    const nav = Number(record.nav);
    if (date >= start && date <= end && Number.isFinite(nav) && nav > 0) {
      byDate.set(formatDate(date), [date, nav]);
    }
  }
  return [...byDate.values()].sort((a, b) => a[0] - b[0]);
}

function buildContributions(amount, frequency, start, end, navRecords) {
  const contributions = [];
  for (const scheduledDate of scheduledDates(frequency, start, end)) {
    const trade = firstOnOrAfterOrNull(navRecords, scheduledDate);
    if (!trade || trade[0] > end) {
      continue;
    }
    const [tradeDate, nav] = trade;
    contributions.push({
      scheduledDate,
      tradeDate,
      amount,
      nav,
      shares: amount / nav
    });
  }
  return contributions;
}

function* scheduledDates(frequency, start, end) {
  if (frequency === "weekly") {
    let current = addDays(start, (8 - dayOfWeekMondayBased(start)) % 7);
    while (current <= end) {
      yield current;
      current = addDays(current, 7);
    }
    return;
  }

  let current = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  if (current < start) {
    current = firstDayNextMonth(current);
  }
  while (current <= end) {
    yield current;
    current = firstDayNextMonth(current);
  }
}

function buildCurves({ navRecords, contributions, totalInvested, lumpShares }) {
  const byTradeDate = new Map();
  for (const item of contributions) {
    const key = formatDate(item.tradeDate);
    byTradeDate.set(key, [...(byTradeDate.get(key) || []), item]);
  }

  let currentShares = 0;
  let currentInvested = 0;
  const dcaAsset = [];
  const lumpSumAsset = [];
  const profit = [];

  for (const [date, nav] of navRecords) {
    for (const item of byTradeDate.get(formatDate(date)) || []) {
      currentShares += item.shares;
      currentInvested += item.amount;
    }
    const dcaValue = currentShares * nav;
    const lumpValue = lumpShares * nav;
    dcaAsset.push({ date: formatDate(date), asset: round(dcaValue) });
    lumpSumAsset.push({ date: formatDate(date), asset: round(lumpValue) });
    profit.push({
      date: formatDate(date),
      dcaProfit: round(dcaValue - currentInvested),
      dcaReturn: currentInvested ? round((dcaValue - currentInvested) / currentInvested) : 0,
      lumpSumProfit: round(lumpValue - totalInvested),
      lumpSumReturn: round((lumpValue - totalInvested) / totalInvested)
    });
  }

  return { dcaAsset, lumpSumAsset, profit };
}

function firstOnOrAfter(navRecords, target) {
  const record = firstOnOrAfterOrNull(navRecords, target);
  if (!record) {
    throw new ValidationError("no net value data on or after startDate");
  }
  return record;
}

function firstOnOrAfterOrNull(navRecords, target) {
  return navRecords.find(([date]) => date >= target) || null;
}

function metrics(totalInvested, finalAsset, curve) {
  const totalProfit = finalAsset - totalInvested;
  return {
    totalInvested: round(totalInvested),
    finalAsset: round(finalAsset),
    totalProfit: round(totalProfit),
    returnRate: round(totalProfit / totalInvested),
    maxDrawdown: round(maxDrawdown(curve.map((point) => point.asset)))
  };
}

function maxDrawdown(values) {
  let peak = 0;
  let worst = 0;
  for (const value of values) {
    peak = Math.max(peak, value);
    if (peak > 0) {
      worst = Math.min(worst, (value - peak) / peak);
    }
  }
  return Math.abs(worst);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * dayMs);
}

function firstDayNextMonth(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

function dayOfWeekMondayBased(date) {
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function round(value) {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

