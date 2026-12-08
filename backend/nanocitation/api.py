import re

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from .analyzer import analyze
from .config import LLMConfig
from .extractor import ClaimCache
from .ingest import Retriever
from .llm_client import llm_session
from .presets import PRESETS
from .schemas import ConflictReport, Mode


class AnalyzeRequest(BaseModel):
    paper_ids: list[str] = Field(min_length=1, max_length=10)
    viewpoint: str = Field(min_length=1)
    mode: Mode = "isolated"
    use_mock: bool = False

    @field_validator("viewpoint")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("观点不能为空")
        return value


def create_app(retriever=None):
    retriever = Retriever() if retriever is None else retriever
    app = FastAPI(title="NanoCitation")
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    def cache_records():
        config = LLMConfig.load()
        if config.provider != "mock":
            try:
                _, url = config.credentials()
            except RuntimeError:
                url = config.base_url
            config = LLMConfig(config.provider, config.model, url)
        papers = retriever.all()
        records = ClaimCache(retriever.store, config).records(papers)
        if config.provider != "mock":
            mock = ClaimCache(retriever.store, LLMConfig.load(mock=True)).records(papers)
            return {**mock, **records}
        return records

    @app.get("/api/health")
    def health():
        config = LLMConfig.load()
        return {
            "status": "ok", "papers_count": len(retriever.all()),
            "extracted_count": sum(r.extraction_status != "failed" for r in cache_records().values()),
            "llm_provider": config.provider, "llm_model": config.model,
        }

    @app.get("/api/papers")
    def papers(q: str = "", paper_type: str | None = None,
               page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100)):
        found = retriever.search(q, paper_type)
        records = cache_records()
        start = (page - 1) * page_size
        items = []
        for paper in found[start:start + page_size]:
            record = records.get(paper.paper_id)
            count = len(record.claims) if record else 0
            items.append({
                **paper.model_dump(include={
                    "paper_id", "original_id", "title", "paper_type", "abstract_len",
                    "exact_duplicate_group", "quality_flags",
                }),
                "abstract_preview": paper.abstract[:240], "has_claims": bool(count),
                "claims_count": count,
            })
        return {"total": len(found), "page": page, "page_size": page_size, "items": items}

    @app.get("/api/papers/{paper_id}")
    def paper_detail(paper_id: str):
        try:
            paper = retriever.get(paper_id)
        except KeyError:
            raise HTTPException(404, "未找到论文") from None
        record = cache_records().get(paper_id)
        return {**paper.model_dump(), "extraction": {
            "extraction_status": record.extraction_status if record else "not_extracted",
            "claims": record.claims if record else [],
        }}

    @app.get("/api/presets")
    def presets():
        return {"presets": PRESETS}

    @app.post("/api/analyze", response_model=ConflictReport)
    async def run_analysis(request: AnalyzeRequest):
        if len(set(request.paper_ids)) != len(request.paper_ids):
            raise HTTPException(422, "paper_id 不得重复")
        missing = [pid for pid in request.paper_ids if pid not in retriever.all()]
        if missing:
            raise HTTPException(404, {"missing_paper_ids": missing})
        try:
            async with llm_session(request.use_mock) as client:
                return await analyze(
                    retriever, client, request.paper_ids, request.viewpoint, request.mode
                )
        except RuntimeError as error:
            raise HTTPException(502, str(error)) from None

    @app.get("/api/runs")
    def runs():
        reports = [ConflictReport.model_validate_json(p.read_text(encoding="utf-8"))
                   for p in (retriever.store / "runs").glob("run_*.json")]
        return {"runs": [{
            **r.model_dump(include={"run_id", "created_at", "mode", "viewpoint", "input_paper_ids"}),
            "has_conflict": r.conflict_analysis.has_conflict,
            "span_resolvability_rate": r.metrics.span_resolvability_rate,
        } for r in sorted(reports, key=lambda r: r.created_at, reverse=True)]}

    @app.get("/api/runs/{run_id}", response_model=ConflictReport)
    def run_detail(run_id: str):
        if not re.fullmatch(r"run_\d{8}_\d{6}_[a-f0-9]+", run_id):
            raise HTTPException(404, "未找到分析记录")
        try:
            raw = (retriever.store / "runs" / f"{run_id}.json").read_text(encoding="utf-8")
        except FileNotFoundError:
            raise HTTPException(404, "未找到分析记录") from None
        return ConflictReport.model_validate_json(raw)

    return app


app = create_app()


def main():
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8765)


if __name__ == "__main__":
    main()
