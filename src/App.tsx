import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, isAbortError } from "./api";
import {
  staticAnalyze,
  staticHealth,
  staticPaper,
  staticPresets,
  staticRun,
  staticRuns,
} from "./mockDemo";
import { AbstractProvenance } from "./components/AbstractProvenance";
import { EvidenceBoard } from "./components/EvidenceBoard";
import { Header, type HealthStatus } from "./components/Header";
import { PaperPicker } from "./components/PaperPicker";
import { WarningBar } from "./components/ui";
import { FALLBACK_PRESETS, MAX_PAPERS } from "./constants";
import { exportJson, exportMarkdown } from "./lib/export";
import type {
  AnalysisMode,
  ConflictReport,
  DetailState,
  Health,
  NanoClaimItem,
  PaperDetail,
  PaperListItem,
  PaperMeta,
  Preset,
  ProvenanceFocus,
  RunSummary,
  StanceAssessment,
} from "./types";

function metaFromDetail(d: PaperDetail): PaperMeta {
  return {
    paper_id: d.paper_id,
    title: d.title,
    paper_type: d.paper_type,
    abstract_len: d.abstract_len,
    exact_duplicate_group: d.exact_duplicate_group,
    quality_flags: d.quality_flags,
    has_claims: Boolean(d.extraction && d.extraction.claims.length > 0),
  };
}

function metaFromListItem(item: PaperListItem): PaperMeta {
  return {
    paper_id: item.paper_id,
    title: item.title,
    paper_type: item.paper_type,
    abstract_len: item.abstract_len,
    exact_duplicate_group: item.exact_duplicate_group,
    quality_flags: item.quality_flags,
    has_claims: item.has_claims,
  };
}

