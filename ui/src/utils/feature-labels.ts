// Коды matched_features → короткий русский для «Совпало».
// Неизвестного кода на экране нет.

const FEATURE_LABELS: Record<string, string> = {
  CL_PRODUCT_LOA_MARK: "кредит",
  CL_PRODUCT_LEA_MARK: "лизинг",
  CL_PRODUCT_DEP_MARK: "депозит",
  CL_PRODUCT_RKO_MARK: "РКО",
  CL_PRODUCT_GAR_MARK: "гарантии",
  CL_PRODUCT_ZPP_MARK: "зарплатный проект",
  FTS_FLAG: "ВЭД/ФТС",
  FACTORING_MARK: "факторинг",
  HIGH_TECH_WHOLESALE: "оптовая торговля техникой",
  FOREIGN_SUPPLY_CHAIN: "зарубежные поставки",
  INDUSTRY_CONSTRUCTION: "строительство",
  HIGH_REVENUE_32B: "выручка от 32 млрд",
  CORP_TAX_SENSITIVITY: "чувствительность к налогу на прибыль",
};

export function featureLabel(code: string): string | null {
  const label = FEATURE_LABELS[code];
  return label ? label : null;
}
