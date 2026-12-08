import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  BUCKET_META,
  STANCE_META,
  axisTypeZh,
  paperTypeZh,
  warningZh,
} from "../constants";
import { groupAssessments } from "../lib/export";
import type {
  ConflictReport,
  Evidence,
  ProvenanceFocus,
  Stance,
  StanceAssessment,
  UiBucket,
} from "../types";
import { cx, PaneHeader, PaperIdChip, SpanCheck, Spinner, StanceBadge, WarningBar } from "./ui";

interface Props {
  report: ConflictReport | null;
  reportLoading: boolean;
  running: boolean;
  focus: ProvenanceFocus | null;
  /** Paper whose card should be scrolled into view (e.g. after a chip click). */
  revealPaperId: { id: string; nonce: number } | null;
  onFocusEvidence: (a: StanceAssessment, evidenceIndex: number) => void;
  onFocusPaper: (paperId: string) => void;
}

type Tab = "all" | "support" | "oppose_or_qualify" | "related";

const STANCE_ORDER: Stance[] = ["SUPPORT", "REFUTE", "QUALIFY", "RELATED", "IRRELEVANT"];

export function EvidenceBoard({
  report,
  reportLoading,
  running,
  focus,
  revealPaperId,
  onFocusEvidence,
  onFocusPaper,
}: Props) {
  const [tab, setTab] = useState<Tab>("all");
  const cardRefs = useRef(new Map<string, HTMLElement>());

  const groups = useMemo(() => (report ? groupAssessments(report) : null), [report]);
  const stanceById = useMemo(() => {
    const m = new Map<string, Stance>();
    report?.assessments.forEach((a) => m.set(a.paper_id, a.stance));
    return m;
  }, [report]);

  useEffect(() => setTab("all"), [report?.run_id]);

  useEffect(() => {
    if (!revealPaperId) return;
    const el = cardRefs.current.get(revealPaperId.id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      el.classList.remove("animate-pulse-ring");
      void el.offsetWidth; // restart animation
      el.classList.add("animate-pulse-ring");
    }
  }, [revealPaperId]);

  const registerCard = (id: string) => (el: HTMLElement | null) => {
    if (el) cardRefs.current.set(id, el);
    else cardRefs.current.delete(id);
  };

  return (
    <main className="flex min-h-0 flex-col bg-paper">
      <PaneHeader
        eyebrow="Step 2 · Evidence Board"
        title="分歧保留证据看板"
        right={
          report && (
            <span className="rounded border border-hairline bg-card px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
              {report.run_id}
            </span>
          )
        }
      />

      <div className="pane-scroll relative min-h-0 flex-1 overflow-y-auto">
        {(running || reportLoading) && (
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-hairline bg-card/95 px-5 py-2 text-[12px] text-ink-soft backdrop-blur">
            <Spinner />
            {running ? "正在运行分歧分析，完成后自动刷新看板…" : "加载历史运行…"}
          </div>
        )}

        {!report || !groups ? (
          <EmptyBoard running={running} />
        ) : (
          <div className={cx("space-y-4 px-5 py-4 transition-opacity", running && "opacity-50")}>
            {/* Viewpoint */}
            <figure className="rounded-lg border border-hairline bg-card px-4 py-3">
              <figcaption className="eyebrow mb-1 flex items-center gap-2">
                观点 Q
                <span
                  className={cx(
                    "rounded px-1.5 py-px font-mono text-[10px] normal-case tracking-normal",
                    report.mode === "isolated"
                      ? "bg-[#ECFDF5] text-[#0F766E]"
                      : "bg-zinc-100 text-zinc-600",
                  )}
                >
                  {report.mode === "isolated" ? "Isolated 单篇盲判" : "Joint 联合基线"}
                </span>
              </figcaption>
              <blockquote className="font-serif text-[16px] leading-snug text-ink">
                “{report.viewpoint}”
              </blockquote>
              <StanceDistribution report={report} />
            </figure>

            {report.warnings.length > 0 && (
              <WarningBar>
                <b>输入告警（{report.warnings.length}）</b>
                <ul className="mt-0.5 list-disc pl-4">
                  {report.warnings.map((w, i) => (
                    <li key={i}>
                      {warningZh(w)}
                      {warningZh(w) !== w && (
                        <span className="ml-1 font-mono text-[10.5px] opacity-70">{w}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </WarningBar>
            )}

            <ConflictCard report={report} stanceById={stanceById} onFocusPaper={onFocusPaper} focus={focus} />

            {/* Tabs */}
            <div className="sticky top-0 z-[5] -mx-5 border-b border-hairline bg-paper/95 px-5 pt-1 backdrop-blur">
              <div className="flex gap-1 overflow-x-auto">
                {(
                  [
                    { k: "all", label: "全部分组", count: report.assessments.length },
                    { k: "support", label: "支持", count: groups.support.length },
                    {
                      k: "oppose_or_qualify",
                      label: "不支持与附条件",
                      count: groups.oppose_or_qualify.length,
                    },
                    { k: "related", label: "相关", count: groups.related.length },
                  ] as { k: Tab; label: string; count: number }[]
                ).map((t) => (
                  <button
                    key={t.k}
                    type="button"
                    onClick={() => setTab(t.k)}
                    className={cx(
                      "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[12.5px] transition-colors",
                      tab === t.k
                        ? "border-ink font-medium text-ink"
                        : "border-transparent text-muted hover:text-ink",
                    )}
                  >
                    {t.label}
                    <span className="ml-1.5 font-mono text-[11px] text-muted">{t.count}</span>
                  </button>
                ))}
              </div>
            </div>

            {(["support", "oppose_or_qualify", "related"] as UiBucket[])
              .filter((b) => tab === "all" || tab === b)
              .map((bucket) => (
                <BucketSection
                  key={bucket}
                  bucket={bucket}
                  items={groups[bucket]}
                  focus={focus}
                  registerCard={registerCard}
                  onFocusEvidence={onFocusEvidence}
                />
              ))}

            {tab === "all" && groups.irrelevant.length > 0 && (
              <details className="group rounded-lg border border-hairline bg-card/60">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[12.5px] text-muted">
                  <span>
                    <span className="mr-1.5 inline-block transition-transform group-open:rotate-90">›</span>
                    无关（IRRELEVANT）· {groups.irrelevant.length} 篇
                    <span className="ml-2 text-[11px]">{BUCKET_META.irrelevant.hint}</span>
                  </span>
                </summary>
                <div className="space-y-2.5 border-t border-hairline px-3 py-3">
                  {groups.irrelevant.map((a) => (
                    <EvidenceCard
                      key={a.paper_id}
                      a={a}
                      focus={focus}
                      registerCard={registerCard}
                      onFocusEvidence={onFocusEvidence}
                    />
                  ))}
                </div>
              </details>
            )}

            <p className="pb-4 pt-2 text-center text-[11px] text-muted">
              立场由各篇独立判定后按代码确定性分桶；系统不输出“综合来看该观点成立/不成立”的裁决。
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function EmptyBoard({ running }: { running: boolean }) {
  return (
    <div className="flex h-full items-center justify-center px-8 py-10">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-hairline bg-card font-serif text-xl text-ink-soft">
          {running ? <Spinner className="h-5 w-5" /> : "¶"}
        </div>
        <h3 className="font-serif text-[19px] text-ink">
          {running ? "分析进行中…" : "尚无分析结果"}
        </h3>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          在左侧加载「黄金样例：拟人化与信任」或手动勾选 1–10 篇论文，输入观点 Q 后点击
          <b className="text-ink-soft">「开始分歧分析」</b>。
        </p>
        <ol className="mx-auto mt-5 max-w-sm space-y-2 text-left text-[12.5px] text-ink-soft">
          {[
            ["单篇独立盲判", "每篇仅见观点 Q 与自身 NanoClaim / 原句表"],
            ["Exact-Span 校验", "每条引句必须在原摘要按 char_span 精确回溯"],
            ["分歧轴归因", "保留正反与附条件分歧，不强行裁决胜负"],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-2.5 rounded-md border border-hairline bg-card px-3 py-2">
              <span className="font-mono text-[11px] text-muted">{i + 1}</span>
              <span>
                <b className="font-medium text-ink">{t}</b>
                <span className="block text-[11.5px] text-muted">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function StanceDistribution({ report }: { report: ConflictReport }) {
  const total = report.assessments.length;
  if (!total) return null;
  const counts = STANCE_ORDER.map((s) => ({
    s,
    n: report.assessments.filter((a) => a.stance === s).length,
  })).filter((c) => c.n > 0);
  return (
    <div className="mt-3">
      <div className="flex h-1.5 overflow-hidden rounded-full bg-parchment">
        {counts.map(({ s, n }) => (
          <div
            key={s}
            className={STANCE_META[s].dot}
            style={{ width: `${(n / total) * 100}%` }}
            title={`${s} · ${n}`}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
        {counts.map(({ s, n }) => (
          <span key={s} className="inline-flex items-center gap-1">
            <span className={cx("h-2 w-2 rounded-sm", STANCE_META[s].dot)} />
            {s} <span className="font-mono text-ink-soft">{n}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function ConflictCard({
  report,
  stanceById,
  onFocusPaper,
  focus,
}: {
  report: ConflictReport;
  stanceById: Map<string, Stance>;
  onFocusPaper: (id: string) => void;
  focus: ProvenanceFocus | null;
}) {
  const ca = report.conflict_analysis;
  const m = report.metrics;
  const allEvidence = report.assessments.flatMap((a) => a.evidence);
  const verified = allEvidence.filter((e) => e.span_verified).length;
  const rate = m.span_resolvability_rate;

  return (
    <section
      className={cx(
        "overflow-hidden rounded-lg border bg-card",
        ca.has_conflict ? "border-ink/80 shadow-[0_2px_0_rgba(24,24,27,0.9)]" : "border-hairline",
      )}
    >
      <div
        className={cx(
          "flex flex-wrap items-center justify-between gap-2 px-4 py-2.5",
          ca.has_conflict ? "bg-ink text-paper" : "bg-parchment text-ink",
        )}
      >
        <div className="flex items-center gap-2">
          <span className="font-serif text-[15px]">
            {ca.has_conflict ? "分歧轴 · Disagreement Axes" : "未检出立场张力"}
          </span>
          {ca.has_conflict && (
            <span className="rounded-full border border-paper/30 px-2 py-px text-[10.5px] tracking-wide text-paper/90">
              分歧保留 · 不强行裁决胜负
            </span>
          )}
        </div>
        {ca.has_conflict && (
          <span className="font-mono text-[10.5px] text-paper/60">
            {ca.disagreement_axes.length} axes
          </span>
        )}
      </div>

      <div className="space-y-3 px-4 py-3">
        {ca.conflict_summary_zh && (
          <p className="text-[13.5px] leading-relaxed text-ink">{ca.conflict_summary_zh}</p>
        )}

        {ca.disagreement_axes.length > 0 && (
          <ol className="space-y-2">
            {ca.disagreement_axes.map((ax, i) => (
              <li key={i} className="flex gap-3 rounded-md border border-hairline bg-paper px-3 py-2.5">
                <span className="mt-0.5 font-serif text-[15px] text-muted">{toRoman(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-[13px] font-semibold text-ink">{axisTypeZh(ax.axis_type)}</span>
                    <span className="font-mono text-[10px] text-muted">{ax.axis_type}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">{ax.description_zh}</p>
                  {ax.paper_ids.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {ax.paper_ids.map((pid) => (
                        <PaperIdChip
                          key={pid}
                          paperId={pid}
                          stance={stanceById.get(pid)}
                          active={focus?.paperId === pid}
                          onClick={() => onFocusPaper(pid)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}

        {/* Metrics strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-hairline pt-2.5 text-[11.5px] text-muted">
          <span
            className={cx(
              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium",
              rate >= 1 ? "bg-[#ECFDF5] text-[#0F766E]" : "bg-[#FEF2F2] text-[#B91C1C]",
            )}
            title="span_resolvability_rate：所有返回引证可在原摘要精确回溯的比例"
          >
            Span 校验 {formatPct(rate)}
            <span className="font-mono text-[10.5px] opacity-75">
              ({verified}/{allEvidence.length})
            </span>
          </span>
          <span>
            LLM 调用 <b className="font-mono font-medium text-ink-soft">{m.total_llm_calls}</b>
          </span>
          <span>
            耗时 <b className="font-mono font-medium text-ink-soft">{(m.latency_ms / 1000).toFixed(2)} s</b>
          </span>
          <span>
            模式 <b className="font-mono font-medium text-ink-soft">{report.mode}</b>
          </span>
          <span>
            输入 <b className="font-mono font-medium text-ink-soft">{report.input_paper_ids.length}</b> 篇
          </span>
        </div>
      </div>
    </section>
  );
}

function BucketSection({
  bucket,
  items,
  focus,
  registerCard,
  onFocusEvidence,
}: {
  bucket: UiBucket;
  items: StanceAssessment[];
  focus: ProvenanceFocus | null;
  registerCard: (id: string) => (el: HTMLElement | null) => void;
  onFocusEvidence: (a: StanceAssessment, i: number) => void;
}) {
  const meta = BUCKET_META[bucket];
  const refute = items.filter((a) => a.stance === "REFUTE").length;
  const qualify = items.filter((a) => a.stance === "QUALIFY").length;
  const accent =
    bucket === "support" ? "bg-[#0F766E]" : bucket === "related" ? "bg-[#4338CA]" : "bg-gradient-to-b from-[#B91C1C] to-[#B45309]";

  return (
    <section>
      <div className="mb-2 flex items-center gap-2.5">
        <span className={cx("h-4 w-1 rounded-full", accent)} />
        <h3 className="font-serif text-[16px] text-ink">{meta.title}</h3>
        <span className="font-mono text-[10.5px] text-muted">{meta.en}</span>
        {bucket === "oppose_or_qualify" && items.length > 0 && (
          <span className="flex gap-1">
            {refute > 0 && (
              <span className="rounded bg-[#FEF2F2] px-1.5 text-[10.5px] font-medium text-[#B91C1C]">
                Refute {refute}
              </span>
            )}
            {qualify > 0 && (
              <span className="rounded bg-[#FFFBEB] px-1.5 text-[10.5px] font-medium text-[#B45309]">
                Qualify {qualify}
              </span>
            )}
          </span>
        )}
        <span className="ml-auto text-[11px] text-muted">{meta.hint}</span>
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-hairline-strong px-4 py-3 text-[12px] text-muted">
          本组暂无文献。
        </p>
      ) : (
        <div className="space-y-2.5">
          {items.map((a) => (
            <EvidenceCard
              key={a.paper_id}
              a={a}
              focus={focus}
              registerCard={registerCard}
              onFocusEvidence={onFocusEvidence}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function EvidenceCard({
  a,
  focus,
  registerCard,
  onFocusEvidence,
}: {
  a: StanceAssessment;
  focus: ProvenanceFocus | null;
  registerCard: (id: string) => (el: HTMLElement | null) => void;
  onFocusEvidence: (a: StanceAssessment, i: number) => void;
}) {
  const sm = STANCE_META[a.stance] ?? STANCE_META.IRRELEVANT;
  const isFocused = focus?.paperId === a.paper_id;
  const conf = Math.max(0, Math.min(1, a.confidence ?? 0));

  return (
    <article
      ref={registerCard(a.paper_id)}
      role="button"
      tabIndex={0}
      onClick={() => onFocusEvidence(a, 0)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onFocusEvidence(a, 0);
        }
      }}
      className={cx(
        "rounded-lg border border-l-[3px] bg-card px-4 py-3 text-left outline-none transition",
        sm.rule,
        isFocused
          ? "border-y-ink/50 border-r-ink/50 shadow-md"
          : "border-y-hairline border-r-hairline hover:shadow-sm",
        "focus-visible:ring-2 focus-visible:ring-ink/30",
      )}
    >
      <header className="flex flex-wrap items-center gap-2">
        <StanceBadge stance={a.stance} />
        <span className="font-mono text-[11.5px] text-ink-soft">{a.paper_id}</span>
        <span className="text-[11px] text-muted">{paperTypeZh(a.paper_type)}</span>
        <span className="ml-auto flex items-center gap-1.5 text-[10.5px] text-muted" title="LLM 自报置信度">
          置信
          <span className="relative h-1 w-12 overflow-hidden rounded-full bg-parchment">
            <span className={cx("absolute inset-y-0 left-0", sm.dot)} style={{ width: `${conf * 100}%` }} />
          </span>
          <span className="font-mono">{conf.toFixed(2)}</span>
        </span>
      </header>

      <h4 className="mt-1.5 font-serif text-[14.5px] leading-snug text-ink">{a.title}</h4>

      {a.summary_zh && <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{a.summary_zh}</p>}

      {a.scope_summary && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
          <span className="mr-1 rounded bg-parchment px-1 py-px text-[10.5px] text-ink-soft">适用范围</span>
          {a.scope_summary}
        </p>
      )}

      {a.evidence.length > 0 ? (
        <div className="mt-2.5 space-y-1.5">
          {a.evidence.map((ev, i) => (
            <QuoteButton
              key={i}
              ev={ev}
              active={
                isFocused &&
                focus?.source === "evidence" &&
                focus.span?.[0] === ev.char_span[0] &&
                focus.span?.[1] === ev.char_span[1]
              }
              softClass={sm.soft}
              onClick={(e) => {
                e.stopPropagation();
                onFocusEvidence(a, i);
              }}
            />
          ))}
        </div>
      ) : (
        <p className="mt-2.5 rounded-md bg-paper px-2.5 py-1.5 text-[11.5px] italic text-muted">
          无可回溯引句（摘要信息不足或未对观点表态），未编造引证。
        </p>
      )}

      {a.matched_claim_ids.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1 text-[10.5px] text-muted">
          匹配 NanoClaim
          {a.matched_claim_ids.map((c) => (
            <span key={c} className="rounded border border-hairline px-1 font-mono text-ink-soft">
              {c}
            </span>
          ))}
        </p>
      )}
    </article>
  );
}

function QuoteButton({
  ev,
  active,
  softClass,
  onClick,
}: {
  ev: Evidence;
  active: boolean;
  softClass: string;
  onClick: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "group block w-full rounded-md border px-3 py-2 text-left transition",
        active ? "border-ink/50 bg-parchment" : "border-hairline bg-paper hover:border-ink/30",
      )}
      title="点击在原摘要中按 char_span 精确高亮"
    >
      <span className={cx("font-serif text-[13px] italic leading-relaxed text-ink", active && softClass)}>
        “{ev.verbatim_quote}”
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-muted">
        <SpanCheck ok={ev.span_verified} />
        <span>{ev.sent_ids.join(", ") || "—"}</span>
        <span>
          [{ev.char_span[0]}, {ev.char_span[1]})
        </span>
        <span className="ml-auto font-sans text-ink-soft opacity-0 transition group-hover:opacity-100">
          定位原句 →
        </span>
      </span>
    </button>
  );
}

function toRoman(n: number): string {
  return ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][n] ?? String(n);
}

function formatPct(r: number): string {
  if (!Number.isFinite(r)) return "—";
  const p = r * 100;
  return `${p >= 99.95 ? 100 : p.toFixed(1)}%`;
}
