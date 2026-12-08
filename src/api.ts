import type {
  AnalyzeRequest,
  ConflictReport,
  Health,
  PaperDetail,
  PaperListResponse,
  PresetsResponse,
  RunsResponse,
} from "./types";

const BASE = "/api";

export class ApiError extends Error {
  readonly status: number;
  /** true when the backend itself could not be reached (network/proxy failure). */
  readonly unreachable: boolean;

  constructor(message: string, status: number, unreachable = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.unreachable = unreachable;
  }
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function extractDetail(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc, msg, type}]
    return detail
      .map((d) => {
        if (d && typeof d === "object" && "msg" in d) {
          const loc = Array.isArray((d as { loc?: unknown }).loc)
            ? ((d as { loc: unknown[] }).loc.join("."))
            : "";
          return `${loc ? loc + ": " : ""}${String((d as { msg: unknown }).msg)}`;
        }
        return JSON.stringify(d);
      })
      .join("; ");
  }
  if (detail != null) return JSON.stringify(detail);
  return null;
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, opts.timeoutMs ?? 15000);

  const external = opts.signal;
  const onExternalAbort = () => ctrl.abort();
  if (external) {
    if (external.aborted) ctrl.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(BASE + path, {
      method: opts.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });

    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!res.ok) {
      // The Vite proxy answers 500/502/504 with an empty body when the
      // FastAPI process is down — treat that as "unreachable".
      const proxyDown = res.status >= 500 && (data === null || typeof data === "string");
      throw new ApiError(
        extractDetail(data) ?? (proxyDown ? "后端服务未响应" : `HTTP ${res.status}`),
        res.status,
        proxyDown,
      );
    }
    if (typeof data === "string") {
      // e.g. SPA index.html fallback when no proxy is configured.
      throw new ApiError("后端返回了非 JSON 响应（/api 代理未生效？）", res.status, true);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isAbortError(err) || ctrl.signal.aborted) {
      if (timedOut) throw new ApiError("请求超时", 0, true);
      throw new DOMException("Aborted", "AbortError");
    }
    throw new ApiError("无法连接后端（127.0.0.1:8765）", 0, true);
  } finally {
    window.clearTimeout(timer);
    external?.removeEventListener("abort", onExternalAbort);
  }
}

export const api = {
  health: (signal?: AbortSignal) => request<Health>("/health", { signal, timeoutMs: 5000 }),

  papers: (
    params: { q?: string; paper_type?: string; page?: number; page_size?: number },
    signal?: AbortSignal,
  ) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set("q", params.q);
    if (params.paper_type) sp.set("paper_type", params.paper_type);
    sp.set("page", String(params.page ?? 1));
    sp.set("page_size", String(params.page_size ?? 25));
    return request<PaperListResponse>(`/papers?${sp.toString()}`, { signal });
  },

  paper: (paperId: string, signal?: AbortSignal) =>
    request<PaperDetail>(`/papers/${encodeURIComponent(paperId)}`, { signal }),

  presets: (signal?: AbortSignal) => request<PresetsResponse>("/presets", { signal }),

  analyze: (body: AnalyzeRequest, signal?: AbortSignal) =>
    request<ConflictReport>("/analyze", {
      method: "POST",
      body,
      signal,
      // Real LLM runs: N isolated calls + retries + 1 axis attribution.
      timeoutMs: 10 * 60 * 1000,
    }),

  runs: (signal?: AbortSignal) => request<RunsResponse>("/runs", { signal }),

  run: (runId: string, signal?: AbortSignal) =>
    request<ConflictReport>(`/runs/${encodeURIComponent(runId)}`, { signal }),
};