export default function App() {
  // Backend connectivity & metadata
  const [health, setHealth] = useState<Health | null>(null);
  const [healthStatus, setHealthStatus] = useState<HealthStatus>("checking");
  const [presets, setPresets] = useState<Preset[]>(FALLBACK_PRESETS);
  const [presetsFromBackend, setPresetsFromBackend] = useState(false);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);

  // Selection & query inputs
  const [selectedIds, setSelectedIds] = useState<string[]>(
    FALLBACK_PRESETS[0]?.paper_ids ?? [],
  );
  const [viewpoint, setViewpoint] = useState<string>(FALLBACK_PRESETS[0]?.viewpoint ?? "");
  const [mode, setMode] = useState<AnalysisMode>("isolated");
  const [useMock, setUseMock] = useState(false);
  const [metaById, setMetaById] = useState<Record<string, PaperMeta>>({});

  // Report & run execution state
  const [report, setReport] = useState<ConflictReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [runElapsedMs, setRunElapsedMs] = useState(0);
  const [runError, setRunError] = useState<string | null>(null);
  const runAbortRef = useRef<AbortController | null>(null);
  const runStartRef = useRef<number>(0);

  // Provenance focus & cached paper details
  const [focus, setFocus] = useState<ProvenanceFocus | null>(null);
  const [revealPaperId, setRevealPaperId] = useState<{ id: string; nonce: number } | null>(
    null,
  );
  const [details, setDetails] = useState<Record<string, DetailState>>({});
  const detailsRef = useRef(details);
  detailsRef.current = details;
  const staticModeRef = useRef(false);
  staticModeRef.current = healthStatus === "static";

  const ensurePaperDetail = useCallback(async (paperId: string, force = false) => {
    const cur = detailsRef.current[paperId];
    if (!force && (cur?.status === "loading" || cur?.status === "ok")) return;
    if (staticModeRef.current) {
      try {
        const data = staticPaper(paperId);
        setDetails((prev) => ({ ...prev, [paperId]: { status: "ok", data } }));
        setMetaById((prev) => ({ ...prev, [paperId]: metaFromDetail(data) }));
      } catch (err) {
        const message = err instanceof Error ? err.message : "加载论文详情失败";
        setDetails((prev) => ({ ...prev, [paperId]: { status: "error", message } }));
      }
      return;
    }
    setDetails((prev) => ({ ...prev, [paperId]: { status: "loading" } }));
    try {
      const data = await api.paper(paperId);
      setDetails((prev) => ({ ...prev, [paperId]: { status: "ok", data } }));
      setMetaById((prev) => ({ ...prev, [paperId]: metaFromDetail(data) }));
    } catch (err) {
      if (isAbortError(err)) return;
      const message = err instanceof Error ? err.message : "加载论文详情失败";
      setDetails((prev) => ({ ...prev, [paperId]: { status: "error", message } }));
    }
  }, []);

  // Hydrate missing metadata for selected paper IDs (so basket shows titles & duplicate/truncation warnings)
  useEffect(() => {
    if (healthStatus !== "online" && healthStatus !== "static") return;
    const missing = selectedIds.filter((id) => !metaById[id]);
    if (missing.length === 0) return;
    missing.forEach((id) => {
      void ensurePaperDetail(id);
    });
  }, [selectedIds, metaById, healthStatus, ensurePaperDetail]);

  const applyReport = useCallback(
    (next: ConflictReport, syncInputs: boolean) => {
      setReport(next);
      if (syncInputs) {
        setSelectedIds(next.input_paper_ids);
        setViewpoint(next.viewpoint);
        setMode(next.mode);
      }
      // Focus the first assessment with verified evidence so provenance pane immediately comes alive
      const first =
        next.assessments.find((a) => a.evidence.length > 0) ?? next.assessments[0];
      if (first) {
        const ev = first.evidence[0];
        setFocus({
          paperId: first.paper_id,
          span: ev?.char_span,
          sentIds: ev?.sent_ids,
          quote: ev?.verbatim_quote,
          source: "evidence",
          key: `${next.run_id}:${first.paper_id}:0:${Date.now()}`,
        });
        void ensurePaperDetail(first.paper_id);
      }
    },
    [ensurePaperDetail],
  );

  const loadRunById = useCallback(
    async (runId: string, syncInputs = true) => {
      setReportLoading(true);
      setRunError(null);
      if (staticModeRef.current) {
        try {
          applyReport(staticRun(runId), syncInputs);
        } catch (err) {
          setRunError(err instanceof Error ? err.message : "加载演示运行失败");
        } finally {
          setReportLoading(false);
        }
        return;
      }
      try {
        const r = await api.run(runId);
        applyReport(r, syncInputs);
      } catch (err) {
        if (isAbortError(err)) return;
        setRunError(err instanceof Error ? err.message : "加载历史运行失败");
      } finally {
        setReportLoading(false);
      }
    },
    [applyReport],
  );

  const bootstrapBackend = useCallback(async () => {
    setHealthStatus("checking");
    try {
      const h = await api.health();
      staticModeRef.current = false;
      setHealth(h);
      setHealthStatus("online");

      // Load presets & saved runs in parallel
      setRunsLoading(true);
      const [presetsRes, runsRes] = await Promise.allSettled([api.presets(), api.runs()]);
      if (presetsRes.status === "fulfilled" && presetsRes.value.presets.length > 0) {
        setPresets(presetsRes.value.presets);
        setPresetsFromBackend(true);
      }
      if (runsRes.status === "fulfilled") {
        const list = runsRes.value.runs;
        setRuns(list);
        // Auto-load the newest real isolated run (or newest run) if no report is loaded yet
        if (list.length > 0) {
          const preferred =
            list.find((r) => r.mode === "isolated" && r.has_conflict) ?? list[0];
          void loadRunById(preferred.run_id, true);
        }
      }
      setRunsLoading(false);
    } catch (err) {
      if (isAbortError(err)) return;
      staticModeRef.current = true;
      setHealth(staticHealth());
      setHealthStatus("static");
      setPresets(staticPresets());
      setPresetsFromBackend(false);
      const list = staticRuns();
      setRuns(list);
      setRunsLoading(false);
      if (list.length > 0) {
        const preferred = list.find((r) => r.mode === "isolated" && r.has_conflict) ?? list[0];
        applyReport(staticRun(preferred.run_id), true);
      }
    }
  }, [applyReport, loadRunById]);

  useEffect(() => {
    void bootstrapBackend();
  }, [bootstrapBackend]);

  // Elapsed timer while analysis is running
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setRunElapsedMs(Date.now() - runStartRef.current);
    }, 200);
    return () => window.clearInterval(t);
  }, [running]);

  const handleTogglePaper = useCallback((item: PaperListItem) => {
    setMetaById((prev) => ({ ...prev, [item.paper_id]: metaFromListItem(item) }));
    setSelectedIds((prev) => {
      if (prev.includes(item.paper_id)) {
        return prev.filter((id) => id !== item.paper_id);
      }
      if (prev.length >= MAX_PAPERS) return prev;
      return [...prev, item.paper_id];
    });
  }, []);

  const handleRemovePaper = useCallback((paperId: string) => {
    setSelectedIds((prev) => prev.filter((id) => id !== paperId));
  }, []);

  const handleClearPapers = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const handleSeenItems = useCallback((items: PaperListItem[]) => {
    setMetaById((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const item of items) {
        if (!next[item.paper_id]) {
          next[item.paper_id] = metaFromListItem(item);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const handleLoadPreset = useCallback(
    (preset: Preset) => {
      setSelectedIds(preset.paper_ids);
      setViewpoint(preset.viewpoint);
      setRunError(null);
      if (preset.paper_ids[0]) {
        const pid = preset.paper_ids[0];
        setFocus({ paperId: pid, source: "basket", key: `preset:${pid}:${Date.now()}` });
        void ensurePaperDetail(pid);
      }
    },
    [ensurePaperDetail],
  );

  const handleRunAnalyze = useCallback(async () => {
    if (selectedIds.length === 0 || !viewpoint.trim() || running) return;
    if (staticModeRef.current) {
      setRunError(null);
      try {
        const res = staticAnalyze({
          paper_ids: selectedIds,
          viewpoint: viewpoint.trim(),
          mode,
          use_mock: useMock,
        });
        setRuns(staticRuns());
        applyReport(res, false);
      } catch (err) {
        setRunError(err instanceof Error ? err.message : "静态演示分析失败");
      }
      return;
    }
    runAbortRef.current?.abort();
    const ctrl = new AbortController();
    runAbortRef.current = ctrl;
    runStartRef.current = Date.now();
    setRunElapsedMs(0);
    setRunning(true);
    setRunError(null);

    try {
      const res = await api.analyze(
        {
          paper_ids: selectedIds,
          viewpoint: viewpoint.trim(),
          mode,
          use_mock: useMock,
        },
        ctrl.signal,
      );
      applyReport(res, false);
      // Refresh runs list, health extracted count, and analyzed paper details (for newly extracted NanoClaims)
      void api.runs().then((r) => setRuns(r.runs)).catch(() => {});
      void api.health().then((h) => setHealth(h)).catch(() => {});
      res.input_paper_ids.forEach((pid) => {
        void ensurePaperDetail(pid, true);
      });
    } catch (err) {
      if (isAbortError(err)) return;
      if (err instanceof ApiError && err.unreachable) {
        setHealthStatus("offline");
      }
      setRunError(err instanceof Error ? err.message : "分析请求失败");
    } finally {
      setRunning(false);
    }
  }, [selectedIds, viewpoint, mode, useMock, running, applyReport, ensurePaperDetail]);

  const handleCancelAnalyze = useCallback(() => {
    runAbortRef.current?.abort();
    setRunning(false);
  }, []);

  const handleFocusEvidence = useCallback(
    (assessment: StanceAssessment, evidenceIndex: number) => {
      const ev = assessment.evidence[evidenceIndex];
      setFocus({
        paperId: assessment.paper_id,
        span: ev?.char_span,
        sentIds: ev?.sent_ids,
        quote: ev?.verbatim_quote,
        source: "evidence",
        key: `ev:${assessment.paper_id}:${evidenceIndex}:${Date.now()}`,
      });
      void ensurePaperDetail(assessment.paper_id);
    },
    [ensurePaperDetail],
  );

  const handleFocusPaperFromBoard = useCallback(
    (paperId: string) => {
      const assessment = report?.assessments.find((a) => a.paper_id === paperId);
      const ev = assessment?.evidence[0];
      setFocus({
        paperId,
        span: ev?.char_span,
        sentIds: ev?.sent_ids,
        quote: ev?.verbatim_quote,
        source: "chip",
        key: `chip:${paperId}:${Date.now()}`,
      });
      setRevealPaperId({ id: paperId, nonce: Date.now() });
      void ensurePaperDetail(paperId);
    },
    [report, ensurePaperDetail],
  );

  const handleFocusPaperFromBasket = useCallback(
    (paperId: string) => {
      const assessment = report?.assessments.find((a) => a.paper_id === paperId);
      const ev = assessment?.evidence[0];
      setFocus({
        paperId,
        span: ev?.char_span,
        sentIds: ev?.sent_ids,
        quote: ev?.verbatim_quote,
        source: "basket",
        key: `basket:${paperId}:${Date.now()}`,
      });
      void ensurePaperDetail(paperId);
    },
    [report, ensurePaperDetail],
  );

  const handleSelectClaim = useCallback((paperId: string, claim: NanoClaimItem) => {
    setFocus({
      paperId,
      span: claim.provenance.char_span,
      sentIds: claim.provenance.sent_ids,
      quote: claim.provenance.verbatim_quote,
      source: "claim",
      key: `claim:${paperId}:${claim.claim_id}:${Date.now()}`,
    });
  }, []);

  const focusedAssessment = useMemo(() => {
    if (!focus || !report) return null;
    return report.assessments.find((a) => a.paper_id === focus.paperId) ?? null;
  }, [focus, report]);

  return (
    <div className="flex h-full min-h-screen flex-col bg-paper text-ink">
      <Header
        health={health}
        healthStatus={healthStatus}
        onRetryHealth={() => void bootstrapBackend()}
        runs={runs}
        runsLoading={runsLoading}
        selectedRunId={report?.run_id ?? null}
        onSelectRun={(id) => void loadRunById(id, true)}
        report={report}
        onExportJson={() => report && exportJson(report)}
        onExportMarkdown={() => report && exportMarkdown(report)}
      />

      {healthStatus === "static" && (
        <div className="shrink-0 border-b border-hairline bg-parchment/60 px-5 py-1.5 text-[12px] text-ink-soft">
          静态 Mock 演示模式（GitHub Pages / 无后端环境）：已内置 Golden 5 篇原文与实测/规则分析，支持切换{" "}
          <span className="font-mono">isolated</span> vs <span className="font-mono">joint</span>、修改观点跑 Mock
          及 <span className="font-mono">char_span</span> 原句高亮；全量 2,477 篇请本地启动 FastAPI 后端。
        </div>
      )}

      {healthStatus === "offline" && (
        <div className="shrink-0 border-b border-hairline bg-card px-5 py-2">
          <WarningBar>
            <span>
              无法连接 FastAPI 后端（<code className="font-mono">127.0.0.1:8765</code>
              ）。请先在终端启动：
              <code className="mx-1 rounded bg-parchment px-1.5 py-0.5 font-mono text-[11px]">
                cd backend &amp;&amp; uv run uvicorn nanocitation.api:app --host 127.0.0.1 --port 8765
              </code>
              后点击右上角重试。
            </span>
          </WarningBar>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[336px_minmax(420px,1fr)_396px]">
        <PaperPicker
          online={healthStatus === "online"}
          staticMode={healthStatus === "static"}
          presets={presets}
          presetsFromBackend={presetsFromBackend}
          onLoadPreset={handleLoadPreset}
          selectedIds={selectedIds}
          metaById={metaById}
          onToggle={handleTogglePaper}
          onRemove={handleRemovePaper}
          onClear={handleClearPapers}
          onSeen={handleSeenItems}
          onFocusPaper={handleFocusPaperFromBasket}
          focusedPaperId={focus?.paperId ?? null}
          viewpoint={viewpoint}
          onViewpointChange={setViewpoint}
          mode={mode}
          onModeChange={setMode}
          useMock={useMock}
          onUseMockChange={setUseMock}
          running={running}
          runElapsedMs={runElapsedMs}
          runError={runError}
          onRun={() => void handleRunAnalyze()}
          onCancel={handleCancelAnalyze}
        />

        <EvidenceBoard
          report={report}
          reportLoading={reportLoading}
          running={running}
          focus={focus}
          revealPaperId={revealPaperId}
          onFocusEvidence={handleFocusEvidence}
          onFocusPaper={handleFocusPaperFromBoard}
        />

        <AbstractProvenance
          focus={focus}
          detail={focus ? details[focus.paperId] : undefined}
          assessment={focusedAssessment}
          onSelectClaim={handleSelectClaim}
          onSelectEvidence={handleFocusEvidence}
          onRetryDetail={(pid) => void ensurePaperDetail(pid, true)}
        />
      </div>
    </div>
  );
}
