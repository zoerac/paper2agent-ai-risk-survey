import { useEffect, useMemo, useState } from "react";
import { api, ApiError, isAbortError } from "../api";
import { staticPapers } from "../mockDemo";
import {
  MAX_PAPERS,
  PAPER_TYPES,
  RECOMMENDED_PAPERS,
  isTruncated,
  paperTypeZh,
  qualityFlagZh,
} from "../constants";
import type { AnalysisMode, PaperListItem, PaperMeta, Preset } from "../types";
import { cx, PaneHeader, Spinner, WarningBar } from "./ui";

const PAGE_SIZE = 25;

interface Props {
  online: boolean;
  staticMode: boolean;
  presets: Preset[];
  presetsFromBackend: boolean;
  onLoadPreset: (preset: Preset) => void;
  selectedIds: string[];
  metaById: Record<string, PaperMeta>;
  onToggle: (item: PaperListItem) => void;
  onRemove: (paperId: string) => void;
  onClear: () => void;
  onSeen: (items: PaperListItem[]) => void;
  onFocusPaper: (paperId: string) => void;
  focusedPaperId: string | null;
  viewpoint: string;
  onViewpointChange: (v: string) => void;
  mode: AnalysisMode;
  onModeChange: (m: AnalysisMode) => void;
  useMock: boolean;
  onUseMockChange: (v: boolean) => void;
  running: boolean;
  runElapsedMs: number;
  runError: string | null;
  onRun: () => void;
  onCancel: () => void;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Client-side input checks mirroring backend step 2.1 (duplicate group / truncated). */
export function computeSelectionWarnings(selectedIds: string[], metaById: Record<string, PaperMeta>) {
  const groups = new Map<string, string[]>();
  const truncated: string[] = [];
  for (const id of selectedIds) {
    const m = metaById[id];
    if (!m) continue;
    if (m.exact_duplicate_group) {
      const arr = groups.get(m.exact_duplicate_group) ?? [];
      arr.push(id);
      groups.set(m.exact_duplicate_group, arr);
    }
    if (isTruncated(m)) truncated.push(id);
  }
  const duplicates = [...groups.entries()].filter(([, ids]) => ids.length > 1);
  return { duplicates, truncated };
}

function progressStage(elapsedMs: number, mode: AnalysisMode, n: number): string {
  const s = elapsedMs / 1000;
  if (s < 0.8) return "步骤 2.1 · 输入核检（存在性 / 重复组 / 截断摘要）";
  if (mode === "joint") {
    if (s < 6) return `Joint 基线 · ${n} 篇摘要拼接为单个 Prompt 联合判定`;
    return "Exact-Span 校验闸门 · 回溯原摘要 char_span";
  }
  if (s < 6) return `步骤 2.2 · ${n} 路并发单篇独立盲判（互不可见）`;
  if (s < 12) return "步骤 2.3 · Exact-Span 校验闸门（失败自动重试 ≤2 次）";
  return "步骤 2.4 · 确定性分桶 + 分歧轴归因";
}

export function PaperPicker(props: Props) {
  const {
    online,
    staticMode,
    presets,
    presetsFromBackend,
    onLoadPreset,
    selectedIds,
    metaById,
    onToggle,
    onRemove,
    onClear,
    onSeen,
    onFocusPaper,
    focusedPaperId,
    viewpoint,
    onViewpointChange,
    mode,
    onModeChange,
    useMock,
    onUseMockChange,
    running,
    runElapsedMs,
    runError,
    onRun,
    onCancel,
  } = props;

  const [q, setQ] = useState("");
  const [paperType, setPaperType] = useState("");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q.trim(), 250);
  const [list, setList] = useState<{ total: number; items: PaperListItem[] } | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  useEffect(() => setPage(1), [debouncedQ, paperType]);

