import csv
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from tempfile import NamedTemporaryFile

from .config import csv_path, store_path
from .schemas import PaperRecord
from .splitter import split_sentences


def atomic_write(path, chunks):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        try:
            file.writelines(chunks)
            file.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def ingest(source=None, store=None):
    source = csv_path() if source is None else Path(source)
    store = store_path() if store is None else Path(store)
    papers = {}
    exact = defaultdict(list)
    titles = defaultdict(list)
    with source.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            pid, title, abstract = (row[k] for k in ("paper_id", "title", "abstract"))
            if pid in papers:
                raise ValueError(f"重复的 paper_id {pid}")
            sentences = split_sentences(abstract)
            digest = hashlib.sha256(abstract.encode()).hexdigest()
            title_norm = " ".join(title.casefold().split())
            length = len(abstract.strip())
            flags = [flag for flag, condition in (
                ("truncated_abstract", length < 80), ("short_abstract", length < 250),
                ("structured_headings", any(s.section_label for s in sentences)),
                ("html_tags", re.search(r"</?[A-Za-z][^<>]*>", abstract)),
                ("latex_math", re.search(r"\$|\\[([]", abstract)),
                ("upstream_span_mismatch", row["stage1_span_matches_source"].lower() == "false"),
            ) if condition]
            papers[pid] = PaperRecord(
                paper_id=pid, original_id=row["original_id"], title=title, title_norm=title_norm,
                abstract=abstract, paper_type=row["paper_type"], abstract_len=len(abstract),
                abstract_sha256=digest, quality_flags=flags, sentences=sentences,
                fairness_privacy_method=row["fairness_privacy_method"],
                object_is_social=row["object_is_social"],
            )
            exact[title_norm, digest].append(pid)
            titles[title_norm].append(pid)
    duplicates = [ids for ids in exact.values() if len(ids) > 1]
    for ids in duplicates:
        group = "duplicate_" + min(ids)
        for pid in ids:
            papers[pid].exact_duplicate_group = group
    report = {
        "papers_count": len(papers), "errors": 0,
        "sentence_count": sum(len(p.sentences) for p in papers.values()),
        "span_resolvability_rate": 1.0,
        "exact_duplicate_groups": duplicates,
        "same_title_different_abstract_groups": [
            ids for ids in titles.values() if len({papers[i].abstract_sha256 for i in ids}) > 1
        ],
        "quality_flags": dict(Counter(f for p in papers.values() for f in p.quality_flags)),
    }
    atomic_write(store / "papers.jsonl", (p.model_dump_json() + "\n" for p in papers.values()))
    atomic_write(store / "ingest_report.json", [json.dumps(report, ensure_ascii=False, indent=2)])
    return report


class Retriever:
    def __init__(self, store=None):
        self.store = store_path() if store is None else Path(store)
        self._papers = {}
        self._stamp = None

    def all(self):
        path = self.store / "papers.jsonl"
        try:
            stamp = path.stat().st_mtime_ns
        except FileNotFoundError:
            self._papers, self._stamp = {}, None
            return self._papers
        if stamp != self._stamp:
            with path.open(encoding="utf-8") as file:
                papers = (PaperRecord.model_validate_json(line) for line in file)
                self._papers = {paper.paper_id: paper for paper in papers}
            self._stamp = stamp
        return self._papers

    def get(self, paper_id):
        return self.all()[paper_id]

    def search(self, q="", paper_type=None):
        query = q.strip().casefold()
        return [
            p for p in self.all().values()
            if (not paper_type or p.paper_type == paper_type)
            and any(query in s.casefold() for s in (p.paper_id, p.title, p.abstract))
        ]
