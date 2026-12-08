import type { ReactNode } from "react";
import { STANCE_META } from "../constants";
import type { Stance } from "../types";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function StanceBadge({ stance, size = "md" }: { stance: Stance; size?: "sm" | "md" }) {
  const m = STANCE_META[stance] ?? STANCE_META.IRRELEVANT;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full border font-semibold tracking-wide",
        size === "sm" ? "px-1.5 py-px text-[10px]" : "px-2 py-0.5 text-[11px]",
        m.badge,
      )}
      title={`${stance} · ${m.zh}`}
    >
      <span className={cx("h-1.5 w-1.5 rounded-full", m.dot)} />
      {stance}
      <span className="font-normal opacity-80">{m.zh}</span>
    </span>
  );
}

export function PaperIdChip({
  paperId,
  stance,
  onClick,
  active,
}: {
  paperId: string;
  stance?: Stance;
  onClick?: () => void;
  active?: boolean;
}) {
  const m = stance ? STANCE_META[stance] : undefined;
  const cls = cx(
    "inline-flex items-center gap-1 rounded border px-1.5 py-px font-mono text-[11px] transition-colors",
    m ? m.badge : "border-hairline bg-parchment text-ink-soft",
    onClick && "hover:border-ink/50",
    active && "ring-1 ring-ink",
  );
  if (!onClick) return <span className={cls}>{paperId}</span>;
  return (
    <button type="button" className={cls} onClick={onClick} title={`在溯源面板中查看 ${paperId}`}>
      {m && <span className={cx("h-1.5 w-1.5 rounded-full", m.dot)} />}
      {paperId}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx("animate-spin", className ?? "h-3.5 w-3.5")} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function SpanCheck({ ok, className }: { ok: boolean; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-0.5 rounded px-1 py-px font-mono text-[10px] font-semibold",
        ok ? "bg-[#ECFDF5] text-[#0F766E]" : "bg-[#FEF2F2] text-[#B91C1C]",
        className,
      )}
      title={ok ? "Exact-Span 校验通过：abstract[start:end] == verbatim_quote" : "Span 未通过校验"}
    >
      Span {ok ? "✓" : "✗"}
    </span>
  );
}

export function PaneHeader({
  eyebrow,
  title,
  right,
}: {
  eyebrow: string;
  title: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3 border-b border-hairline bg-paper/90 px-4 pb-2.5 pt-3 backdrop-blur">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="truncate font-serif text-[17px] leading-tight text-ink">{title}</h2>
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}

export function WarningBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-md border border-[#EAB308]/50 bg-warn-bg px-3 py-2 text-[12.5px] leading-snug text-[#713F12]">
      <span aria-hidden className="mt-px">⚠</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
