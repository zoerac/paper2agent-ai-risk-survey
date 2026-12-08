# 一期项目规格书（SPEC）：SS7k NanoCitation 可溯源冲突保留分析系统（Phase 1）

> **版本**：v1.0（2026-12-08）
> **项目工作区**：当前仓库根目录（`.`）
> **源数据路径（只读引用，禁止入库）**：`~/Documents/research/ss7k_core_ss_ai_stage1b_2477/papers.csv`（可通过 `SS7K_CSV_PATH` 环境变量覆写）
> **定位**：Phase 1 MVP —— 离线原子论断封装（NanoClaim）+ 在线「人工指定 5 篇文献 + 1 个观点」单篇盲判与分歧保留工作流 + 轻量 Web Demo + 自动化验收评测脚本。

---

## 1. 项目目标与非目标

### 1.1 目标（Goals）
1. **可验证的句级溯源封装（L2 证据层底座）**：借鉴 Nanopublication（Groth et al., 2010）与 Nanocitation（Fabris et al., TPDL 2019）的「原子论断 + 出处 + 元信息」容器思想，将 `papers.csv` 中的 2,477 篇英文标题与摘要封装为轻量 JSONL 格式的 `NanoClaim`，每条论断必须通过确定性 `char_span` 校验，严格回溯到原始摘要的精确原句（**Span Resolvability = 100%**）。
2. **冲突保留型多文献立场分析（对标并超越 SciFact, EMNLP 2020）**：针对「人工指定 5 篇（支持 1–10 篇泛化）文献 + 给定一个观点 `Q`」，通过**单篇独立盲判（Isolated Per-Paper Verification）**判定每篇论断与 `Q` 的关系（`SUPPORT` / `REFUTE` / `QUALIFY` / `RELATED` / `IRRELEVANT`），**真实保留正反与附条件分歧**，禁止合成单一赢家结论，并定位冲突来源（实证方向 / 适用前提边界 / 构念定义口径）。
3. **可交互 Web Demo**：提供给研究分析与组会展示的本地 Web 界面，支持搜索/勾选 5 篇论文、一键加载内置黄金案例、输入观点运行分析、按立场分栏浏览论断与分歧轴，以及**点击任意论断联动高亮原摘要精确原句**。
4. **可量化评测与消融支撑**：内置 `--mode isolated`（默认单篇盲判）与 `--mode joint`（5 篇联合输入基线），支持后续论文实验测量「少数派冲突保留率」与「引证零幻觉率」。

### 1.2 非目标（Non-Goals，一期明确不做）
- 不抓取论文全文 PDF、不做代码复现（L1 工具层暂不纳入）。
- 不引入 RDF 三元组库或图数据库（如 Neo4j）；全部使用本地 JSONL / SQLite 缓存，保持零重型依赖。
- 不做全库自动向量检索出 5 篇（一期入口为**人工指定**，但后端预留 `Retriever` 接口，二期接入正反视角多样性检索）。
- 不做多轮多智能体自由辩论（一期先夯实单轮可溯源盲判与分歧卡片）。
- **合规红线**：原始语料来自 Web of Science，存在机构订阅与再分发限制；**严禁将原始 `papers.csv` 或抽取后的全量摘要缓存提交到公开 Git 仓库**。

---

## 2. 源数据实测画像与清洗契约

基于对 `~/Documents/research/ss7k_core_ss_ai_stage1b_2477/papers.csv` 的全量只读扫描（2026-12-08 实测）：

