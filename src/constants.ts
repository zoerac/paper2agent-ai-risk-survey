import type { PaperMeta, Preset, Stance, UiBucket } from "./types";

export const MIN_PAPERS = 1;
export const MAX_PAPERS = 10;
export const RECOMMENDED_PAPERS = 5;
export const TRUNCATED_THRESHOLD = 80;

export interface StanceMeta {
  label: string;
  zh: string;
  /** Badge classes (text + background + border). */
  badge: string;
  /** Solid accent used for card left rules / dots. */
  rule: string;
  dot: string;
  /** Highlight classes used for evidence spans inside the abstract. */
  soft: string;
  strong: string;
}

// Colour semantics from the brief. Full class strings are spelled out so the
// Tailwind scanner picks them up.
export const STANCE_META: Record<Stance, StanceMeta> = {
  SUPPORT: {
    label: "Support",
    zh: "支持",
    badge: "text-[#0F766E] bg-[#ECFDF5] border-[#0F766E]/25",
    rule: "border-l-[#0F766E]",
    dot: "bg-[#0F766E]",
    soft: "bg-[#ECFDF5] decoration-[#0F766E]/40",
    strong: "bg-[#A7F3D0] ring-[#0F766E]",
  },
  REFUTE: {
    label: "Refute",
    zh: "反驳",
    badge: "text-[#B91C1C] bg-[#FEF2F2] border-[#B91C1C]/25",
    rule: "border-l-[#B91C1C]",
    dot: "bg-[#B91C1C]",
    soft: "bg-[#FEF2F2] decoration-[#B91C1C]/40",
    strong: "bg-[#FECACA] ring-[#B91C1C]",
  },
  QUALIFY: {
    label: "Qualify",
    zh: "附条件",
    badge: "text-[#B45309] bg-[#FFFBEB] border-[#B45309]/25",
    rule: "border-l-[#B45309]",
    dot: "bg-[#B45309]",
    soft: "bg-[#FFFBEB] decoration-[#B45309]/40",
    strong: "bg-[#FDE68A] ring-[#B45309]",
  },
  RELATED: {
    label: "Related",
    zh: "相关",
    badge: "text-[#4338CA] bg-[#EEF2FF] border-[#4338CA]/25",
    rule: "border-l-[#4338CA]",
    dot: "bg-[#4338CA]",
    soft: "bg-[#EEF2FF] decoration-[#4338CA]/40",
    strong: "bg-[#C7D2FE] ring-[#4338CA]",
  },
  IRRELEVANT: {
    label: "Irrelevant",
    zh: "无关",
    badge: "text-zinc-500 bg-zinc-100 border-zinc-300",
    rule: "border-l-zinc-300",
    dot: "bg-zinc-400",
    soft: "bg-zinc-100 decoration-zinc-400/40",
    strong: "bg-zinc-300 ring-zinc-500",
  },
};

/** Highlight used for NanoClaim provenance (no stance attached). */
export const CLAIM_HIGHLIGHT = {
  soft: "bg-[#F3EFE6]",
  strong: "bg-[#E9DFC8] ring-[#18181B]",
};

/** Deterministic stance → three-column mapping (SPEC §3.3). */
export const STANCE_TO_BUCKET: Record<Stance, UiBucket> = {
  SUPPORT: "support",
  REFUTE: "oppose_or_qualify",
  QUALIFY: "oppose_or_qualify",
  RELATED: "related",
  IRRELEVANT: "irrelevant",
};

export const BUCKET_META: Record<UiBucket, { title: string; en: string; hint: string }> = {
  support: { title: "支持", en: "SUPPORT", hint: "论断与观点 Q 方向一致" },
  oppose_or_qualify: {
    title: "不支持与附条件",
    en: "REFUTE + QUALIFY",
    hint: "直接反驳 / 零效应证伪 / 附条件成立或反转边界",
  },
  related: { title: "相关", en: "RELATED", hint: "同主题但未对 Q 表态（如因果角色不同）" },
  irrelevant: { title: "无关", en: "IRRELEVANT", hint: "保留以便审计，不参与分歧归因" },
};

