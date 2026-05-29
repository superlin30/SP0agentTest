# 基金定投回测工具后端

无外部依赖的 Node.js 后端，提供固定基金列表、东方财富历史净值拉取、本地 JSON 缓存和定投/一次性买入回测计算。

## API

- `GET /funds`
- `GET /funds/{code}/nav?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&refresh=true`
- `POST /backtests`

`POST /backtests` 请求体：

```json
{
  "fundCode": "110022",
  "amount": 1000,
  "frequency": "monthly",
  "startDate": "2024-01-01",
  "endDate": "2024-12-31"
}
```

运行：

```powershell
npm start
```

测试：

```powershell
npm test
```

缓存文件保存在 `data/funds/{code}.json`，字段包含 `code`、`name`、`source`、`updated_at`、`records`。