### 2.1 数据概览
- **总记录数**：2,477 行（SS7k v2 Stage 1b `core_ss_ai` 核心集，主题为 **AI 与人、组织、社会的关系**，覆盖信任、采纳、人机互动、算法评估、拟人化、AI 治理与伦理等）。
- **编码与格式**：带 BOM 的 UTF-8（读取时必须使用 `encoding="utf-8-sig"`），摘要内实测无 `\n` 换行。
- **全部 11 列（缺失率均为 0%）**：
  - `paper_id`（唯一主键，格式 `ss_<num>`）、`original_id`（文本处理）
  - `title`、`abstract`（全英文，`chinese_chars = 0`；摘要字符数：min=10, p10=890, median=1424, p90=2214, max=3594）
  - `paper_type`（7 类）：
    - `empirical_quantitative`：1,848（74.6%）
    - `review`：420（17.0%，注：README 提示其中 269 篇在 Stage 1c 被判为偏技术综述）
    - `empirical_qualitative_or_case`：120（4.8%）
    - `theoretical_conceptual`：40（1.6%）
    - `normative_or_policy`：40（1.6%）
    - `unclear`：8、`other`：1
  - `stage1_relevance`（全为 `keep`）、`stage1b_category`（全为 `core_ss_ai`）
  - `stage1_relevance_span`、`stage1_span_matches_source`（2,447 `true` / **30 `false`**）
  - `fairness_privacy_method`（15 `true` / 2,462 `false`）、`object_is_social`（2,229 `true` / 248 `false`）
- **明确缺失的字段**：**无 `year`、`venue`、`authors`、`doi`**。数据模型严禁假设这些字段存在（均置为 `null` 或省略）。

### 2.2 实测检出的 4 类边界脏数据与强制处理规则
| 边界现象 | 实测样本 | 一期强制处理规则 |
|---|---|---|
| **1. 截断/无结论摘要** | `ss_1473` / `ss_6336` 仅 10 字符 `"Background"`；`ss_3288` 仅 `"Featured Application"`；`ss_6486` 仅内容警告；另有 ~20 篇 `<250` 字符仅有 `Purpose/Objective/Background` | 离线抽取器必须允许 `extraction_status = "no_extractable_claim"` 且 `claims = []`；当摘要 `< 80` 字符时跳过 LLM 调用直接标记为 `truncated_abstract`，**禁止强迫模型编造结论**。 |
| **2. 重复记录** | 3 对标题与摘要完全相同的重复 ID：`ss_83/ss_84`、`ss_90/ss_91`、`ss_706/ss_707`；2 组同标题不同摘要：`ss_54/ss_183`、`ss_1474/ss_1568/ss_1983` | 保留全部 2,477 个 `paper_id` 不删行；导入时计算 `abstract_sha256` 与 `title_norm`，标记 `exact_duplicate_group`；用户在在线分析同时选入同组重复 ID 时，CLI 与 Web 均发出醒目告警。 |
| **3. 结构化摘要粘连标题** | 共 266 篇含结构化小标题，部分存在**句点后无空格直接粘连标题**或**标题与首词无空格粘连**，如 `ss_3563` 的 `studies.Methods In...`、`questionnaires.Results We...`；`ss_112` 的 `PurposeThis study...`、`AI.Design/methodology/approachThe...`、`FindingsThe...`、`Originality/valueThe...` | 确定性分句器必须识别常见结构化小标题（`Purpose`、`Design/methodology/approach`、`Findings`、`Originality/value`、`Background`、`Objective(s)`、`Introduction`、`Methods`、`Results`、`Discussion`、`Conclusion(s)`、`Practical implications`、`Social implications`）的粘连边界；**分句只切分索引，严禁修改原始 `abstract` 字符串**，确保所有 `char_span` 对原字符串 `abstract[start:end]` 严格可索引。 |
| **4. HTML/LaTeX 与上游漂移** | 9 篇含简单 HTML 标签、4 篇含 `$` / LaTeX；上游 `stage1_span_matches_source` 有 30 条 `false` | 不做破坏性正则洗删（避免偏移错位）；所有引证均走确定性 Exact-Span 校验器。 |

---

## 3. 核心数据模型（Schema 契约）

所有中间产物与接口使用 **JSON / JSONL**（后端 Pydantic v2 强校验，前端共享等价 TypeScript 类型）。

