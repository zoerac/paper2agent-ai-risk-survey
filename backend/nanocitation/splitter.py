import re

from .schemas import Provenance, Quote, SentenceRecord

HEADINGS = (
    "Design/methodology/approach", "Originality/value", "Practical implications",
    "Social implications", "Research limitations/implications", "Conclusions", "Conclusion",
    "Objectives", "Objective", "Introduction", "Background", "Discussion",
    "Findings", "Methods", "Results", "Purpose",
)
HEADER = re.compile(
    r"(?<!\w)(?P<label>" + "|".join(map(re.escape, HEADINGS))
    + r")(?=\s*[:–—]|[A-Z]|\s+[A-Z]|$)"
)
TERMINATOR = re.compile(r"""[.!?]+["'’”\)\]]*(?=\s|$)""")
ABBREVIATION = re.compile(
    r"\b(?:e\.g|i\.e|et al|vs|Dr|Mr|Mrs|Ms|Prof|Fig|Figs|No|Vol|[A-Z])\.$"
)


def split_sentences(abstract: str) -> list[SentenceRecord]:
    headers = {
        m.start(): m.group("label") for m in HEADER.finditer(abstract)
        if not abstract[:m.start()].strip()
        or abstract[:m.start()].rstrip().endswith((".", "!", "?"))
    }
    boundaries = set(headers) | {0, len(abstract)}
    for match in TERMINATOR.finditer(abstract):
        if not ABBREVIATION.search(abstract[:match.end()]):
            boundaries.add(match.end())
    ordered = sorted(boundaries)
    sentences = []
    label = None
    for start, end in zip(ordered, ordered[1:]):
        label = headers.get(start, label)
        text = abstract[start:end].strip()
        if text:
            start += len(abstract[start:end]) - len(abstract[start:end].lstrip())
            sentences.append(SentenceRecord(
                sid=f"S{len(sentences)}", section_label=label, text=text,
                char_span=(start, start + len(text)),
            ))
    return sentences


def locate_exact_span(abstract, quote, preferred_sent_ids=None, *, sentences=None):
    if not quote.strip():
        return None
    offset, end = 0, len(abstract)
    if preferred_sent_ids is not None:
        sentences = split_sentences(abstract) if sentences is None else sentences
        indices = [i for i, s in enumerate(sentences) if s.sid in preferred_sent_ids]
        if (not indices or len(indices) != len(preferred_sent_ids)
                or indices != list(range(indices[0], indices[-1] + 1))):
            return None
        offset = sentences[indices[0]].char_span[0]
        end = sentences[indices[-1]].char_span[1]
    source = abstract[offset:end]
    found = source.find(quote)
    if found >= 0:
        start = offset + found
        return (start, start + len(quote)), abstract[start:start + len(quote)]
    # Map each normalized character back to its full source range.
    normalized, starts, ends = [], [], []
    for match in re.finditer(r"\s+|\S", source):
        normalized.append(" " if match.group().isspace() else match.group())
        starts.append(offset + match.start())
        ends.append(offset + match.end())
    needle = " ".join(quote.split())
    index = "".join(normalized).find(needle)
    if index >= 0:
        start, stop = starts[index], ends[index + len(needle) - 1]
        return (start, stop), abstract[start:stop]
    return None


def verify_quote(paper, quote: Quote) -> Provenance:
    match = locate_exact_span(
        paper.abstract, quote.verbatim_quote, quote.sent_ids, sentences=paper.sentences
    )
    if match is None:
        raise ValueError(f"引文无法在句子 {quote.sent_ids} 的连续区间内定位")
    span, raw = match
    return Provenance(sent_ids=quote.sent_ids, verbatim_quote=raw, char_span=span)