  useEffect(() => {
    if (!online && staticMode) {
      const res = staticPapers({ q: debouncedQ, paper_type: paperType, page, page_size: PAGE_SIZE });
      setList({ total: res.total, items: res.items });
      setListError(null);
      setListLoading(false);
      onSeen(res.items);
      return;
    }
    if (!online) return;
    const ctrl = new AbortController();
    setListLoading(true);
    setListError(null);
    api
      .papers({ q: debouncedQ, paper_type: paperType, page, page_size: PAGE_SIZE }, ctrl.signal)
      .then((res) => {
        setList({ total: res.total, items: res.items });
        onSeen(res.items);
      })
      .catch((err) => {
        if (isAbortError(err)) return;
        setListError(err instanceof ApiError ? err.message : String(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setListLoading(false);
      });
    return () => ctrl.abort();
    // onSeen is stable (useCallback in App)
  }, [online, staticMode, debouncedQ, paperType, page, onSeen]);

  const canInteract = online || staticMode;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const warnings = useMemo(
    () => computeSelectionWarnings(selectedIds, metaById),
    [selectedIds, metaById],
  );
  const totalPages = list ? Math.max(1, Math.ceil(list.total / PAGE_SIZE)) : 1;
  const full = selectedIds.length >= MAX_PAPERS;
  const canRun = canInteract && !running && selectedIds.length >= 1 && viewpoint.trim().length > 0;

  return (
    <aside className="flex min-h-0 flex-col border-r border-hairline bg-paper">
      <PaneHeader eyebrow="Step 1 · Input" title="选篇与观点输入" />

      <div className="pane-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Presets */}
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <p className="eyebrow">一键黄金样例</p>
            {!presetsFromBackend && (
              <span className="text-[10.5px] text-muted">
                {staticMode ? "静态演示 · Golden 5 篇" : "内置 · 后端预设不可用"}
              </span>
            )}
          </div>
          <div className="space-y-2">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onLoadPreset(p)}
                disabled={running}
                className="group block w-full rounded-lg border border-hairline bg-card p-3 text-left shadow-[0_1px_0_rgba(24,24,27,0.03)] transition hover:border-ink/40 hover:shadow-sm disabled:opacity-60"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-serif text-[14.5px] leading-snug text-ink">
                    {p.name_zh}
                  </span>
                  <span className="shrink-0 rounded bg-ink px-1.5 py-0.5 text-[10.5px] text-paper opacity-80 group-hover:opacity-100">
                    加载
                  </span>
                </div>
                {p.description_zh && (
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">{p.description_zh}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.paper_ids.map((id) => (
                    <span
                      key={id}
                      className="rounded border border-hairline bg-parchment px-1 font-mono text-[10.5px] text-ink-soft"
                    >
                      {id}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Search */}
        <section>
          <p className="eyebrow mb-2">
            {staticMode
              ? "检索 Golden 5 篇演示原文（本地全库 2,477 篇）"
              : "检索 2,477 篇（paper_id / 标题 / 摘要关键词）"}
          </p>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="如 ss_435、trust、uncanny valley"
                className="w-full rounded-md border border-hairline bg-card py-1.5 pl-7 pr-2 text-[13px] outline-none placeholder:text-muted/70 focus:border-ink/50"
              />
              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[13px] text-muted">
                ⌕
              </span>
            </div>
            <select
              value={paperType}
              onChange={(e) => setPaperType(e.target.value)}
              className="w-[104px] shrink-0 rounded-md border border-hairline bg-card px-1.5 text-[12px] outline-none focus:border-ink/50"
              aria-label="paper_type 筛选"
            >
              <option value="">全部类型</option>
              {PAPER_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.zh}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-2 overflow-hidden rounded-lg border border-hairline bg-card">
            {!canInteract ? (
              <p className="px-3 py-6 text-center text-[12.5px] text-muted">
                后端未连接，暂无法检索。仍可使用上方黄金样例填充篮子。
              </p>
            ) : listError ? (
              <p className="px-3 py-6 text-center text-[12.5px] text-[#B91C1C]">{listError}</p>
            ) : !list && listLoading ? (
              <p className="flex items-center justify-center gap-2 px-3 py-6 text-[12.5px] text-muted">
                <Spinner /> 检索中…
              </p>
            ) : list && list.items.length === 0 ? (
              <p className="px-3 py-6 text-center text-[12.5px] text-muted">无匹配论文</p>
            ) : (
              <ul
                className={cx(
                  "max-h-[300px] divide-y divide-hairline overflow-y-auto pane-scroll transition-opacity",
                  listLoading && "opacity-60",
                )}
              >
                {list?.items.map((item) => {
                  const checked = selectedSet.has(item.paper_id);
                  const disabled = !checked && full;
                  const trunc = isTruncated(item);
                  return (
                    <li key={item.paper_id}>
                      <label
                        className={cx(
                          "flex cursor-pointer gap-2.5 px-3 py-2 transition-colors",
                          checked ? "bg-parchment/70" : "hover:bg-paper",
                          disabled && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled || running}
                          onChange={() => onToggle(item)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#18181B]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] text-ink-soft">
                              {item.paper_id}
                            </span>
                            <span className="text-[10.5px] text-muted">
                              {paperTypeZh(item.paper_type)}
                            </span>
                            {item.has_claims ? (
                              <span
                                className="rounded bg-[#ECFDF5] px-1 text-[10px] text-[#0F766E]"
                                title={`已离线抽取 ${item.claims_count} 条 NanoClaim`}
                              >
                                已抽取 · {item.claims_count}
                              </span>
                            ) : (
                              <span
                                className="rounded bg-zinc-100 px-1 text-[10px] text-zinc-500"
                                title="未离线抽取：分析时按需即时抽取"
                              >
                                未抽取
                              </span>
                            )}
                            {item.exact_duplicate_group && (
                              <span
                                className="rounded bg-warn-bg px-1 text-[10px] text-warn"
                                title={`重复组 ${item.exact_duplicate_group}`}
                              >
                                重复组
                              </span>
                            )}
                            {trunc && (
                              <span className="rounded bg-warn-bg px-1 text-[10px] text-warn">
                                截断
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink">
                            {item.title}
                          </p>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {list && list.total > 0 && (
              <div className="flex items-center justify-between border-t border-hairline bg-paper px-3 py-1.5 text-[11.5px] text-muted">
                <span>
                  共 <span className="font-mono text-ink-soft">{list.total.toLocaleString()}</span> 篇
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1 || listLoading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded px-1.5 py-0.5 hover:bg-parchment disabled:opacity-40"
                  >
                    ‹ 上一页
                  </button>
                  <span className="font-mono">
                    {page}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages || listLoading}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded px-1.5 py-0.5 hover:bg-parchment disabled:opacity-40"
                  >
                    下一页 ›
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Basket */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="eyebrow">
              已选论文篮{" "}
              <span
                className={cx(
                  "ml-1 font-mono normal-case tracking-normal",
                  selectedIds.length === RECOMMENDED_PAPERS ? "text-[#0F766E]" : "text-ink-soft",
                )}
              >
                {selectedIds.length} / {RECOMMENDED_PAPERS}
              </span>
            </p>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                disabled={running}
                className="text-[11px] text-muted hover:text-ink disabled:opacity-50"
              >
                清空
              </button>
            )}
          </div>

          {(warnings.duplicates.length > 0 || warnings.truncated.length > 0) && (
            <div className="mb-2 space-y-1.5">
              {warnings.duplicates.map(([group, ids]) => (
                <WarningBar key={group}>
                  <b>重复记录：</b>
                  <span className="font-mono">{ids.join(" + ")}</span> 属同一完全重复组（
                  <span className="font-mono">{group}</span>），将重复计票。
                </WarningBar>
              ))}
              {warnings.truncated.length > 0 && (
                <WarningBar>
                  <b>截断摘要：</b>
                  <span className="font-mono">{warnings.truncated.join("、")}</span>{" "}
                  无可抽取结论，将标记 insufficient_abstract，不编造引证。
                </WarningBar>
              )}
            </div>
          )}

          {selectedIds.length === 0 ? (
            <div className="rounded-lg border border-dashed border-hairline-strong px-3 py-5 text-center text-[12.5px] leading-relaxed text-muted">
              建议选 <b className="text-ink-soft">5</b> 篇（支持 1–{MAX_PAPERS} 篇）。
              <br />
              勾选检索结果或加载黄金样例。
            </div>
          ) : (
            <ol className="space-y-1.5">
              {selectedIds.map((id, idx) => {
                const m = metaById[id];
                const flagged =
                  isTruncated(m) ||
                  warnings.duplicates.some(([, ids]) => ids.includes(id));
                return (
                  <li
                    key={id}
                    className={cx(
                      "group flex items-start gap-2 rounded-md border bg-card px-2.5 py-1.5",
                      flagged ? "border-[#EAB308]/60" : "border-hairline",
                      focusedPaperId === id && "ring-1 ring-ink/40",
                    )}
                  >
                    <span className="mt-0.5 w-4 shrink-0 text-right font-mono text-[10.5px] text-muted">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => onFocusPaper(id)}
                      title="在右侧溯源面板查看原文"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-ink-soft">{id}</span>
                        {m && (
                          <span className="text-[10.5px] text-muted">{paperTypeZh(m.paper_type)}</span>
                        )}
                        {m?.quality_flags
                          .filter((f) => f !== "structured_headings")
                          .slice(0, 2)
                          .map((f) => (
                            <span key={f} className="rounded bg-warn-bg px-1 text-[10px] text-warn">
                              {qualityFlagZh(f)}
                            </span>
                          ))}
                      </div>
                      <p className="truncate text-[12px] text-ink">
                        {m?.title ?? <span className="italic text-muted">元数据加载中…</span>}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(id)}
                      disabled={running}
                      className="shrink-0 rounded px-1 text-[13px] leading-none text-muted opacity-60 hover:bg-parchment hover:text-ink group-hover:opacity-100 disabled:opacity-30"
                      aria-label={`移除 ${id}`}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Viewpoint + mode */}
        <section className="space-y-3">
          <div>
            <label htmlFor="viewpoint" className="eyebrow mb-2 block">
              观点 Q（待核验的论断）
            </label>
            <textarea
              id="viewpoint"
              value={viewpoint}
              onChange={(e) => onViewpointChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canRun) onRun();
              }}
              rows={3}
              placeholder="e.g. Enhancing the anthropomorphism (human-likeness) of AI agents increases user trust."
              className="w-full resize-y rounded-md border border-hairline bg-card px-2.5 py-2 font-serif text-[14px] leading-relaxed outline-none placeholder:font-sans placeholder:text-[12px] placeholder:text-muted/70 focus:border-ink/50"
            />
          </div>

          <div>
            <p className="eyebrow mb-1.5">分析模式</p>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-hairline bg-parchment p-1">
              {(
                [
                  { v: "isolated", label: "Isolated 单篇盲判", tag: "推荐" },
                  { v: "joint", label: "Joint 联合基线", tag: "消融" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  disabled={running}
                  onClick={() => onModeChange(opt.v)}
                  className={cx(
                    "rounded-md px-2 py-1.5 text-[12px] transition",
                    mode === opt.v
                      ? "bg-card text-ink shadow-sm ring-1 ring-hairline"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {opt.label}
                  <span
                    className={cx(
                      "ml-1 rounded px-1 text-[10px]",
                      opt.v === "isolated" ? "bg-[#ECFDF5] text-[#0F766E]" : "bg-zinc-200/70 text-zinc-600",
                    )}
                  >
                    {opt.tag}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11.5px] leading-snug text-muted">
              {mode === "isolated"
                ? "每篇独立调用 LLM，互不可见，防止多数派淹没少数派冲突。"
                : "5 篇摘要拼接进单个 Prompt，作为少数派冲突保留率的对照基线。"}
            </p>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-md border border-hairline bg-card px-2.5 py-2">
            <span className="text-[12.5px] text-ink">
              Mock 快速演示
              <span className="ml-1.5 text-[11px] text-muted">确定性规则引擎，无需 API Key</span>
            </span>
            <span className="relative inline-flex">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={useMock}
                disabled={running}
                onChange={(e) => onUseMockChange(e.target.checked)}
              />
              <span className="h-[18px] w-8 rounded-full bg-zinc-300 transition peer-checked:bg-ink" />
              <span className="absolute left-0.5 top-0.5 h-[14px] w-[14px] rounded-full bg-white shadow transition peer-checked:translate-x-[14px]" />
            </span>
          </label>
        </section>
      </div>

      {/* Run footer */}
      <div className="border-t border-hairline bg-card px-4 py-3">
        {runError && !running && (
          <p className="mb-2 rounded-md border border-[#B91C1C]/25 bg-[#FEF2F2] px-2.5 py-1.5 text-[12px] text-[#B91C1C]">
            分析失败：{runError}
          </p>
        )}
        {running ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="flex items-center gap-1.5 text-ink">
                <Spinner /> 分析进行中
              </span>
              <span className="font-mono text-muted">{(runElapsedMs / 1000).toFixed(1)} s</span>
            </div>
            <div className="relative h-1 overflow-hidden rounded-full bg-parchment">
              <div className="absolute inset-y-0 left-0 w-2/5 animate-indeterminate rounded-full bg-ink" />
            </div>
            <p className="mt-1.5 truncate text-[11.5px] text-muted" title="预计阶段（按耗时推断）">
              {progressStage(runElapsedMs, mode, selectedIds.length)}
            </p>
            <button
              type="button"
              onClick={onCancel}
              className="mt-2 w-full rounded-md border border-hairline py-1.5 text-[12px] text-ink-soft hover:bg-parchment"
            >
              取消
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={onRun}
              disabled={!canRun}
              className="w-full rounded-md bg-ink py-2.5 text-[14px] font-medium tracking-wide text-paper shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500 disabled:shadow-none"
            >
              开始分歧分析
              <span className="ml-2 font-mono text-[11px] opacity-60">⌘↵</span>
            </button>
            <p className="mt-1.5 text-center text-[11px] text-muted">
              {!canInteract
                ? "后端离线，无法运行分析"
                : selectedIds.length === 0
                  ? "请先选择至少 1 篇论文"
                  : !viewpoint.trim()
                    ? "请输入观点 Q"
                    : `${selectedIds.length} 篇 · ${mode === "isolated" ? "单篇盲判" : "联合基线"}${
                        useMock ? " · Mock" : staticMode ? " · 静态演示" : ""
                      }`}
            </p>
          </>
        )}
      </div>
    </aside>
  );
}
