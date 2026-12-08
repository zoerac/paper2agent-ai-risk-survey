import asyncio
import json
from pathlib import Path

import pytest

from nanocitation.analyzer import analyze
from nanocitation.llm_client import MockClient
from nanocitation.presets import GOLDEN_VIEWPOINT

GOLDEN = json.loads(Path(__file__).with_name("golden_fixtures.json").read_text(encoding="utf-8"))[
    "golden-anthropomorphism-trust"
]


@pytest.mark.parametrize("mode", ["isolated", "joint"])
def test_golden(corpus, mode):
    result = asyncio.run(analyze(corpus, MockClient(), list(GOLDEN["stances"]), GOLDEN["viewpoint"], mode))
    assert {a.paper_id: a.stance for a in result.assessments} == GOLDEN["stances"]
    assert result.conflict_analysis.has_conflict
    assert result.conflict_analysis.disagreement_axes
    assert result.metrics.span_resolvability_rate == 1
    for a in result.assessments:
        assert a.evidence
        assert all(corpus.get(a.paper_id).abstract[s:e] == ev.verbatim_quote
                   for ev in a.evidence for s, e in [ev.char_span])


def test_input_warnings(corpus):
    result = asyncio.run(analyze(corpus, MockClient(), ["ss_83", "ss_84", "ss_1473"], "Trust"))
    assert any("exact_duplicate_pair" in w for w in result.warnings)
    assert result.assessments[-1].status == "insufficient_abstract"


def test_isolated_span_retries_do_not_leak_other_papers(corpus):
    class InvalidQuotes(MockClient):
        async def complete(self, operation, instructions, payload, feedback=""):
            if operation == "assess":
                assert len(payload["papers"]) == 1
            reply = await super().complete(operation, instructions, payload, feedback)
            if operation == "assess" and reply["assessments"][0]["paper_id"] == "ss_435":
                reply["assessments"][0]["evidence"][0]["verbatim_quote"] = "Fabricated quote."
            return reply

    result = asyncio.run(analyze(corpus, InvalidQuotes(), ["ss_435", "ss_15"], GOLDEN_VIEWPOINT))
    failed, valid = result.assessments
    assert failed.evidence == []
    assert not failed.span_verified
    assert valid.span_verified
    assert result.metrics.unverified_evidence_count == 1
    assert result.metrics.span_resolvability_rate == 0.5
    assert result.metrics.total_llm_calls == 6


def test_accepts_model_scope_summary_zh_field(corpus):
    class LocalizedScope(MockClient):
        async def complete(self, operation, instructions, payload, feedback=""):
            reply = await super().complete(operation, instructions, payload, feedback)
            if operation == "assess":
                for assessment in reply["assessments"]:
                    assessment["scope_summary_zh"] = assessment.pop("scope_summary")
            return reply

    report = asyncio.run(analyze(corpus, LocalizedScope(), ["ss_15"], GOLDEN_VIEWPOINT))
    assert report.assessments[0].stance == "SUPPORT"
    assert report.assessments[0].scope_summary
    assert report.metrics.total_llm_calls == 2
