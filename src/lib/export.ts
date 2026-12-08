import { BUCKET_META, STANCE_META, axisTypeZh, paperTypeZh, warningZh } from "../constants";
import type { ConflictReport, StanceAssessment, UiBucket } from "../types";

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJson(report: ConflictReport) {
  download(`${report.run_id}.json`, JSON.stringify(report, null, 2), "application/json");
}

export function groupAssessments(report: ConflictReport): Record<UiBucket, StanceAssessment[]> {
  const byId = new Map(report.assessments.map((a) => [a.paper_id, a]));
  const out: Record<UiBucket, StanceAssessment[]> = {
    support: [],
    oppose_or_qualify: [],
    related: [],
    irrelevant: [],
  };
  const placed = new Set<string>();
  // Prefer the backend's deterministic buckets ordering…
  (Object.keys(out) as UiBucket[]).forEach((bucket) => {
    for (const pid of report.buckets?.[bucket] ?? []) {
      const a = byId.get(pid);
      if (a && !placed.has(pid)) {
        out[bucket].push(a);
        placed.add(pid);
      }
    }
  });
  // …and fall back to each assessment's own ui_bucket for anything missing.
  for (const a of report.assessments) {
    if (placed.has(a.paper_id)) continue;
    const bucket: UiBucket = a.ui_bucket in out ? a.ui_bucket : "irrelevant";
    out[bucket].push(a);
    placed.add(a.paper_id);
  }
  return out;
}

function mdEscape(s: string): string {
  return s.replace(/\|/g, "\\|");
}

export function buildMarkdownBrief(report: ConflictReport): string {
  const lines: string[] = [];
  const m = report.metrics;
  lines.push(`# NanoCitation 分歧保留证据简报`);
  lines.push("");
  lines.push(`> **观点 Q**：${report.viewpoint}`);
  lines.push("");
  lines.push(`- Run ID：\`${report.run_id}\``);
  if (report.created_at) lines.push(`- 生成时间：${report.created_at}`);
  lines.push(`- 模式：${report.mode === "isolated" ? "Isolated 单篇盲判" : "Joint 联合基线"}`);
  lines.push(`- 输入文献：${report.input_paper_ids.map((p) => `\`${p}\``).join("、")}`);
  lines.push(
    `- Span 校验率：${(m.span_resolvability_rate * 100).toFixed(1)}% · LLM 调用 ${m.total_llm_calls} 次 · 耗时 ${(m.latency_ms / 1000).toFixed(1)} s`,
  );
  lines.push("");

  if (report.warnings.length) {
    lines.push(`## ⚠️ 告警`);
    for (const w of report.warnings) lines.push(`- ${warningZh(w)}`);
    lines.push("");
  }

  const ca = report.conflict_analysis;
  lines.push(`## 分歧轴（分歧保留 · 不强行裁决胜负）`);
  lines.push("");
  lines.push(ca.conflict_summary_zh || (ca.has_conflict ? "检出立场张力。" : "未检出立场张力。"));
  lines.push("");
  if (ca.disagreement_axes.length) {
    lines.push(`| 维度 | 说明 | 涉及文献 |`);
    lines.push(`|---|---|---|`);
    for (const ax of ca.disagreement_axes) {
      lines.push(
        `| ${mdEscape(axisTypeZh(ax.axis_type))} | ${mdEscape(ax.description_zh)} | ${ax.paper_ids.map((p) => `\`${p}\``).join(" ")} |`,
      );
    }
    lines.push("");
  }

  const groups = groupAssessments(report);
  (Object.keys(groups) as UiBucket[]).forEach((bucket) => {
    const items = groups[bucket];
    if (!items.length) return;
    lines.push(`## ${BUCKET_META[bucket].title}（${BUCKET_META[bucket].en}）`);
    lines.push("");
    for (const a of items) {
      const sm = STANCE_META[a.stance] ?? STANCE_META.IRRELEVANT;
      lines.push(`### [${a.stance} · ${sm.zh}] \`${a.paper_id}\` ${a.title}`);
      lines.push("");
      lines.push(
        `- 类型：${paperTypeZh(a.paper_type)} · 置信度 ${(a.confidence * 100).toFixed(0)}%`,
      );
      if (a.summary_zh) lines.push(`- 结论：${a.summary_zh}`);
      if (a.scope_summary) lines.push(`- 适用范围：${a.scope_summary}`);
      if (a.matched_claim_ids.length)
        lines.push(`- 匹配 NanoClaim：${a.matched_claim_ids.map((c) => `\`${c}\``).join("、")}`);
      for (const ev of a.evidence) {
        lines.push("");
        lines.push(
          `  > "${ev.verbatim_quote}"  \n  > — \`${a.paper_id}\` ${ev.sent_ids.join(",")} · char_span [${ev.char_span[0]}, ${ev.char_span[1]}) · ${ev.span_verified ? "Span ✓" : "Span ✗ 未通过校验"}`,
        );
      }
      lines.push("");
    }
  });

  lines.push(`---`);
  lines.push(
    `*本简报由 SS7k NanoCitation 生成：各篇立场经单篇独立盲判，代码确定性分桶；所有引句均可按 char_span 在原摘要中精确回溯。*`,
  );
  return lines.join("\n");
}

export function exportMarkdown(report: ConflictReport) {
  download(`${report.run_id}.md`, buildMarkdownBrief(report), "text/markdown");
}