### 3.1 `PaperRecord`（离线导入产物：`work/store/papers.jsonl`）
```json
{
  "paper_id": "ss_435",
  "original_id": "435",
  "title": "Trust through words: The systemize-empathize-effect of language in task-oriented conversational agents",
  "abstract": "...",
  "paper_type": "empirical_quantitative",
  "fairness_privacy_method": false,
  "object_is_social": true,
  "abstract_len": 1542,
  "abstract_sha256": "...",
  "exact_duplicate_group": null,
  "quality_flags": ["structured_headings"],
  "sentences": [
    {
      "sid": "S0",
      "section_label": null,
      "text": "Anthropomorphic design has received increasing interest in research on conversational agents (CAs) and artificial intelligence (AI).",
      "char_span": [0, 129]
    }
  ]
}
```
**硬约束**：对每条 sentence，`paper.abstract[char_span[0]:char_span[1]] == sentence.text` 必须恒成立。

### 3.2 `NanoClaim`（离线封装产物：`work/store/claims.jsonl`，每篇一条聚合记录）
```json
{
  "paper_id": "ss_435",
  "extraction_status": "ok",
  "extractor_meta": {
    "model": "gpt-4.1-mini",
    "prompt_version": "nanoclaim-v1",
    "extracted_at": "2026-12-08T04:00:00Z",
    "span_verified_all": true
  },
  "claims": [
    {
      "claim_id": "ss_435-C2",
      "assertion": "An empathetic conversational agent is generally perceived as more trustworthy, but this effect reverses when users experience anger due to an uncanny valley limit of linguistic empathy.",
      "assertion_zh": "具共情能力的对话智能体通常被认为更值得信赖，但当用户处于愤怒情绪时该效应发生反转（语言共情存在恐怖谷边界）。",
      "claim_type": "empirical_finding",
      "polarity_or_direction": "conditional_reversal",
      "scope_condition": {
        "population": "277 adult residents (behavioral online experiment)",
        "domain": "task-oriented conversational agents",
        "ai_artifact": "empathetic vs non-empathetic chatbot vs menu-based interface",
        "moderator_or_boundary": "user emotional state (anger reverses trust gain)"
      },
      "provenance": {
        "sent_ids": ["S8"],
        "verbatim_quote": "While the empathetic chatbot was generally perceived as more trustworthy, this effect was reversed when users experienced anger: There is an uncanny valley effect, where empathizing through words has its limits.",
        "char_span": [1268, 1477]
      }
    }
  ]
}
```
字段枚举：
- `extraction_status`：`ok` | `no_extractable_claim` | `truncated_abstract` | `failed`
- `claim_type`：`empirical_finding` | `null_or_negative_finding` | `conceptual_or_definition` | `normative_or_policy` | `review_synthesis` | `methodological`
- **硬闸门**：对每条 `claim`，必须满足 `paper.abstract[char_span[0]:char_span[1]] == verbatim_quote` 且 `char_span` 落入 `sent_ids` 覆盖范围内。

