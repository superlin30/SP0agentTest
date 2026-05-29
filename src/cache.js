import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { EastMoneyDataSource, FundDataError } from "./dataSource.js";
import { requireFund } from "./funds.js";

export class CacheError extends Error {
  constructor(message) {
    super(message);
    this.name = "CacheError";
  }
}

export const defaultDataDir = path.join("data", "funds");

export function cachePath(code, dataDir = defaultDataDir) {
  return path.join(dataDir, `${code}.json`);
}

export async function loadCache(code, dataDir = defaultDataDir) {
  try {
    return JSON.parse(await readFile(cachePath(code, dataDir), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new CacheError(`no local cache for fund ${code}`);
    }
    throw new CacheError(`invalid local cache for fund ${code}: ${error.message}`);
  }
}

export async function saveCache(payload, dataDir = defaultDataDir) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(
    cachePath(payload.code, dataDir),
    `${JSON.stringify(payload, null, 2)}\n`,
    "utf8"
  );
}

export async function refreshOrLoad({
  code,
  startDate,
  endDate,
  dataSource = new EastMoneyDataSource(),
  dataDir = defaultDataDir
}) {
  const fund = requireFund(code);
  try {
    const records = await dataSource.fetchRecords(code, startDate, endDate);
    if (!records.length) {
      throw new FundDataError(`no net value records returned for ${code}`);
    }
    const payload = {
      code,
      name: fund.name,
      source: dataSource.sourceName,
      updated_at: new Date().toISOString(),
      records
    };
    await saveCache(payload, dataDir);
    return { payload, dataStatus: "network" };
  } catch (error) {
    if (!(error instanceof FundDataError)) {
      throw error;
    }
    return { payload: await loadCache(code, dataDir), dataStatus: "cache" };
  }
}

