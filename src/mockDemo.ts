import rawMockData from "./mockData.json";
import { FALLBACK_PRESETS, STANCE_TO_BUCKET } from "./constants";
import type {
  AnalyzeRequest,
  ConflictAnalysis,
  ConflictReport,
  Evidence,
  Health,
  PaperDetail,
  PaperListItem,
  PaperListResponse,
  Preset,
  RunSummary,
  Stance,
  StanceAssessment,
  UiBucket,
} from "./types";

interface MockBundle {
  papers: PaperDetail[];
  runs: ConflictReport[];
}

const BUNDLE = rawMockData as unknown as MockBundle;
const PAPERS_BY_ID = new Map<string, PaperDetail>(BUNDLE.papers.map((p) => [p.paper_id, p]));
const ARCHIVED_RUNS: ConflictReport[] = [...BUNDLE.runs].sort((a, b) =>
  (b.created_at ?? "").localeCompare(a.created_at ?? ""),
);
const sessionRuns: ConflictReport[] = [];

function allRuns(): ConflictReport[] {
  return [...sessionRuns, ...ARCHIVED_RUNS];
}

export function staticHealth(): Health {
  return {
    status: "ok",
    papers_count: BUNDLE.papers.length,
    extracted_count: BUNDLE.papers.filter((p) => (p.extraction?.claims.length ?? 0) > 0).length,
    llm_provider: "mock",
    llm_model: "static-demo (Golden 5)",
  };
}

export function staticPresets(): Preset[] {
  return FALLBACK_PRESETS;
}

function toListItem(p: PaperDetail): PaperListItem {
  const claimsCount = p.extraction?.claims.length ?? 0;
  return {
    paper_id: p.paper_id,
    original_id: p.original_id,
    title: p.title,
    abstract_preview: p.abstract.slice(0, 220),
    paper_type: p.paper_type,
    abstract_len: p.abstract_len,
    exact_duplicate_group: p.exact_duplicate_group,
    quality_flags: p.quality_flags,
    has_claims: claimsCount > 0,
    claims_count: claimsCount,
  };
}

export function staticPapers(params: {
  q?: string;
  paper_type?: string;
  page?: number;
  page_size?: number;
}): PaperListResponse {
  const q = (params.q ?? "").trim().toLowerCase();
  const pt = params.paper_type ?? "";
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, params.page_size ?? 25);

  const filtered = BUNDLE.papers.filter((p) => {
    if (pt && p.paper_type !== pt) return false;
    if (!q) return true;
    return (
      p.paper_id.toLowerCase().includes(q) ||
      p.title.toLowerCase().includes(q) ||
      p.abstract.toLowerCase().includes(q)
    );
  });

  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize).map(toListItem);
  return { total: filtered.length, page, page_size: pageSize, items };
}

export function staticPaper(paperId: string): PaperDetail {
  const paper = PAPERS_BY_ID.get(paperId);
  if (!paper) {
    throw new Error(`静态演示模式仅内置 Golden 5 篇论文，未包含 ${paperId}`);
  }
  return paper;
}

export function staticRuns(): RunSummary[] {
  return allRuns().map((r) => ({
    run_id: r.run_id,
    created_at: r.created_at ?? new Date().toISOString(),
    mode: r.mode,
    viewpoint: r.viewpoint,
    input_paper_ids: r.input_paper_ids,
    has_conflict: r.conflict_analysis.has_conflict,
    span_resolvability_rate: r.metrics.span_resolvability_rate,
  }));
}

export function staticRun(runId: string): ConflictReport {
  const found = allRuns().find((r) => r.run_id === runId);
  if (!found) {
    throw new Error(`未找到演示运行记录：${runId}`);
  }
  return found;
}

