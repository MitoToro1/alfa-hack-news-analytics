// Коды признаков компании из контракта бэка → короткий текст для чипов «Совпало».
// Неизвестный код показываем как есть.

const FEATURE_LABELS: Record<string, string> = {
  CL_PRODUCT_LOA_MARK: "Кредит",
  CL_PRODUCT_LEA_MARK: "Лизинг",
  CL_PRODUCT_DEP_MARK: "Депозит",
  CL_PRODUCT_RKO_MARK: "РКО",
  CL_PRODUCT_GAR_MARK: "Банковские гарантии",
  CL_PRODUCT_ZPP_MARK: "Зарплатный проект",
  FTS_FLAG: "ВЭД",
  FACTORING_MARK: "Факторинг",
};

export function featureLabel(code: string): string {
  return FEATURE_LABELS[code] ?? code;
}