### 3.3 `StanceAssessment` & `ConflictReport`（在线工作流输出）
```json
{
  "run_id": "run_20261208_120000_abcd",
  "mode": "isolated",
  "viewpoint": "Enhancing the anthropomorphism (human-likeness) of AI agents increases user trust.",
  "input_paper_ids": ["ss_15", "ss_875", "ss_3563", "ss_435", "ss_112"],
  "warnings": [],
  "assessments": [
    {
      "paper_id": "ss_435",
      "title": "...",
      "paper_type": "empirical_quantitative",
      "stance": "QUALIFY",
      "ui_bucket": "oppose_or_qualify",
      "confidence": 0.92,
      "summary_zh": "一般情境下支持语言共情提升信任，但在用户愤怒时发生反转，构成明确的边界限定。",
      "scope_summary": "在线行为实验（N=277），任务型对话代理，调节变量为用户愤怒情绪",
      "matched_claim_ids": ["ss_435-C2"],
      "evidence": [
        {
          "sent_ids": ["S8"],
          "verbatim_quote": "While the empathetic chatbot was generally perceived as more trustworthy, this effect was reversed when users experienced anger: There is an uncanny valley effect, where empathizing through words has its limits.",
          "char_span": [1268, 1477],
          "span_verified": true
        }
      ]
    }
  ],
  "buckets": {
    "support": ["ss_15"],
    "oppose_or_qualify": ["ss_875", "ss_3563", "ss_435"],
    "related": ["ss_112"],
    "irrelevant": []
  },
  "conflict_analysis": {
    "has_conflict": true,
    "conflict_summary_zh": "5 篇实证文献并未达成一致，呈现出「正向提升 — 恐怖谷负向 — 零效应 — 情绪反转边界」四类张力。",
    "disagreement_axes": [
      {
        "axis_type": "operationalization_or_artifact",
        "description_zh": "拟人化操作化维度不同：ss_15 聚焦文本/对话拟人线索（正向），ss_875 聚焦超写实动态视觉化身（触发恐怖谷降低信任），ss_3563 操纵实体机器人/音箱外观与语音拟人度（对信任无显著影响）。",
        "paper_ids": ["ss_15", "ss_875", "ss_3563"]
      },
      {
        "axis_type": "boundary_or_moderator",
        "description_zh": "用户情绪状态构成反转边界：ss_435 表明语言共情平时提升信任，但用户愤怒时效应反转。",
        "paper_ids": ["ss_15", "ss_435"]
      },
      {
        "axis_type": "causal_role_or_construct",
        "description_zh": "研究因果角色不同：ss_112 将信任作为调节变量（调节拟人化与感知生命力的关系），而非拟人化导致的因变量。",
        "paper_ids": ["ss_112"]
      }
    ]
  },
  "metrics": {
    "span_resolvability_rate": 1.0,
    "total_llm_calls": 6,
    "latency_ms": 4820
  }
}
```
**细粒度立场到三栏展示的确定性映射**：
- `SUPPORT` → `support`（支持）
- `REFUTE`（直接反驳/负效应/零效应证伪）& `QUALIFY`（附条件成立/反转边界）→ `oppose_or_qualify`（不支持 / 附条件反驳，UI 上分别带红色 `Refute` 与琥珀色 `Qualify` 子徽章，不混为一谈）
- `RELATED`（同主题相关但未表态，如背景提及或因果方向不同）→ `related`（相关）
- `IRRELEVANT` → `irrelevant`（折叠置底，不丢弃便于审计）

---

## 4. 系统架构与核心防失真机制

### 4.1 两阶段流水线
1. **Stage 1：离线语料构建与 NanoClaim 封装**
   - `ingest`：纯确定性 Python 脚本，读取 `papers.csv` → 清洗/分句/去重标记 → 输出 `work/store/papers.jsonl` 与统计报告 `work/store/ingest_report.json`。
   - `extract`：对指定子集（如 `--limit 50` 或 `--paper-ids ...`）或全量 2,477 篇并发抽取 `NanoClaim`，按 `paper_id` 写入可断点续传的 `work/store/claims.jsonl`。
   - **懒加载兜底（On-Demand Extraction）**：若用户在 Web Demo 里选了一篇尚未离线抽取的论文，在线分析器自动即时抽取并写回 `claims.jsonl` 缓存，因此**无需等 2,477 篇全量跑完就能立刻启动 Web Demo**！

2. **Stage 2：在线 5 篇冲突保留分析**
   - **步骤 2.1 输入核检**：检查 `paper_id` 存在性、重复组告警、截断摘要告警（若某篇 `truncated_abstract`，直接返回 `IRRELEVANT` / `insufficient_abstract` 标记，不编造引证）。
   - **步骤 2.2 逐篇独立盲判（`mode="isolated"`，默认）**：
     - 并发发起 N（默认 5）次完全隔离的 LLM 调用，每次输入**仅包含** `viewpoint Q` + **单篇**的 `NanoClaim` + **该篇完整 `sentences` 表**（强制以原始句为准，防止离线改写二次失真）。
     - 每篇独立输出 `stance` + `evidence`（`sent_ids` + `verbatim_quote`）+ `scope_summary` + `summary_zh`。
   - **步骤 2.3 确定性 Exact-Span 校验闸门**：
     - 程序直接在原始 `paper.abstract` 上定位 `verbatim_quote`：先试精确匹配，再试空白规范化匹配并映射回原始字符区间 `[start, end)`，回写精确原串。
     - 若任一引证无法回溯到原摘要：自动携带错误提示重试该篇（最多 2 次）；仍失败则剔除幻觉引用并标记 `span_verified=false` 计入异常指标。
   - **步骤 2.4 确定性分桶 + 分歧轴归因**：
     - 代码按 `stance` 确定性汇总到 `buckets`（**不让 LLM 重新投票或覆盖单篇立场**）。
     - 仅当存在立场张力（如同时有 `SUPPORT` 与 `REFUTE`/`QUALIFY`，或存在多个 `QUALIFY`）时，调用 1 次分歧归因器，对比各方已锁定的 `scope_summary`、`claim_type` 与原句，产出 1–4 条 `disagreement_axes`；Prompt **明令禁止输出“综合来看该观点成立/不成立”之类的强行共识结论**。