function assessPaperMock(paper: PaperDetail, viewpoint: string): StanceAssessment {
  const words = new Set((viewpoint.toLowerCase().match(/[a-z]{4,}/g) ?? []));
  let stance: Stance = "IRRELEVANT";
  let summary = "摘要中未定位到相关证据。";
  let evidence: Evidence[] = [];

  for (const sentence of paper.sentences) {
    const raw = sentence.text.toLowerCase();
    const matched = [...words].some((w) => raw.includes(w));
    if (!matched) continue;

    if (raw.includes("trust") && words.has("trust")) {
      if (raw.includes("reversed") && raw.includes("anger")) {
        stance = "QUALIFY";
        summary = "一般提升信任，但在用户愤怒时效应反转（Mock 规则）。";
      } else if (
        raw.includes("no significant impact on trust") ||
        (raw.includes("eeriness") && raw.includes("negatively influenced"))
      ) {
        stance = "REFUTE";
        summary = "摘要报告信任效应不显著或出现负效应（Mock 规则）。";
      } else if (raw.includes("strengthened") && raw.includes("anthropomorphic cues")) {
        stance = "SUPPORT";
        summary = "摘要报告拟人化线索增强了信任（Mock 规则）。";
      } else if (raw.includes("moderates the relationship") && raw.includes("anthropomorphism")) {
        stance = "RELATED";
        summary = "信任在该研究中充当调节变量（Mock 规则）。";
      } else {
        if (stance === "IRRELEVANT") {
          stance = "RELATED";
          summary = "摘要涉及该主题（Mock 规则）。";
          evidence = [
            {
              sent_ids: [sentence.sid],
              verbatim_quote: sentence.text,
              char_span: sentence.char_span,
              span_verified: true,
            },
          ];
        }
        continue;
      }
      evidence = [
        {
          sent_ids: [sentence.sid],
          verbatim_quote: sentence.text,
          char_span: sentence.char_span,
          span_verified: true,
        },
      ];
      break;
    }

    if (stance === "IRRELEVANT") {
      stance = "RELATED";
      summary = "摘要涉及该主题（Mock 规则）。";
      evidence = [
        {
          sent_ids: [sentence.sid],
          verbatim_quote: sentence.text,
          char_span: sentence.char_span,
          span_verified: true,
        },
      ];
    }
  }

  return {
    paper_id: paper.paper_id,
    title: paper.title,
    paper_type: paper.paper_type,
    stance,
    ui_bucket: STANCE_TO_BUCKET[stance],
    confidence: stance === "IRRELEVANT" ? 0.3 : 0.75,
    summary_zh: summary,
    scope_summary: "见右侧摘要原文引句（静态 Mock 规则判定）。",
    matched_claim_ids: [],
    evidence,
  };
}

export function staticAnalyze(body: AnalyzeRequest): ConflictReport {
  const golden = FALLBACK_PRESETS[0];
  const sameViewpoint =
    golden && body.viewpoint.trim().toLowerCase() === golden.viewpoint.trim().toLowerCase();
  const sameSet =
    golden &&
    body.paper_ids.length === golden.paper_ids.length &&
    golden.paper_ids.every((id) => body.paper_ids.includes(id));

  if (!body.use_mock && sameViewpoint && sameSet) {
    const archived = ARCHIVED_RUNS.find((r) => r.mode === body.mode);
    if (archived) return archived;
  }

  const assessments = body.paper_ids.map((pid) => assessPaperMock(staticPaper(pid), body.viewpoint));
  const buckets: Record<UiBucket, string[]> = {
    support: [],
    oppose_or_qualify: [],
    related: [],
    irrelevant: [],
  };
  for (const a of assessments) {
    buckets[a.ui_bucket].push(a.paper_id);
  }

  const supportCount = assessments.filter((a) => a.stance === "SUPPORT").length;
  const refuteCount = assessments.filter((a) => a.stance === "REFUTE").length;
  const qualifyCount = assessments.filter((a) => a.stance === "QUALIFY").length;
  const hasConflict = Boolean((supportCount && (refuteCount || qualifyCount)) || qualifyCount > 1);

  const conflictIds = assessments
    .filter((a) => a.stance === "SUPPORT" || a.stance === "REFUTE" || a.stance === "QUALIFY")
    .map((a) => a.paper_id);

  const conflictAnalysis: ConflictAnalysis = hasConflict
    ? {
        has_conflict: true,
        conflict_summary_zh:
          "静态 Mock 规则检测到文献间存在效应方向或适用边界分歧（完整分歧轴归纳需连接本地 DeepSeek 后端）。",
        disagreement_axes: [
          {
            axis_type: "empirical_direction",
            description_zh: "所选文献对观点 Q 的实证效应方向或适用前提存在差异。",
            paper_ids: conflictIds,
          },
        ],
      }
    : { has_conflict: false, conflict_summary_zh: "", disagreement_axes: [] };

  const report: ConflictReport = {
    run_id: `static_mock_${Date.now()}`,
    created_at: new Date().toISOString(),
    mode: body.mode,
    viewpoint: body.viewpoint,
    input_paper_ids: body.paper_ids,
    warnings: [],
    assessments,
    buckets,
    conflict_analysis: conflictAnalysis,
    metrics: {
      span_resolvability_rate: 1.0,
      total_llm_calls: 0,
      latency_ms: 1,
    },
  };

  sessionRuns.unshift(report);
  return report;
}
