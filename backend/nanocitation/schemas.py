from datetime import datetime
from typing import Literal

from pydantic import AliasChoices, BaseModel, Field, model_validator

Mode = Literal["isolated", "joint"]
Stance = Literal["SUPPORT", "REFUTE", "QUALIFY", "RELATED", "IRRELEVANT"]
Bucket = Literal["support", "oppose_or_qualify", "related", "irrelevant"]
ClaimType = Literal[
    "empirical_finding", "null_or_negative_finding", "conceptual_or_definition",
    "normative_or_policy", "review_synthesis", "methodological",
]
ExtractionStatus = Literal["ok", "no_extractable_claim", "truncated_abstract", "failed"]


class SentenceRecord(BaseModel):
    sid: str
    section_label: str | None = None
    text: str = Field(min_length=1)
    char_span: tuple[int, int]


class PaperRecord(BaseModel):
    paper_id: str
    original_id: str
    title: str
    title_norm: str = ""
    abstract: str
    paper_type: str
    fairness_privacy_method: bool
    object_is_social: bool
    abstract_len: int
    abstract_sha256: str
    exact_duplicate_group: str | None = None
    quality_flags: list[str]
    sentences: list[SentenceRecord]

    @model_validator(mode="after")
    def check_sentences(self):
        end = 0
        for index, sentence in enumerate(self.sentences):
            start, stop = sentence.char_span
            if not (end <= start < stop <= len(self.abstract)
                    and self.abstract[start:stop] == sentence.text
                    and sentence.sid == f"S{index}"):
                raise ValueError("无效的摘要句子区间")
            end = stop
        return self


class ScopeCondition(BaseModel):
    population: str | None = None
    domain: str | None = None
    ai_artifact: str | None = None
    moderator_or_boundary: str | None = None


class Quote(BaseModel):
    sent_ids: list[str] = Field(min_length=1)
    verbatim_quote: str = Field(min_length=1)


class Provenance(Quote):
    char_span: tuple[int, int]


class ClaimDraft(BaseModel):
    assertion: str = Field(min_length=1)
    assertion_zh: str = Field(min_length=1)
    claim_type: ClaimType
    polarity_or_direction: str | None = None
    scope_condition: ScopeCondition = Field(default_factory=ScopeCondition)
    provenance: Quote


class NanoClaim(ClaimDraft):
    claim_id: str
    provenance: Provenance


class ExtractorMeta(BaseModel):
    model: str
    prompt_version: str
    extracted_at: datetime
    span_verified_all: bool
    provider: str | None = None
    base_url: str | None = None
    abstract_sha256: str | None = None


class PaperExtraction(BaseModel):
    paper_id: str
    extraction_status: ExtractionStatus
    extractor_meta: ExtractorMeta
    claims: list[NanoClaim]


class EvidenceItem(Provenance):
    span_verified: Literal[True] = True


class AssessmentDraft(BaseModel):
    paper_id: str
    stance: Stance
    confidence: float = Field(ge=0, le=1)
    summary_zh: str
    scope_summary: str = Field(validation_alias=AliasChoices("scope_summary", "scope_summary_zh"))
    matched_claim_ids: list[str]
    evidence: list[Quote]


class StanceAssessment(AssessmentDraft):
    title: str
    paper_type: str
    ui_bucket: Bucket
    evidence: list[EvidenceItem]
    status: Literal["insufficient_abstract", "unverified_evidence", "assessment_failed"] | None = None
    span_verified: bool = True


class DisagreementAxis(BaseModel):
    axis_type: str
    description_zh: str
    paper_ids: list[str] = Field(min_length=1)


class ConflictAnalysis(BaseModel):
    has_conflict: bool
    conflict_summary_zh: str = ""
    disagreement_axes: list[DisagreementAxis] = Field(default_factory=list, max_length=4)


class RunMetrics(BaseModel):
    span_resolvability_rate: float = Field(ge=0, le=1)
    total_llm_calls: int = Field(ge=0)
    latency_ms: int = Field(ge=0)
    unverified_evidence_count: int = Field(default=0, ge=0)


class ConflictReport(BaseModel):
    run_id: str
    created_at: datetime
    mode: Mode
    viewpoint: str
    input_paper_ids: list[str]
    warnings: list[str]
    assessments: list[StanceAssessment]
    buckets: dict[Bucket, list[str]]
    conflict_analysis: ConflictAnalysis
    metrics: RunMetrics
