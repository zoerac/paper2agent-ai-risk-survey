import argparse
import asyncio
import json
import sys
from collections import Counter

from .analyzer import analyze
from .extractor import Extractor
from .ingest import Retriever, ingest
from .llm_client import llm_session
from .presets import GOLDEN_CUES, GOLDEN_IDS, GOLDEN_STANCES, GOLDEN_VIEWPOINT


def paper_ids(value):
    ids = [s.strip() for s in value.split(",")]
    if not all(ids):
        raise argparse.ArgumentTypeError("paper_id 不能为空")
    return ids


def positive(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("请输入正整数")
    return number


def print_json(value):
    print(json.dumps(value, ensure_ascii=False, indent=2))


async def execute(args):
    retriever = Retriever()
    async with llm_session(args.mock) as client:
        if args.command == "extract":
            if not retriever.all():
                raise ValueError("语料库为空，请先运行 ingest")
            records = await Extractor(retriever, client).extract(args.paper_ids, args.limit)
            print_json({
                "provider": client.config.provider, "model": client.config.model,
                "total_llm_calls": client.calls,
                "statuses": Counter(r.extraction_status for r in records),
                "claims_count": sum(len(r.claims) for r in records),
                "span_resolvability_rate": sum(r.extractor_meta.span_verified_all for r in records)
                / len(records),
                "failed_paper_ids": [r.paper_id for r in records if r.extraction_status == "failed"],
            })
            return int(any(r.extraction_status == "failed" for r in records))
        if args.command == "analyze":
            report = await analyze(retriever, client, args.paper_ids, args.viewpoint, args.mode)
            for warning in report.warnings:
                print(warning, file=sys.stderr)
            print(report.model_dump_json(indent=2))
            return int(
                bool(report.metrics.unverified_evidence_count)
                or "conflict_analysis_failed" in report.warnings
            )
        results = []
        for mode in ("isolated", "joint") if args.mode == "both" else (args.mode,):
            report = await analyze(retriever, client, GOLDEN_IDS, GOLDEN_VIEWPOINT, mode)
            expected_minority = [pid for pid, stance in GOLDEN_STANCES.items()
                                 if stance in {"REFUTE", "QUALIFY"}]
            actual = {a.paper_id: a.stance for a in report.assessments}
            evidence_matches = {
                a.paper_id: any(GOLDEN_CUES[a.paper_id].casefold() in
                                " ".join(e.verbatim_quote.casefold().split()) for e in a.evidence)
                for a in report.assessments
            }
            results.append({
                "mode": mode, "run_id": report.run_id, "stances": actual,
                "expected_stances": GOLDEN_STANCES, "evidence_cue_matches": evidence_matches,
                "minority_conflict_retention_rate": sum(
                    actual[pid] == GOLDEN_STANCES[pid] for pid in expected_minority
                ) / len(expected_minority),
                "span_resolvability_rate": report.metrics.span_resolvability_rate,
                "has_conflict": report.conflict_analysis.has_conflict,
                "passed": (actual == GOLDEN_STANCES and all(evidence_matches.values())
                           and report.metrics.span_resolvability_rate == 1
                           and report.conflict_analysis.has_conflict),
            })
        print_json(results)
        return int(not all(r["passed"] for r in results))


def main():
    parser = argparse.ArgumentParser(prog="nanocitation")
    commands = parser.add_subparsers(dest="command", required=True)
    importing = commands.add_parser("ingest")
    importing.add_argument("--csv")
    for name in ("extract", "analyze", "eval-golden"):
        command = commands.add_parser(name)
        command.add_argument("--mock", action="store_true")
        if name != "eval-golden":
            command.add_argument("--paper-ids", type=paper_ids, required=name == "analyze")
        if name == "extract":
            command.add_argument("--limit", type=positive)
        if name == "analyze":
            command.add_argument("--viewpoint", required=True)
        if name != "extract":
            modes = ("isolated", "joint", "both") if name == "eval-golden" else ("isolated", "joint")
            command.add_argument("--mode", choices=modes, default="isolated")
    args = parser.parse_args()
    try:
        if args.command == "ingest":
            print_json(ingest(args.csv))
            return 0
        return asyncio.run(execute(args))
    except (KeyError, ValueError, RuntimeError, OSError) as error:
        print(f"运行失败：{error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
