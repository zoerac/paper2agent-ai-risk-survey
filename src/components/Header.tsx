import type { ConflictReport, Health, RunSummary } from "../types";
import { cx, Spinner } from "./ui";

export type HealthStatus = "checking" | "online" | "static" | "offline";

interface Props {
  health: Health | null;
  healthStatus: HealthStatus;
  onRetryHealth: () => void;
  runs: RunSummary[];
  runsLoading: boolean;
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  report: ConflictReport | null;
  onExportJson: () => void;
  onExportMarkdown: () => void;
}

function formatRunTime(iso: string | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export function Header({
  health,
  healthStatus,
  onRetryHealth,
  runs,
  runsLoading,
  selectedRunId,
  onSelectRun,
  report,
  onExportJson,
  onExportMarkdown,
}: Props) {
  const runInList = selectedRunId ? runs.some((r) => r.run_id === selectedRunId) : false;

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-hairline bg-card px-5">
      <div className="flex min-w-0 items-baseline gap-2.5">
        <span
          aria-hidden
          className="flex h-7 w-7 shrink-0 translate-y-1 items-center justify-center rounded-md bg-ink font-serif text-[15px] text-paper"
        >
          §
        </span>
        <h1 className="truncate font-serif text-[18px] tracking-tight text-ink">
          SS7k NanoCitation
          <span className="mx-1.5 text-hairline-strong">·</span>
          <span className="text-ink-soft">分歧保留型文献证据工作台</span>
        </h1>
        <span className="hidden rounded border border-hairline px-1.5 py-px font-mono text-[10px] text-muted xl:inline">
          Phase 1
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2.5">
        {/* Backend health pill */}
        {healthStatus === "online" && health ? (
          <span
            className="hidden items-center gap-1.5 rounded-full border border-hairline bg-paper px-2.5 py-1 text-[11.5px] text-ink-soft md:inline-flex"
            title={`后端在线 · provider=${health.llm_provider} · model=${health.llm_model}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
            <span className="font-mono">{health.papers_count.toLocaleString()}</span> 篇已索引
            <span className="text-hairline-strong">|</span>
            <span className="font-mono">{health.extracted_count.toLocaleString()}</span> 已抽取
            <span className="text-hairline-strong">|</span>
            <span className="max-w-[160px] truncate font-mono">
              {health.llm_provider === "mock" ? "mock" : health.llm_model || health.llm_provider}
            </span>
          </span>
        ) : healthStatus === "checking" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-paper px-2.5 py-1 text-[11.5px] text-muted">
            <Spinner className="h-3 w-3" /> 连接后端…
          </span>
        ) : healthStatus === "static" ? (
          <button
            type="button"
            onClick={onRetryHealth}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#B45309]/30 bg-[#FFFBEB] px-2.5 py-1 text-[11.5px] text-[#B45309] hover:border-[#B45309]/60"
            title="当前为静态 Mock 演示（Golden 5 篇）；点击尝试重连本地后端 127.0.0.1:8765"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
            静态 Mock · 5 篇原文
          </button>
        ) : (
          <button
            type="button"
            onClick={onRetryHealth}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#B91C1C]/30 bg-[#FEF2F2] px-2.5 py-1 text-[11.5px] text-[#B91C1C] hover:border-[#B91C1C]/60"
            title="点击重试连接 127.0.0.1:8765"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]" />
            后端离线 · 重试
          </button>
        )}

        {/* Run history */}
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          <span className="hidden lg:inline">历史运行</span>
          <select
            className="max-w-[260px] rounded-md border border-hairline bg-paper px-2 py-1 font-mono text-[11.5px] text-ink outline-none focus:border-ink/50 disabled:opacity-50"
            value={runInList ? (selectedRunId ?? "") : ""}
            disabled={runs.length === 0}
            onChange={(e) => e.target.value && onSelectRun(e.target.value)}
          >
            <option value="" disabled>
              {runsLoading ? "加载中…" : runs.length ? "选择历史运行…" : "暂无历史运行"}
            </option>
            {runs.map((r) => (
              <option key={r.run_id} value={r.run_id}>
                {formatRunTime(r.created_at)} · {r.mode === "isolated" ? "ISO" : "JNT"}
                {r.has_conflict ? " · ⚡分歧" : ""} · {r.input_paper_ids.length}篇 ·{" "}
                {truncate(r.viewpoint, 36)}
              </option>
            ))}
          </select>
        </label>

        {/* Exports */}
        <div className="flex overflow-hidden rounded-md border border-hairline">
          <button
            type="button"
            disabled={!report}
            onClick={onExportJson}
            className={cx(
              "px-2.5 py-1 text-[12px] transition-colors",
              report ? "bg-card text-ink hover:bg-parchment" : "bg-paper text-muted/60",
            )}
          >
            导出 JSON
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={onExportMarkdown}
            className={cx(
              "border-l border-hairline px-2.5 py-1 text-[12px] transition-colors",
              report ? "bg-card text-ink hover:bg-parchment" : "bg-paper text-muted/60",
            )}
          >
            导出 Markdown 简报
          </button>
        </div>
      </div>
    </header>
  );
}