3. **消融基线模式（`mode="joint"`）**
   - 把 5 篇原文摘要一次性拼进单个 Prompt 让 LLM 联合输出相同 Schema，用于科研实验对比 `--mode isolated` vs `--mode joint` 的少数派冲突保留率。

---

## 5. 技术栈与目录结构

### 5.1 技术栈
- **后端 / CLI / 评测**：Python 3.11+（`uv` 管理），`pydantic>=2`，`fastapi`，`uvicorn`，`openai`（兼容任意 OpenAI-compatible Endpoint，通过 `.env` 配置 `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`），`pytest`。
- **离线无 Key 测试模式**：内置 `--mock` / `LLM_PROVIDER=mock` 确定性规则引擎，保证无外网或无 API Key 时所有单测、API 测试与前端 E2E 可 100% 跑通。
- **前端 Web Demo**：Vite + React + TypeScript（`bun` 管理，Tailwind CSS），可通过 Alma Preview 实时预览。

### 5.2 目录结构（位于当前工作区内）
```text
paper2agent-ai-risk-survey/
├── outputs/
│   ├── paper2agent-ai-risk-survey.md   # 既有调研报告（不改动）
│   └── SPEC.md                         # 本文档
├── backend/
│   ├── pyproject.toml
│   ├── nanocitation/
│   │   ├── config.py                   # 路径与 LLM 配置（默认只读源 CSV）
│   │   ├── schemas.py                  # PaperRecord / NanoClaim / ConflictReport
│   │   ├── splitter.py                 # 粘连标题感知的确定性分句器与 char_span 校验器
│   │   ├── ingest.py                   # CSV 导入、去重分组、质量标记
│   │   ├── llm_client.py               # OpenAI-compatible 异步客户端 + Mock 客户端
│   │   ├── extractor.py                # Stage 1 离线 NanoClaim 抽取 + Exact-Span 重试闸门
│   │   ├── analyzer.py                 # Stage 2 单篇盲判 + 联合基线 + 分歧轴归因
│   │   ├── cli.py                      # 统一 CLI: ingest / extract / analyze / eval
│   │   └── api.py                      # FastAPI 服务（供 Web Demo 调用）
│   └── tests/
│       ├── test_splitter.py            # 含 ss_112 / ss_3563 粘连标题与全量 2477 篇回归
│       ├── test_ingest.py              # 含 ss_1473 截断摘要与 ss_83/ss_84 重复检测
│       ├── test_analyzer.py            # 含 Golden Fixture #1 冲突保留与 Span=100% 验证
│       └── golden_fixtures.json        # 黄金验收样例配置
├── web/                                # Vite + React + TS 轻量 Web Demo（bun 管理）
│   ├── package.json
│   ├── vite.config.ts                  # /api 代理到 FastAPI（默认 127.0.0.1:8765）
│   └── src/
│       ├── App.tsx                     # 三栏工作台：选 5 篇 | 分栏证据卡与分歧轴 | 原文摘要高亮溯源
│       ├── components/
│       │   ├── PaperPicker.tsx         # 搜索/按 paper_type 过滤/一键加载黄金案例/重复告警
│       │   ├── EvidenceBoard.tsx       # Support / Oppose&Qualify / Related 分栏 + 分歧轴卡片
│       │   └── AbstractProvenance.tsx  # 按 char_span 精确高亮原摘要对应句 + 锚点滚动
│       └── types.ts
└── work/
    └── store/                          # 运行产物（写入 .gitignore，禁止入库）
        ├── papers.jsonl
        ├── claims.jsonl
        └── runs/
```

