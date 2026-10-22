// Коды признаков компании из контракта бэка → короткий текст для «Совпало».
// Неизвестный код показываем как есть.

const FEATURE_LABELS: Record<string, string> = {
  CL_PRODUCT_LOA_MARK: "кредит",
  CL_PRODUCT_LEA_MARK: "лизинг",
  CL_PRODUCT_DEP_MARK: "депозит",
  CL_PRODUCT_RKO_MARK: "РКО",
  CL_PRODUCT_GAR_MARK: "гарантии",
  CL_PRODUCT_ZPP_MARK: "зарплатный проект",
  FTS_FLAG: "ВЭД/ФТС",
  FACTORING_MARK: "факторинг",
};

export function featureLabel(code: string): string {
  return FEATURE_LABELS[code] ?? code;
}
