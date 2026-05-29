import assert from "node:assert/strict";
import test from "node:test";

import { parseApiPayload, parseRecords } from "../src/dataSource.js";

test("parse EastMoney table records", () => {
  const html = `
    <table>
      <tr><th>净值日期</th><th>单位净值</th><th>累计净值</th><th>日增长率</th></tr>
      <tr><td>2024-01-02</td><td>1.2345</td><td>2.3456</td><td>1.23%</td></tr>
    </table>
  `;

  const records = parseRecords(html);

  assert.equal(records[0].date, "2024-01-02");
  assert.equal(records[0].nav, 1.2345);
  assert.equal(records[0].acc_nav, 2.3456);
  assert.equal(records[0].daily_return, 0.0123);
});

test("parse EastMoney JavaScript payload metadata", () => {
  const payload = parseApiPayload(
    `var apidata={ content:"<table><tr><td>2024-01-02</td><td>1.0000</td><td>1.0000</td><td>0.00%</td></tr></table>",records:1,pages:2,curpage:1};`
  );

  assert.equal(payload.records, 1);
  assert.equal(payload.pages, 2);
  assert.match(payload.content, /2024-01-02/);
});