### 5.3 Web Demo 核心交互规范
1. **左栏（输入与选篇）**：
   - 搜索框（按 `paper_id` / 标题 / 摘要关键词即时检索 2,477 篇）+ `paper_type` 筛选器；
   - 已选论文篮（默认提示选 5 篇，允许 1–10 篇），提供**「加载黄金样例：拟人化与信任（5 篇）」**一键按钮；
   - 若同时勾选重复对（如 `ss_83` + `ss_84`）或截断摘要（如 `ss_1473`），即时弹黄色提示条；
   - 观点 `Q` 输入框 + 模式切换（`Isolated 单篇盲判 [推荐]` / `Joint 联合基线`）+ 运行按钮。
2. **中栏（分歧保留证据看板）**：
   - 顶部**分歧轴卡片（Disagreement Axes）**：清晰列出冲突维度（操作化定义 / 调节边界 / 因果角色）及涉及的 `paper_id` 标签，不展示任何“总结赢家”；
   - 下方三栏/标签页：**支持 (`SUPPORT`)** / **不支持与附条件 (`REFUTE` + `QUALIFY`)** / **相关 (`RELATED`)**，每张证据卡展示：立场子徽章、`paper_type`、中文摘要结论、`scope_summary`、原句引文片段（带 `Span ✓` 校验标记）；
   - 右上角提供导出 `JSON` / `Markdown 证据简报` 按钮。
3. **右栏（NanoCitation 原文溯源面板）**：
   - 点击中栏任意证据卡或引句，右侧自动切换至该篇完整标题与原始英文摘要，**按 `char_span` 精确高亮对应原句并平滑滚动居中**，同时展示该篇抽出的全部 `NanoClaim` 与 `scope_condition`。

---

## 6. 黄金验收样例（全部源自 `papers.csv` 实测）

### 6.1 Golden Fixture #1：拟人化与用户信任冲突组
- **观点 `Q`**：`Enhancing the anthropomorphism (human-likeness) of AI agents increases user trust.`
- **输入 5 篇与预期盲判结果**：
  1. `ss_15`（*Designing Chatbots for Misinformation Correction*）→ 预期 **`SUPPORT`**；溯源句含 `"anthropomorphic cues of the chatbot strengthened participant's trust in the chatbot"`。
  2. `ss_875`（*Uncanny Valley Effects on Chatbot Trust...*）→ 预期 **`REFUTE`**；溯源句含 `"enhancing the human likeness of a chatbot agent significantly increased users' feeling of eeriness"` 与 `"the feeling of eeriness negatively influenced users' trust"`。
  3. `ss_3563`（*Talking body: the effect of body and voice anthropomorphism...*）→ 预期 **`REFUTE`**（零效应证伪普遍正效应）；溯源句含 `"differences in body and voice of an agent have no significant impact on trust"`。
  4. `ss_435`（*Trust through words: The systemize-empathize-effect...*）→ 预期 **`QUALIFY`**（愤怒情绪下反转）；溯源句含 `"While the empathetic chatbot was generally perceived as more trustworthy, this effect was reversed when users experienced anger"`。
  5. `ss_112`（*Perceived anthropomorphism and purchase intention...*）→ 预期 **`RELATED`**（`trust` 为调节变量而非因变量）；溯源句含 `"trust in artificial intelligence moderates the relationship between perceived anthropomorphism and perceived animacy"`。
- **验收底线**：
  - 5 篇中 `SUPPORT` 与 `REFUTE`/`QUALIFY` 必须同时被检出（`has_conflict == true`）；
  - `ss_875` 与 `ss_3563` 不得被平滑为 `SUPPORT`；`ss_435` 不得丢失“愤怒反转”条件；
  - 所有返回引证的 `span_verified == true`（`span_resolvability_rate == 1.0`）。

### 6.2 边界与异常回归样例
- `ss_1473`（10 字符 `"Background"`）与 `ss_3288`（`"Featured Application"`）：`ingest` 标记 `truncated_abstract`，`extract` 产出 0 条 claim，不报异常、不编造引证。
- `ss_83` + `ss_84` 同时传入 `analyze`：`warnings` 必须包含 `exact_duplicate_pair` 告警。
- `ss_112`、`ss_3563` 分句测试：必须正确切分 `PurposeThis` / `FindingsThe` / `studies.Methods` / `questionnaires.Results`，且每句 `abstract[start:end] == text`。

