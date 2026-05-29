import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { CacheError, refreshOrLoad, saveCache } from "../src/cache.js";
import { FundDataError } from "../src/dataSource.js";

test("network success updates cache", async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "fund-cache-"));
  try {
    const result = await refreshOrLoad({
      code: "110022",
      startDate: "2024-01-01",
      endDate: "2024-01-31",
      dataDir,
      dataSource: {
        sourceName: "test",
        async fetchRecords() {
          return [{ date: "2024-01-02", nav: 1, acc_nav: 1, daily_return: null }];
        }
      }
    });

    assert.equal(result.dataStatus, "network");
    assert.equal(result.payload.records[0].nav, 1);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("network failure falls back to cache", async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "fund-cache-"));
  try {
    await saveCache(
      {
        code: "110022",
        name: "易方达消费行业股票A",
        source: "test",
        updated_at: "2024-01-01T00:00:00.000Z",
        records: [{ date: "2024-01-02", nav: 1 }]
      },
      dataDir
    );

    const result = await refreshOrLoad({
      code: "110022",
      startDate: "2024-01-01",
      endDate: "2024-01-31",
      dataDir,
      dataSource: {
        sourceName: "test",
        async fetchRecords() {
          throw new FundDataError("network down");
        }
      }
    });

    assert.equal(result.dataStatus, "cache");
    assert.equal(result.payload.code, "110022");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("network failure without cache returns clear error", async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "fund-cache-"));
  try {
    await assert.rejects(
      refreshOrLoad({
        code: "110022",
        startDate: "2024-01-01",
        endDate: "2024-01-31",
        dataDir,
        dataSource: {
          sourceName: "test",
          async fetchRecords() {
            throw new FundDataError("network down");
          }
        }
      }),
      CacheError
    );
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

