import asyncio
import json
import re
from contextlib import asynccontextmanager

from openai import APIError, AsyncOpenAI

from .config import LLMConfig


class RealClient:
    def __init__(self, config, sdk):
        self.config = config
        self.sdk = sdk
        self.calls = 0
        self._limit = asyncio.Semaphore(8)

    async def complete(self, operation, instructions, payload, feedback=""):
        async with self._limit:
            self.calls += 1
            try:
                reply = await self.sdk.chat.completions.create(
                    model=self.config.model,
                    messages=[
                        {"role": "system", "content": instructions + "\nReturn a JSON object."},
                        {"role": "user", "content": json.dumps(
                            {"input": payload, "previous_error": feedback}, ensure_ascii=False
                        )},
                    ],
                    response_format={"type": "json_object"},
                    temperature=0,
                    max_tokens=8192,
                    **({"extra_body": {"thinking": {"type": "disabled"}}}
                       if self.config.provider == "deepseek"
                       and self.config.model in {"deepseek-flash", "deepseek-v4-pro"} else {}),
                )
            except APIError as error:
                raise RuntimeError(f"LLM 请求失败（{type(error).__name__}）") from None
        result = json.loads(reply.choices[0].message.content or "")
        if not isinstance(result, dict):
            raise ValueError("模型响应必须是 JSON 对象")
        return result


def _quote(sentence):
    return {"sent_ids": [sentence["sid"]], "verbatim_quote": sentence["text"]}


class MockClient:
    config = LLMConfig.load(mock=True)

    def __init__(self):
        self.calls = 0

    async def complete(self, operation, instructions, payload, feedback=""):
        self.calls += 1
        if operation == "extract":
            sentences = [
                s for s in payload["sentences"]
                if s["section_label"] not in ("Background", "Purpose", "Introduction",
                                              "Objective", "Objectives")
                and re.search(r"\b(?:found|increased|decreased|impact|showed?|suggests?|"
                              r"revealed?|significan\w*|supported|reversed|moderates?)\b",
                              s["text"], re.I)
            ]
            claims = []
            for s in sentences[-6:]:
                text = s["text"]
                claims.append({
                    "assertion": text, "assertion_zh": "摘要原句见引文（Mock）。",
                    "claim_type": "null_or_negative_finding"
                    if "no significant" in text.lower() else "empirical_finding",
                    "provenance": _quote(s),
                })
            return {"claims": claims}
        if operation == "assess":
            return {"assessments": [self._assess(p, payload["viewpoint"]) for p in payload["papers"]]}
        return {
            "conflict_summary_zh": "文献呈现不同效应方向或适用边界。",
            "disagreement_axes": [{
                "axis_type": "empirical_direction",
                "description_zh": "摘要中报告的效应方向或适用前提存在差异。",
                "paper_ids": [a["paper_id"] for a in payload["assessments"]
                              if a["stance"] in ("SUPPORT", "REFUTE", "QUALIFY")],
            }],
        }

    @staticmethod
    def _assess(paper, viewpoint):
        words = set(re.findall(r"[a-z]{4,}", viewpoint.lower()))
        evidence, stance = [], "IRRELEVANT"
        summary = "摘要中未定位到相关证据。"
        for sentence in paper["sentences"]:
            raw = sentence["text"].lower()
            if not any(word in raw for word in words):
                continue
            if "trust" in raw and "trust" in words:
                if "reversed" in raw and "anger" in raw:
                    stance, summary = "QUALIFY", "一般提升信任，但在用户愤怒时效应反转。"
                elif "no significant impact on trust" in raw or (
                    "eeriness" in raw and "negatively influenced" in raw
                ):
                    stance, summary = "REFUTE", "摘要报告信任效应不显著或出现负效应。"
                elif "strengthened" in raw and "anthropomorphic cues" in raw:
                    stance, summary = "SUPPORT", "摘要报告拟人化线索增强了信任。"
                elif "moderates the relationship" in raw and "anthropomorphism" in raw:
                    stance, summary = "RELATED", "信任是调节变量。"
                else:
                    if stance == "IRRELEVANT":
                        evidence, stance, summary = [_quote(sentence)], "RELATED", "摘要涉及该主题。"
                    continue
                evidence = [_quote(sentence)]
                break
            if stance == "IRRELEVANT":
                evidence, stance, summary = [_quote(sentence)], "RELATED", "摘要涉及该主题。"
        return {
            "paper_id": paper["paper_id"], "stance": stance, "summary_zh": summary,
            "confidence": 0.7, "scope_summary": "见摘要引文。", "evidence": evidence,
            "matched_claim_ids": [],
        }


@asynccontextmanager
async def llm_session(mock=False):
    config = LLMConfig.load(mock)
    if config.provider == "mock":
        yield MockClient()
        return
    key, base_url = config.credentials()
    config = LLMConfig(config.provider, config.model, base_url)
    async with AsyncOpenAI(api_key=key, base_url=base_url, timeout=60, max_retries=0) as sdk:
        yield RealClient(config, sdk)
