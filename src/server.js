import http from "node:http";
import { fileURLToPath } from "node:url";

import { runBacktest, parseDate } from "./backtest.js";
import { CacheError, loadCache, refreshOrLoad } from "./cache.js";
import { funds, requireFund, ValidationError } from "./funds.js";

export function createServer() {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      if (request.method === "GET" && url.pathname === "/funds") {
        return sendJson(response, 200, { funds });
      }

      const navMatch = url.pathname.match(/^\/funds\/([^/]+)\/nav$/);
      if (request.method === "GET" && navMatch) {
        const code = navMatch[1];
        requireFund(code);
        const startDate = requireQuery(url, "startDate");
        const endDate = requireQuery(url, "endDate");
        const start = parseDate(startDate, "startDate");
        const end = parseDate(endDate, "endDate");
        if (start > end) {
          throw new ValidationError("startDate must be on or before endDate");
        }
        const refresh = url.searchParams.get("refresh") !== "false";
        const result = refresh
          ? await refreshOrLoad({ code, startDate, endDate })
          : { payload: await loadCache(code), dataStatus: "cache" };
        return sendJson(response, 200, { dataStatus: result.dataStatus, fund: result.payload });
      }

      if (request.method === "POST" && url.pathname === "/backtests") {
        const body = await readJson(request);
        const startDate = body.startDate;
        const endDate = body.endDate;
        parseDate(startDate, "startDate");
        parseDate(endDate, "endDate");
        const { payload, dataStatus } = await refreshOrLoad({
          code: body.fundCode,
          startDate,
          endDate
        });
        const result = runBacktest({ ...body, records: payload.records });
        return sendJson(response, 200, { ...result, dataStatus });
      }

      sendJson(response, 404, { error: "not_found", message: "route not found" });
    } catch (error) {
      if (error instanceof ValidationError) {
        return sendJson(response, 400, { error: "validation_error", message: error.message });
      }
      if (error instanceof CacheError) {
        return sendJson(response, 503, { error: "cache_error", message: error.message });
      }
      sendJson(response, 500, { error: "internal_error", message: error.message });
    }
  });
}

function requireQuery(url, key) {
  const value = url.searchParams.get(key);
  if (!value) {
    throw new ValidationError(`${key} is required`);
  }
  return value;
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(new ValidationError("request body must be JSON"));
      }
    });
    request.on("error", reject);
  });
}

function sendJson(response, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": body.length
  });
  response.end(body);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8000);
  createServer().listen(port, "127.0.0.1", () => {
    console.log(`Fund backtest API listening on http://127.0.0.1:${port}`);
  });
}
