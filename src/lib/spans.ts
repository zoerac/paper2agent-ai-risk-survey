import type { CharSpan, Sentence } from "../types";

export type HighlightKind = "evidence" | "claim";

export interface HighlightRange {
  id: string;
  start: number;
  end: number;
  kind: HighlightKind;
  active: boolean;
  /** Optional label used for the title tooltip. */
  label?: string;
}

export interface Segment {
  start: number;
  end: number;
  /** Raw, unmodified slice of the abstract: abstract.slice(start, end). */
  text: string;
  ranges: HighlightRange[];
  /** Sentence whose first character is this segment's first character. */
  sentenceStart?: Sentence;
  /** First segment of the active range — used as the scroll anchor. */
  isActiveAnchor: boolean;
}

/** A span is usable only if it indexes strictly inside the raw abstract. */
export function isValidSpan(span: CharSpan | undefined | null, length: number): span is CharSpan {
  if (!span || !Array.isArray(span) || span.length !== 2) return false;
  const [s, e] = span;
  return Number.isInteger(s) && Number.isInteger(e) && s >= 0 && e <= length && s < e;
}

/** Client-side re-verification of the backend's Exact-Span gate. */
export function verifySpan(abstract: string, span: CharSpan, quote: string | undefined): boolean {
  if (!isValidSpan(span, abstract.length)) return false;
  if (quote === undefined) return true;
  return abstract.slice(span[0], span[1]) === quote;
}

/**
 * Split the raw abstract into contiguous segments at every highlight/sentence
 * boundary. The abstract string is only ever *sliced* — never normalised or
 * mutated — so every rendered character keeps its exact char offset.
 */
export function segmentAbstract(
  abstract: string,
  ranges: HighlightRange[],
  sentences: Sentence[],
): Segment[] {
  const len = abstract.length;
  const valid = ranges.filter((r) => isValidSpan([r.start, r.end], len));
  const sentStarts = new Map<number, Sentence>();
  for (const s of sentences) {
    if (isValidSpan(s.char_span, len) && !sentStarts.has(s.char_span[0])) {
      sentStarts.set(s.char_span[0], s);
    }
  }

  const cuts = new Set<number>([0, len]);
  for (const r of valid) {
    cuts.add(r.start);
    cuts.add(r.end);
  }
  for (const k of sentStarts.keys()) cuts.add(k);
  const points = [...cuts].sort((a, b) => a - b);

  const activeStart = valid.find((r) => r.active)?.start;
  let anchorUsed = false;

  const segments: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;
    const covering = valid.filter((r) => r.start <= start && r.end >= end);
    const isActiveAnchor = !anchorUsed && activeStart !== undefined && start === activeStart;
    if (isActiveAnchor) anchorUsed = true;
    segments.push({
      start,
      end,
      text: abstract.slice(start, end),
      ranges: covering,
      sentenceStart: sentStarts.get(start),
      isActiveAnchor,
    });
  }
  return segments;
}

/** Sentence ids whose char_span overlaps the given span. */
export function sentIdsForSpan(sentences: Sentence[], span: CharSpan): string[] {
  return sentences
    .filter((s) => s.char_span[0] < span[1] && s.char_span[1] > span[0])
    .map((s) => s.sid);
}
