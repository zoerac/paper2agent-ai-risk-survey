from nanocitation.config import CSV
from nanocitation.ingest import ingest, Retriever


def test_full_corpus(tmp_path):
    report = ingest(CSV, tmp_path)
    papers = Retriever(tmp_path).all()
    assert len(papers) == report["papers_count"] == 2477
    assert report["errors"] == 0
    assert {frozenset(ids) for ids in report["exact_duplicate_groups"]} == {
        frozenset(("ss_83", "ss_84")), frozenset(("ss_90", "ss_91")),
        frozenset(("ss_706", "ss_707")),
    }
    assert "truncated_abstract" in papers["ss_1473"].quality_flags
    for paper in papers.values():
        assert all(paper.abstract[a:b] == s.text for s in paper.sentences for a, b in [s.char_span])
        assert "".join("".join(s.text.split()) for s in paper.sentences) == "".join(paper.abstract.split())
    assert {"Purpose", "Findings", "Originality/value"} <= {
        s.section_label for s in papers["ss_112"].sentences
    }
    assert {"Methods", "Results", "Discussion"} <= {
        s.section_label for s in papers["ss_3563"].sentences
    }
