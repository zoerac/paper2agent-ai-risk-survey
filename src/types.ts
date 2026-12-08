// Shared TypeScript types mirroring the backend Pydantic schemas (SPEC §3) and
// the FastAPI contract in tmp/brief-web.md.

export type CharSpan = [number, number];

export type Stance = "SUPPORT" | "REFUTE" | "QUALIFY" | "RELATED" | "IRRELEVANT";
export type UiBucket = "support" | "oppose_or_qualify" | "related" | "irrelevant";
export type AnalysisMode = "isolated" | "joint";

export type ExtractionStatus =
  | "ok"
  | "no_extractable_claim"
  | "truncated_abstract"
  | "failed"
  | "not_extracted"
  | (string & {});

export interface Health {
  status: string;
  papers_count: number;
  extracted_count: number;
  llm_provider: string;
  llm_model: string;
}

export interface PaperListItem {
  paper_id: string;
  original_id: string;
  title: string;
  abstract_preview: string;
  paper_type: string;
  abstract_len: number;
  exact_duplicate_group: string | null;
  quality_flags: string[];
  has_claims: boolean;
  claims_count: number;
}

export interface PaperListResponse {
  total: number;
  page: number;
  page_size: number;
  items: PaperListItem[];
}

export interface Sentence {
  sid: string;
  section_label: string | null;
  text: string;
  char_span: CharSpan;
}

export interface ScopeCondition {
  population: string;
  domain: string;
  ai_artifact: string;
  moderator_or_boundary: string;
}

export interface Provenance {
  sent_ids: string[];
  verbatim_quote: string;
  char_span: CharSpan;
}

export interface NanoClaimItem {
  claim_id: string;
  assertion: string;
  assertion_zh: string;
  claim_type: string;
  polarity_or_direction: string;
  scope_condition: ScopeCondition;
  provenance: Provenance;
}

export interface Extraction {
  extraction_status: ExtractionStatus;
  claims: NanoClaimItem[];
}

export interface PaperDetail {
  paper_id: string;
  original_id: string;
  title: string;
  abstract: string;
  paper_type: string;
  fairness_privacy_method: boolean;
  object_is_social: boolean;
  abstract_len: number;
  exact_duplicate_group: string | null;
  quality_flags: string[];
  sentences: Sentence[];
  extraction: Extraction | null;
}

export interface Preset {
  id: string;
  name_zh: string;
  description_zh: string;
  viewpoint: string;
  paper_ids: string[];
}

export interface PresetsResponse {
  presets: Preset[];
}

export interface AnalyzeRequest {
  paper_ids: string[];
  viewpoint: string;
  mode: AnalysisMode;
  use_mock?: boolean;
}

export interface Evidence {
  sent_ids: string[];
  verbatim_quote: string;
  char_span: CharSpan;
  span_verified: boolean;
}

export interface StanceAssessment {
  paper_id: string;
  title: string;
  paper_type: string;
  stance: Stance;
  ui_bucket: UiBucket;
  confidence: number;
  summary_zh: string;
  scope_summary: string;
  matched_claim_ids: string[];
  evidence: Evidence[];
}

export interface DisagreementAxis {
  axis_type: string;
  description_zh: string;
  paper_ids: string[];
}

export interface ConflictAnalysis {
  has_conflict: boolean;
  conflict_summary_zh: string;
  disagreement_axes: DisagreementAxis[];
}

export interface RunMetrics {
  span_resolvability_rate: number;
  total_llm_calls: number;
  latency_ms: number;
}

export interface ConflictReport {
  run_id: string;
  created_at?: string | null;
  mode: AnalysisMode;
  viewpoint: string;
  input_paper_ids: string[];
  warnings: string[];
  assessments: StanceAssessment[];
  buckets: Record<UiBucket, string[]>;
  conflict_analysis: ConflictAnalysis;
  metrics: RunMetrics;
}

export interface RunSummary {
  run_id: string;
  created_at: string;
  mode: AnalysisMode;
  viewpoint: string;
  input_paper_ids: string[];
  has_conflict: boolean;
  span_resolvability_rate: number;
}

export interface RunsResponse {
  runs: RunSummary[];
}

/** Minimal metadata the basket needs; filled from list items or details. */
export interface PaperMeta {
  paper_id: string;
  title: string;
  paper_type: string;
  abstract_len: number;
  exact_duplicate_group: string | null;
  quality_flags: string[];
  has_claims?: boolean;
}

/** What the provenance inspector is currently pointing at. */
export interface ProvenanceFocus {
  paperId: string;
  /** Exact [start, end) offsets into the raw abstract to strongly highlight. */
  span?: CharSpan;
  sentIds?: string[];
  quote?: string;
  /** Where the focus came from — used to mark the active card / claim. */
  source?: "evidence" | "claim" | "chip" | "basket";
  /** Unique key so re-clicking the same span re-triggers scrolling. */
  key: string;
}

export type DetailState =
  | { status: "loading" }
  | { status: "ok"; data: PaperDetail }
  | { status: "error"; message: string };
