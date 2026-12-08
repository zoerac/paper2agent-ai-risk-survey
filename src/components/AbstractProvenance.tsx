import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLAIM_HIGHLIGHT,
  CLAIM_TYPE_ZH,
  SCOPE_FIELDS,
  STANCE_META,
  paperTypeZh,
  qualityFlagZh,
} from "../constants";
import {
  isValidSpan,
  segmentAbstract,
  sentIdsForSpan,
  verifySpan,
  type HighlightRange,
} from "../lib/spans";
import type {
  DetailState,
  NanoClaimItem,
  ProvenanceFocus,
  StanceAssessment,
} from "../types";
import { cx, PaneHeader, SpanCheck, Spinner, StanceBadge, WarningBar } from "./ui";

interface Props {
  focus: ProvenanceFocus | null;
  detail: DetailState | undefined;
  assessment: StanceAssessment | null;
  onSelectClaim: (paperId: string, claim: NanoClaimItem) => void;
  onSelectEvidence: (assessment: StanceAssessment, evidenceIndex: number) => void;
  onRetryDetail: (paperId: string) => void;
}

function spansEqual(a: [number, number] | undefined, b: [number, number] | undefined): boolean {
  return Boolean(a && b && a[0] === b[0] && a[1] === b[1]);
}

export function AbstractProvenance({
  focus,
  detail,
  assessment,
  onSelectClaim,
  onSelectEvidence,
  onRetryDetail,
}: Props) {
  const anchorRef = useRef<HTMLElement | null>(null);
  const [showSentenceIds, setShowSentenceIds] = useState(true);
  const [claimsOpen, setClaimsOpen] = useState(true);

  const paper = detail?.status === "ok" ? detail.data : null;
  const stanceMeta = assessment ? (STANCE_META[assessment.stance] ?? STANCE_META.IRRELEVANT) : null;

  const ranges = useMemo<HighlightRange[]>(() => {
    if (!paper) return [];
    const out: HighlightRange[] = [];
    const len = paper.abstract.length;

    if (assessment) {
      assessment.evidence.forEach((ev, idx) => {
        if (!isValidSpan(ev.char_span, len)) return;
        const active = focus?.source !== "claim" && spansEqual(focus?.span, ev.char_span);
        out.push({
          id: `ev-${idx}`,
          start: ev.char_span[0],
          end: ev.char_span[1],
          kind: "evidence",
          active,
          label: `立场引证 #${idx + 1} · [${ev.char_span[0]}, ${ev.char_span[1]})`,
        });
      });
    }

    if (focus?.source === "claim" && isValidSpan(focus.span, len)) {
      out.push({
        id: `claim-active`,
        start: focus.span[0],
        end: focus.span[1],
        kind: "claim",
        active: true,
        label: `NanoClaim 溯源 · [${focus.span[0]}, ${focus.span[1]})`,
      });
    } else if (
      focus?.span &&
      isValidSpan(focus.span, len) &&
      !out.some((r) => r.start === focus.span![0] && r.end === focus.span![1])
    ) {
      out.push({
        id: `focus-custom`,
        start: focus.span[0],
        end: focus.span[1],
        kind: "evidence",
        active: true,
        label: `溯源区间 [${focus.span[0]}, ${focus.span[1]})`,
      });
    }

    return out;
  }, [paper, assessment, focus]);

  const segments = useMemo(() => {
    if (!paper) return [];
    return segmentAbstract(paper.abstract, ranges, paper.sentences);
  }, [paper, ranges]);

  useEffect(() => {
    if (!focus?.span || !anchorRef.current) return;
    anchorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focus?.key, paper?.paper_id]);

  const activeSpanValid =
    paper && focus?.span ? verifySpan(paper.abstract, focus.span, focus.quote) : null;
  const activeSentIds = useMemo(() => {
    if (!paper || !focus?.span) return [];
    if (focus.sentIds && focus.sentIds.length > 0) return focus.sentIds;
    return sentIdsForSpan(paper.sentences, focus.span);
  }, [paper, focus]);

  const matchedClaimSet = useMemo(
    () => new Set(assessment?.matched_claim_ids ?? []),
    [assessment],
  );

  return (
    <aside className="flex min-h-0 flex-col border-l border-hairline bg-card">
      <PaneHeader
        eyebrow="Step 3 · Provenance"
        title="NanoCitation 原文溯源"
        right={
          paper && (
            <button
              type="button"
              onClick={() => setShowSentenceIds((v) => !v)}
              className={cx(
                "rounded border px-2 py-0.5 font-mono text-[10.5px] transition-colors",
                showSentenceIds
                  ? "border-ink/40 bg-parchment text-ink"
                  : "border-hairline bg-paper text-muted hover:text-ink",
              )}
              title="切换摘要句号锚点显示（S0..Sn）"
            >
              句标 {showSentenceIds ? "开" : "关"}
            </button>
          )
        }
      />

      <div className="pane-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {!focus ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-paper font-serif text-[18px] text-muted">
              ¶
            </div>
            <p className="font-serif text-[15px] text-ink">点击左侧或中栏任意论断</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              此处将展开对应论文的完整原始英文摘要，并严格按{" "}
              <code className="rounded bg-parchment px-1 font-mono text-[11px]">char_span</code>{" "}
              精准高亮对应原句，逐字符验证零改写溯源。
            </p>
          </div>
        ) : !detail || detail.status === "loading" ? (
          <div className="flex items-center gap-2 py-8 text-[12.5px] text-muted">
            <Spinner /> 正在加载 <span className="font-mono text-ink">{focus.paperId}</span> 原文与
            NanoClaim…
          </div>
        ) : detail.status === "error" ? (
          <div className="space-y-3 py-4">
            <WarningBar>
              <p className="font-medium">加载 {focus.paperId} 失败</p>
              <p className="mt-0.5 opacity-90">{detail.message}</p>
            </WarningBar>
            <button
              type="button"
              onClick={() => onRetryDetail(focus.paperId)}
              className="rounded-md border border-hairline bg-paper px-3 py-1.5 text-[12px] text-ink hover:border-ink/40"
            >
              重新加载
            </button>
          </div>
        ) : (
          paper && (
            <div className="space-y-4">
              {/* Paper header */}
              <div className="space-y-2 border-b border-hairline pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-hairline bg-parchment px-1.5 py-px font-mono text-[11px] font-semibold text-ink">
                    {paper.paper_id}
                  </span>
                  <span className="rounded border border-hairline bg-paper px-1.5 py-px text-[11px] text-ink-soft">
                    {paperTypeZh(paper.paper_type)}
                  </span>
                  {assessment && <StanceBadge stance={assessment.stance} size="sm" />}
                  {paper.object_is_social && (
                    <span className="rounded border border-hairline px-1.5 py-px text-[10.5px] text-muted">
                      社科对象
                    </span>
                  )}
                  {paper.exact_duplicate_group && (
                    <span className="rounded border border-[#EAB308]/60 bg-warn-bg px-1.5 py-px font-mono text-[10px] text-[#713F12]">
                      重复组 {paper.exact_duplicate_group}
                    </span>
                  )}
                </div>

                <h3 className="font-serif text-[16px] font-semibold leading-snug text-ink">
                  {paper.title}
                </h3>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-muted">
                  <span>original_id: {paper.original_id}</span>
                  <span>{paper.abstract_len} chars</span>
                  <span>{paper.sentences.length} 句</span>
                  {paper.quality_flags.map((f) => (
                    <span key={f} className="rounded bg-parchment px-1 py-px text-ink-soft">
                      {qualityFlagZh(f)}
                    </span>
                  ))}
                </div>
              </div>

              {/* Active span verification strip */}
              {focus.span && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline bg-paper px-3 py-2 text-[11.5px]">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-ink-soft">
                    <span className="text-muted">当前锚点</span>
                    <span className="rounded bg-parchment px-1.5 py-px text-ink">
                      [{focus.span[0]}, {focus.span[1]})
                    </span>
                    {activeSentIds.length > 0 && (
                      <span className="rounded bg-parchment px-1.5 py-px text-ink">
                        {activeSentIds.join(", ")}
                      </span>
                    )}
                  </div>
                  {activeSpanValid !== null && <SpanCheck ok={activeSpanValid} />}
                </div>
              )}

              {/* Quick evidence jump chips if this paper has multiple evidence spans */}
              {assessment && assessment.evidence.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-muted">本篇引证锚点：</span>
                  {assessment.evidence.map((ev, idx) => {
                    const isAct =
                      focus.source !== "claim" && spansEqual(focus.span, ev.char_span);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSelectEvidence(assessment, idx)}
                        className={cx(
                          "rounded border px-1.5 py-0.5 font-mono text-[10.5px] transition-colors",
                          isAct
                            ? "border-ink bg-ink text-paper"
                            : "border-hairline bg-paper text-ink-soft hover:border-ink/40",
                        )}
                      >
                        #{idx + 1} [{ev.char_span[0]}, {ev.char_span[1]})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Raw English abstract with exact char_span slicing */}
              <section>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="eyebrow">Original Abstract · Raw Verbatim</span>
                  <span className="font-mono text-[10px] text-muted">
                    零改写原串切片
                  </span>
                </div>
                <div className="rounded-lg border border-hairline bg-paper px-4 py-3.5">
                  <p className="abstract-text whitespace-pre-wrap break-words">
                    {segments.map((seg) => {
                      const hasActive = seg.ranges.some((r) => r.active);
                      const activeRange = seg.ranges.find((r) => r.active);
                      const hasEvidence = seg.ranges.some((r) => r.kind === "evidence");

                      let highlightCls = "";
                      if (hasActive) {
                        highlightCls =
                          activeRange?.kind === "claim"
                            ? cx(CLAIM_HIGHLIGHT.strong, "rounded-sm px-0.5 ring-1")
                            : cx(
                                stanceMeta ? stanceMeta.strong : CLAIM_HIGHLIGHT.strong,
                                "rounded-sm px-0.5 ring-1",
                              );
                      } else if (hasEvidence) {
                        highlightCls = cx(
                          stanceMeta ? stanceMeta.soft : CLAIM_HIGHLIGHT.soft,
                          "rounded-sm underline decoration-2 underline-offset-2",
                        );
                      }

                      const sentTag =
                        showSentenceIds && seg.sentenceStart ? (
                          <span
                            className="mr-1 inline-block select-none rounded bg-parchment px-1 py-px align-baseline font-mono text-[9.5px] font-medium text-muted"
                            title={
                              seg.sentenceStart.section_label
                                ? `${seg.sentenceStart.sid} · ${seg.sentenceStart.section_label}`
                                : seg.sentenceStart.sid
                            }
                          >
                            {seg.sentenceStart.sid}
                          </span>
                        ) : null;

                      if (seg.isActiveAnchor) {
                        return (
                          <span key={`${seg.start}-${seg.end}`}>
                            {sentTag}
                            <mark
                              ref={(el) => {
                                anchorRef.current = el;
                              }}
                              className={cx("text-ink transition-colors", highlightCls)}
                              title={activeRange?.label}
                            >
                              {seg.text}
                            </mark>
                          </span>
                        );
                      }

                      if (highlightCls) {
                        return (
                          <span key={`${seg.start}-${seg.end}`}>
                            {sentTag}
                            <mark
                              className={cx("text-ink transition-colors", highlightCls)}
                              title={seg.ranges[0]?.label}
                            >
                              {seg.text}
                            </mark>
                          </span>
                        );
                      }

                      return (
                        <span key={`${seg.start}-${seg.end}`}>
                          {sentTag}
                          {seg.text}
                        </span>
                      );
                    })}
                  </p>
                </div>
              </section>

              {/* Extracted NanoClaims drawer */}
              <section className="border-t border-hairline pt-3">
                <button
                  type="button"
                  onClick={() => setClaimsOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <div>
                    <span className="eyebrow">Extracted NanoClaims</span>
                    <span className="ml-2 font-mono text-[11px] text-muted">
                      {paper.extraction?.claims.length ?? 0} 条 ·{" "}
                      {paper.extraction?.extraction_status ?? "not_extracted"}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-muted">
                    {claimsOpen ? "收起 ▴" : "展开 ▾"}
                  </span>
                </button>

                {claimsOpen && (
                  <div className="mt-2.5 space-y-2.5">
                    {!paper.extraction || paper.extraction.extraction_status === "not_extracted" ? (
                      <p className="rounded-md border border-dashed border-hairline bg-paper px-3 py-2.5 text-[12px] text-muted">
                        该论文尚未离线抽取 NanoClaim；将其加入分析篮并运行分析时，后端会自动按需抽取并缓存。
                      </p>
                    ) : paper.extraction.claims.length === 0 ? (
                      <p className="rounded-md border border-hairline bg-paper px-3 py-2.5 text-[12px] text-muted">
                        抽取状态：
                        <code className="font-mono">{paper.extraction.extraction_status}</code>
                        （无满足实证/主张条件的原子论断，系统不编造引证）。
                      </p>
                    ) : (
                      paper.extraction.claims.map((c) => {
                        const isMatched = matchedClaimSet.has(c.claim_id);
                        const isActiveClaim =
                          focus.source === "claim" &&
                          spansEqual(focus.span, c.provenance.char_span);
                        const claimVerified = verifySpan(
                          paper.abstract,
                          c.provenance.char_span,
                          c.provenance.verbatim_quote,
                        );
                        return (
                          <div
                            key={c.claim_id}
                            role="button"
                            tabIndex={0}
                            onClick={() => onSelectClaim(paper.paper_id, c)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onSelectClaim(paper.paper_id, c);
                              }
                            }}
                            className={cx(
                              "rounded-lg border p-3 text-left transition-colors",
                              isActiveClaim
                                ? "border-ink bg-parchment/80 ring-1 ring-ink/30"
                                : "border-hairline bg-paper hover:border-hairline-strong",
                            )}
                          >
                            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10.5px] font-semibold text-ink">
                                {c.claim_id}
                              </span>
                              <span className="rounded bg-card px-1.5 py-px text-[10px] text-ink-soft border border-hairline">
                                {CLAIM_TYPE_ZH[c.claim_type] ?? c.claim_type}
                              </span>
                              {isMatched && (
                                <span className="rounded bg-[#ECFDF5] px-1.5 py-px text-[10px] font-medium text-[#0F766E]">
                                  本次引证命中
                                </span>
                              )}
                              <span className="ml-auto">
                                <SpanCheck ok={claimVerified} />
                              </span>
                            </div>

                            <p className="text-[12.5px] font-medium leading-snug text-ink">
                              {c.assertion_zh || c.assertion}
                            </p>
                            {c.assertion_zh && c.assertion && (
                              <p className="mt-1 font-serif text-[12px] leading-snug text-muted">
                                {c.assertion}
                              </p>
                            )}

                            {/* Scope 4-tuple */}
                            <dl className="mt-2 grid grid-cols-[64px_1fr] gap-x-2 gap-y-0.5 rounded border border-hairline/80 bg-card px-2.5 py-1.5 text-[11px]">
                              {SCOPE_FIELDS.map(({ key, zh }) => {
                                const val = c.scope_condition?.[key];
                                if (!val) return null;
                                return (
                                  <div key={key} className="contents">
                                    <dt className="text-muted">{zh}</dt>
                                    <dd className="text-ink-soft">{val}</dd>
                                  </div>
                                );
                              })}
                            </dl>

                            <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-muted">
                              <span>
                                {c.provenance.sent_ids.join(",")} · [
                                {c.provenance.char_span[0]}, {c.provenance.char_span[1]})
                              </span>
                              <span className="text-ink-soft underline decoration-dotted">
                                点击高亮原文
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            </div>
          )
        )}
      </div>
    </aside>
  );
}
