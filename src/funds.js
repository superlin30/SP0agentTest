export const funds = [
  { code: "110022", name: "易方达消费行业股票A" },
  { code: "161725", name: "招商中证白酒指数A" },
  { code: "005827", name: "易方达蓝筹精选混合" },
  { code: "000008", name: "嘉实中证500ETF联接A" },
  { code: "000311", name: "景顺长城沪深300指数增强A" },
  { code: "001938", name: "中欧时代先锋股票A" },
  { code: "003096", name: "中欧医疗健康混合C" },
  { code: "005918", name: "天弘沪深300ETF联接C" },
  { code: "070032", name: "嘉实优化红利混合A" },
  { code: "001632", name: "天弘中证食品饮料ETF联接C" },
  { code: "012922", name: "易方达全球成长精选混合(QDII)C(人民币份额)" }
];

export const fundByCode = new Map(funds.map((fund) => [fund.code, fund]));

export function requireFund(code) {
  const fund = fundByCode.get(code);
  if (!fund) {
    throw new ValidationError(`unknown fund code: ${code}`);
  }
  return fund;
}

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

