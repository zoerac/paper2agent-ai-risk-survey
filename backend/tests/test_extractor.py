import asyncio

from nanocitation.extractor import Extractor
from nanocitation.llm_client import MockClient


def test_cache_and_truncation(corpus):
    async def run():
        client = MockClient()
        extractor = Extractor(corpus, client)
        truncated = await extractor.ensure_claims("ss_1473")
        assert truncated.extraction_status == "truncated_abstract"
        assert truncated.claims == []
        assert client.calls == 0
        paper = corpus.get("ss_435")
        result = await extractor.ensure_claims(paper.paper_id)
        assert result.extraction_status == "ok"
        for claim in result.claims:
            start, end = claim.provenance.char_span
            assert paper.abstract[start:end] == claim.provenance.verbatim_quote
        assert await extractor.ensure_claims(paper.paper_id) == result
        assert client.calls == 1
    asyncio.run(run())


def test_extractor_retries_invalid_provenance_and_keeps_failed_cache_retriable(corpus):
    class InvalidQuotes(MockClient):
        async def complete(self, operation, instructions, payload, feedback=""):
            if self.calls:
                assert "无法" in feedback
            reply = await super().complete(operation, instructions, payload, feedback)
            for claim in reply["claims"]:
                claim["provenance"]["verbatim_quote"] = "Fabricated quote."
            return reply

    async def run():
        bad = InvalidQuotes()
        result = await Extractor(corpus, bad).ensure_claims("ss_435")
        assert bad.calls == 3
        assert result.extraction_status == "failed"
        assert result.claims == []
        assert not result.extractor_meta.span_verified_all
        fresh = MockClient()
        assert (await Extractor(corpus, fresh).ensure_claims("ss_435")).extraction_status == "ok"
        assert fresh.calls == 1

    asyncio.run(run())