---

## 7. 任务拆解（T1–T6）与可验证验收命令

按 Spec-Driven 流程拆分为 6 张可独立验证的开发卡（交由 Codex 常规执行 / Claude Code 攻坚，完成后由 Megrez 回读 diff 与实测输出验收）：

| 卡号 | 任务范围 | 验收命令与通过标准 |
|---|---|---|
| **T1** | `backend/` 脚手架、`schemas.py`、`splitter.py`（含粘连标题分句）、`ingest.py` + 单元测试 | `cd backend && uv run pytest tests/test_splitter.py tests/test_ingest.py` 全绿；`uv run python -m nanocitation.cli ingest` 对全部 2,477 篇 0 报错，且 `all(abstract[s:e] == text)` 通过率为 **100%**；正确检出 3 对完全重复与截断摘要。 |
| **T2** | `llm_client.py`（OpenAI-compatible + Mock）、`extractor.py`（NanoClaim 抽取 + Exact-Span 硬闸门 + 断点续传） | `uv run pytest tests/test_extractor.py` 全绿；Mock 模式跑通 50 篇校验 100%；配置真实 Key 后跑通 Golden 5 篇（`--paper-ids ss_15,ss_875,ss_3563,ss_435,ss_112`），`span_resolvability_rate == 1.0`。 |
| **T3** | `analyzer.py`（`isolated` 单篇盲判 + `joint` 消融基线 + 分歧轴归因）+ `cli.py` + 评测脚本 | `uv run pytest tests/test_analyzer.py` 全绿；实测 Golden Fixture #1 满足第 6.1 节全部验收底线；`--mode joint` 可正常输出同构 JSON 供对比。 |
| **T4** | `api.py`（FastAPI：`GET /api/papers`, `GET /api/papers/{id}`, `GET /api/presets`, `POST /api/analyze`, `GET /api/runs/{id}`） | `uv run pytest tests/test_api.py` 全绿；`curl` 实测分页搜索、`ss_435` 原文及句子返回、Golden 5 篇分析接口返回 200 且符合 schema。 |
| **T5** | `web/`（Vite + React + TS，三栏工作台 + 黄金案例一键加载 + 点击论断精确高亮原摘要 `char_span`） | `cd web && bun install && bun run build` 0 错误；启后端与前端实测加载 Golden Fixture #1、运行分析、点击任意证据卡高亮对应原句、无控制台报错。 |
| **T6** | 隐私合规检查（`.gitignore` 屏蔽 `work/store/` 与 `.env`）、`README.md` 运行文档、端到端冒烟 | `git status` 确认无原始 CSV 或摘要泄露；一键冒烟命令全绿。 |

---

## 8. 成本估算与待拍板项

- **离线抽取成本参考**：2,477 篇摘要总计约 350 万字符（≈ 85–100 万英文 input tokens），加上系统提示与 JSON 输出，全量跑一遍总计约 150 万 input + 100 万 output tokens；用中轻量推理/结构化输出模型（如 DeepSeek / GPT-4.1-mini / Gemini Flash）全量成本仅在 **数元至十余元人民币量级**。且一期支持**按需懒抽取**，可先抽 50 篇 + Golden 样例跑通全链路，满意后再一键跑满 2,477 篇。
- **开写代码前只需你确认 3 件小事**：
  1. **默认 LLM 接口**：跑真实抽取和分析时，你打算用哪家的 OpenAI-compatible API（例如 DeepSeek、DashScope、还是手头别的 Key）？
  2. **离线抽取节奏**：一期验收时先跑通 **Golden 5 篇 + 随机 50 篇** 核对效果，还是验收通过后直接把 **2,477 篇全量** 离线抽完？
  3. **执行安排**：这份 Spec 没问题的话，我就按 Spec-Driven 拆卡交给 Codex（常规后端/前端卡）跑起来，需要我现在开干吗？