export const PAPER_TYPES: { value: string; zh: string }[] = [
  { value: "empirical_quantitative", zh: "定量实证" },
  { value: "review", zh: "综述" },
  { value: "empirical_qualitative_or_case", zh: "定性/案例" },
  { value: "theoretical_conceptual", zh: "理论概念" },
  { value: "normative_or_policy", zh: "规范/政策" },
  { value: "unclear", zh: "不明确" },
  { value: "other", zh: "其他" },
];

const PAPER_TYPE_ZH: Record<string, string> = Object.fromEntries(
  PAPER_TYPES.map((t) => [t.value, t.zh]),
);

export function paperTypeZh(t: string | null | undefined): string {
  if (!t) return "—";
  return PAPER_TYPE_ZH[t] ?? t;
}

export const AXIS_TYPE_ZH: Record<string, string> = {
  operationalization_or_artifact: "操作化定义 / AI 制品差异",
  operationalization: "操作化定义 / 拟人化层面",
  boundary_or_moderator: "适用前提 / 调节边界",
  scope_or_moderator: "适用情境 / 调节边界",
  causal_role_or_construct: "因果角色 / 构念口径",
  causal_role: "因果角色差异",
  empirical_direction: "实证方向分歧",
  empirical_contradiction: "实证结论冲突",
  normative_or_definition: "规范前提 / 定义口径",
  population_or_context: "样本与情境",
  method_or_design: "研究设计",
};

export function axisTypeZh(t: string): string {
  return AXIS_TYPE_ZH[t] ?? t.replace(/_/g, " ");
}

export const CLAIM_TYPE_ZH: Record<string, string> = {
  empirical_finding: "实证发现",
  null_or_negative_finding: "零效应/负向发现",
  conceptual_or_definition: "概念/定义",
  normative_or_policy: "规范/政策",
  review_synthesis: "综述归纳",
  methodological: "方法学",
};

export const SCOPE_FIELDS: { key: "population" | "domain" | "ai_artifact" | "moderator_or_boundary"; zh: string }[] = [
  { key: "population", zh: "样本" },
  { key: "domain", zh: "领域" },
  { key: "ai_artifact", zh: "AI 制品" },
  { key: "moderator_or_boundary", zh: "调节/边界" },
];

export const WARNING_ZH: Record<string, string> = {
  exact_duplicate_pair: "同时选入了完全重复的记录（标题与摘要一致）",
  truncated_abstract: "含截断/无结论摘要，将返回 insufficient_abstract 而非编造引证",
  insufficient_abstract: "摘要信息不足，未生成引证",
};

export function warningZh(w: string): string {
  const [code, ...rest] = w.split(":");
  const zh = WARNING_ZH[code.trim()];
  if (!zh) return w;
  return rest.length ? `${zh}（${rest.join(":").trim()}）` : zh;
}

/** Built-in fallback for Golden Fixture #1 (SPEC §6.1) if /api/presets is unavailable. */
export const FALLBACK_PRESETS: Preset[] = [
  {
    id: "golden_anthropomorphism_trust",
    name_zh: "黄金样例：拟人化与信任（5 篇）",
    description_zh:
      "正向提升 · 恐怖谷负向 · 零效应 · 情绪反转边界 · 因果角色不同 —— 用于验证分歧保留与 Span 100% 溯源。",
    viewpoint:
      "Enhancing the anthropomorphism (human-likeness) of AI agents increases user trust.",
    paper_ids: ["ss_15", "ss_875", "ss_3563", "ss_435", "ss_112"],
  },
];

export function isTruncated(meta: Pick<PaperMeta, "quality_flags" | "abstract_len"> | undefined): boolean {
  if (!meta) return false;
  return (
    meta.quality_flags.includes("truncated_abstract") ||
    (meta.abstract_len > 0 && meta.abstract_len < TRUNCATED_THRESHOLD)
  );
}

export const QUALITY_FLAG_ZH: Record<string, string> = {
  structured_headings: "结构化摘要",
  truncated_abstract: "截断摘要",
  html_tags: "含 HTML",
  latex: "含 LaTeX",
  exact_duplicate: "完全重复",
  same_title_diff_abstract: "同名异文",
  upstream_span_mismatch: "上游 span 漂移",
};

export function qualityFlagZh(f: string): string {
  return QUALITY_FLAG_ZH[f] ?? f;
}
