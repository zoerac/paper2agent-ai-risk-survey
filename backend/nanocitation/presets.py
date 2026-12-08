GOLDEN_IDS = ["ss_15", "ss_875", "ss_3563", "ss_435", "ss_112"]
GOLDEN_VIEWPOINT = "Enhancing the anthropomorphism (human-likeness) of AI agents increases user trust."
GOLDEN_STANCES = dict(zip(GOLDEN_IDS, ["SUPPORT", "REFUTE", "REFUTE", "QUALIFY", "RELATED"]))
GOLDEN_CUES = dict(zip(GOLDEN_IDS, [
    "anthropomorphic cues of the chatbot strengthened",
    "the feeling of eeriness negatively influenced",
    "have no significant impact on trust",
    "this effect was reversed when users experienced anger",
    "moderates the relationship between perceived anthropomorphism",
]))
PRESETS = [
    {"id": "golden-anthropomorphism-trust", "name_zh": "拟人化与用户信任",
     "description_zh": "比较正效应、负效应、零效应、情绪反转和不同的因果角色。",
     "paper_ids": GOLDEN_IDS, "viewpoint": GOLDEN_VIEWPOINT},
    {"id": "edge-duplicate-and-truncated", "name_zh": "重复论文与截断摘要",
     "description_zh": "检查重复记录和摘要过短时的分析提示。",
     "paper_ids": ["ss_83", "ss_84", "ss_1473", "ss_2", "ss_435"],
     "viewpoint": GOLDEN_VIEWPOINT},
]
