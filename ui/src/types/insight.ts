export type ClaimType = "fact" | "bank_analytics" | "ai_inference";
export type SourceType = "news" | "bank_analytics" | "client_data";
export type InsightStatus = "ok" | "partial" | "error";

// --- Trace работы агента (шаги для анимации в чате) ---
export type AgentState =
  | "load_news"
  | "plan"
  | "fetch_profile"
  | "fetch_analytics"
  | "rank"
  | "interpret"
  | "critic"
  | "done"
  | "failed";

export interface TraceStep {
  state: AgentState;
  /** Подпись из mok_trace, если шаг взят оттуда. Иначе чат берёт свою. */
  label_ru?: string;
  started_at: string;                    // ISO
  duration_ms: number;
  summary: string;                       // что сделал агент на этом шаге
  result_status: string;
  tools_called: string[];
  llm_usage: Record<string, unknown>;
}

export interface Source {
  id: string;               // "src_1"
  type: SourceType;
  title: string;
  url: string | null;
  published_at?: string | null; // ISO; у источников без даты приходит null
  snippet?: string;         // кусок текста для подсветки
}

export interface Section {
  text: string;
  claim_type: ClaimType;    // для цветовой метки на карточке
  citations: string[];      // -> Source.id
}

/** Денежная оценка влияния. amount_rub = null, пока не хватает данных клиента. */
export interface Impact {
  amount_rub: number | null;
  period: string;                       // "квартал", "год"
  type: "risk" | "opportunity" | "neutral";
  formula: string | null;
  needs_data: boolean;
  data_required_hint?: string | null;   // что запросить у клиента
}

/** Шаг цепочки «событие → компания → эффект». */
export interface ImpactStep {
  step: number;
  title: string;
  description: string;
}

export interface InsightCard {
  insight_id: string;
  title: string;            // заголовок новости
  source_type: "external_news" | "alfa_analytics";
  published_at: string;
  relevance_score: number;  // 0..1, для сортировки/бейджа
  has_bank_perspective: boolean;
  risks_count: number;
  opportunities_count: number;
  preview: string;          // 1–2 предложения для карточки ленты
  impact?: Impact;                  // поля может не быть
  matched_features?: string[];      // поля может не быть
}

export interface InsightDetail {
  schema_version: "1.0.0";
  status: InsightStatus;
  generated_at: string;
  warnings: string[];
  insight: {
    insight_id: string;
    client_context: {
      client_id: string;
      company_name: string;
      industry: string;
      products: string[];           // ["Кредит", "РКО", "Депозит"]
    };
    event: {
      event_id: string;
      title: string;
      source_url: string | null;
      /** Название издания (для готовых демо-разборов), если известно. */
      source_name?: string | null;
      source_type: "external_news" | "alfa_analytics";
      published_at: string;
      summary: string;
      key_facts: string[];          // маркированный список "что произошло"
    };
    relevance: {
      score: number;
      reasoning: string;            // "почему это важно для компании"
      matched_features?: string[];  // коды признаков; поля может не быть
    };
    impact?: Impact;                // поля может не быть -> блок скрываем
    impact_chain?: ImpactStep[];    // поля может не быть -> карту скрываем
    interpretation: {
      why_it_matters: Section;
      risks: Section[];
      opportunities: Section[];
      actions: Section[];
    };
    bank_perspective: {
      analysis: string;
      source_url?: string | null;
      source_title?: string | null;
    } | null;                       // null -> серый блок «Позиции банка нет»
    ai_summary: {
      text: string;
      model: string;                // "deepseek-v4.1-flash"
      disclaimer: string;           // фикс. строка с бэка
    };
    sources: Source[];
  };
}

/** Расход модели на одном шаге. В моке бывает пустой объект — тогда поля нет. */
export interface LlmUsage {
  model: string;
  purpose: string;
  input_tokens: number;
  output_tokens: number;
  cost_rub: number;
  attempt: number;
}

/** Один прогон агента: mok_trace_001.json. Это не шаги чата (TraceStep). */
export interface InsightTraceStep {
  index: number;
  state: string;
  label_ru: string;
  icon: string;
  started_at: string;
  duration_ms: number;
  summary: string;
  result_status: string;
  tools_called: string[];
  llm_usage: Partial<LlmUsage>;
}

export interface InsightTrace {
  schema_version: "1.0.0";
  total_duration_ms: number;
  total_cost_rub: number;
  steps: InsightTraceStep[];
}