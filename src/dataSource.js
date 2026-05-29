export class FundDataError extends Error {
  constructor(message) {
    super(message);
    this.name = "FundDataError";
  }
}

export class EastMoneyDataSource {
  constructor() {
    this.sourceName = "eastmoney";
    this.baseUrl = "https://fund.eastmoney.com/f10/F10DataApi.aspx";
  }

  async fetchRecords(code, startDate, endDate) {
    let page = 1;
    let pages = 1;
    const byDate = new Map();

    while (page <= pages) {
      const payload = await this.#fetchPage(code, startDate, endDate, page);
      pages = Number(payload.pages || 1);
      for (const record of parseRecords(payload.content || "")) {
        byDate.set(record.date, record);
      }
      page += 1;
    }

    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  async #fetchPage(code, startDate, endDate, page) {
    const params = new URLSearchParams({
      type: "lsjz",
      code,
      page: String(page),
      per: "200",
      sdate: startDate,
      edate: endDate
    });
    let response;
    try {
      response = await fetch(`${this.baseUrl}?${params}`, {
        headers: { "user-agent": "fund-dca-backtest-api/1.0" },
        signal: AbortSignal.timeout(15000)
      });
    } catch (error) {
      throw new FundDataError(`failed to fetch EastMoney data for ${code}: ${error.message}`);
    }
    if (!response.ok) {
      throw new FundDataError(`EastMoney returned HTTP ${response.status}`);
    }
    return parseApiPayload(await response.text());
  }
}

export function parseApiPayload(text) {
  const contentMatch = text.match(/content:"([\s\S]*?)",records:/);
  if (!contentMatch) {
    throw new FundDataError("unexpected EastMoney response format");
  }
  return {
    content: contentMatch[1].replace(/\\"/g, '"'),
    records: Number(text.match(/records:(\d+)/)?.[1] || 0),
    pages: Number(text.match(/pages:(\d+)/)?.[1] || 1),
    curpage: Number(text.match(/curpage:(\d+)/)?.[1] || 1)
  };
}

export function parseRecords(html) {
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => match[1]);
  const records = [];
  for (const row of rows) {
    const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)]
      .map((match) => decodeHtml(stripTags(match[1])).trim().replace(/\s+/g, " "));
    if (cells.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(cells[0])) {
      continue;
    }
    const nav = toNumber(cells[1]);
    if (!nav) {
      continue;
    }
    records.push({
      date: cells[0],
      nav,
      acc_nav: toNumber(cells[2]),
      daily_return: cells[3] ? toPercent(cells[3]) : null
    });
  }
  return records;
}

function stripTags(value) {
  return value.replace(/<[^>]+>/g, "");
}

function decodeHtml(value) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
}

function toNumber(value) {
  const clean = value.trim();
  if (!clean || clean === "--") {
    return null;
  }
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : null;
}

function toPercent(value) {
  const clean = value.trim().replace("%", "");
  if (!clean || clean === "--") {
    return null;
  }
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed / 100 : null;
}
