import assert from "node:assert/strict";
import test from "node:test";

import { runBacktest } from "../src/backtest.js";
import { ValidationError } from "../src/funds.js";

const records = [
  { date: "2024-01-02", nav: 1.0 },
  { date: "2024-01-03", nav: 1.1 },
  { date: "2024-01-08", nav: 1.2 },
  { date: "2024-02-01", nav: 1.3 },
  { date: "2024-02-05", nav: 1.1 }
];

test("monthly contribution rolls to the next trading day", () => {
  const result = runBacktest({
    fundCode: "110022",
    amount: 100,
    frequency: "monthly",
    startDate: "2024-01-01",
    endDate: "2024-02-05",
    records
  });

  assert.equal(result.contributions[0].scheduled_date, "2024-01-01");
  assert.equal(result.contributions[0].trade_date, "2024-01-02");
  assert.equal(result.contributions[1].trade_date, "2024-02-01");
  assert.equal(result.metrics.dca.totalInvested, 200);
  assert.equal(typeof result.metrics.dca.maxDrawdown, "number");
});

test("weekly contribution uses Monday", () => {
  const result = runBacktest({
    fundCode: "110022",
    amount: 100,
    frequency: "weekly",
    startDate: "2024-01-03",
    endDate: "2024-01-08",
    records
  });

  assert.equal(result.contributions.length, 1);
  assert.equal(result.contributions[0].scheduled_date, "2024-01-08");
});

test("invalid inputs are rejected", () => {
  assert.throws(
    () =>
      runBacktest({
        fundCode: "110022",
        amount: 0,
        frequency: "monthly",
        startDate: "2024-01-01",
        endDate: "2024-01-02",
        records
      }),
    ValidationError
  );
  assert.throws(
    () =>
      runBacktest({
        fundCode: "999999",
        amount: 100,
        frequency: "monthly",
        startDate: "2024-01-01",
        endDate: "2024-01-02",
        records
      }),
    ValidationError
  );
  assert.throws(
    () =>
      runBacktest({
        fundCode: "110022",
        amount: 100,
        frequency: "daily",
        startDate: "2024-01-01",
        endDate: "2024-01-02",
        records
      }),
    ValidationError
  );
});

