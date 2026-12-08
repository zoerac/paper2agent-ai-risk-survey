# Paper2Agent 技术路线系统调研

### —— 同行评审谱系、方法论贡献，及对「AI Risk 文献 Agent 化」的适配度评估

调研日期：2026-12-03　｜　一手信源：Nature 正文与参考文献表、arXiv 元数据核验

---

## 0. 结论先行

1. **这条路线的正典已经出现。** Miao, Davis, Zhang, Pritchard & Zou，*Reimagining research papers as interactive and reliable AI agents*，**Nature 658, 1272–1280 (2026)**，DOI 10.1038/s41586-026-11044-y。斯坦福（Zou lab + Pritchard lab），一作 Jiacheng Miao。这是正刊论文，不是预印本概念。

2. **方法论方向已被分级承认。** 相邻的"论文→代码"分支同样拿到了正式席位：Paper2Code 在 **ICLR 2026**（Proc. 14th ICLR, pp. 38867–38932）；生物信息学方向的 *From articles to code* 在 **Bioinformatics 42, btag015 (2026)**。2026 年这条线已从 demo 升格为可投稿的方法学。

3. **Paper2Agent 的内核不是 RAG，而是"用 tutorial 当测试预言机"。** 它能进 Nature 的技术理由：把论文自带的可执行教程当作金标准输出，自动生成单元测试来校准每一个抽出的工具；修不好就摘掉该工具。可验证性是内建的，不是事后补评测的。

4. **但它有硬前提：论文 = 代码 + 数据 + 可执行工作流。** 连生物信息学这种代码密集领域，100 篇里也只有 **74 篇**成功 agent 化。AI Risk 的文献结构比这更差，直接照搬会崩。

5. **适配不是"打折照搬"，而是"换一层"。** 对 AI Risk，MCP 工具层只覆盖少数基准/攻防类论文；主体必须走 Paper2Agent 的**结构化资源层**（无代码论文也能成 agent）＋ 你自己补的**跨文献证据链编排**。真正的论文级贡献点在这里，不在工具抽取。

---

## 1. 这条路线到底是什么

三条容易混淆的路线，必须分清，否则 related work 会写错：

| 路线 | 输入 | 输出 | 代表 |
|---|---|---|---|
| A. 论文 → 问答 | PDF / 全文 | 带引用的自然语言答案 | PaperQA2 / agentic RAG |
| B. 论文 → 代码 | 论文 + 方法描述 | 可运行仓库 | Paper2Code |
| C. 论文 → 可调用 agent | 论文 + 官方仓库 + 教程 | MCP server（可执行、可组合） | **Paper2Agent** |

Paper2Agent 属于 C。本质差别在于**产物形态**：B 产出的是代码（一次性的），C 产出的是**可被下游 agent 反复编排的工具接口**。这也是它敢自称"virtual corresponding author"的原因——不是回答问题，是把方法变成可调用能力。

---

## 2. 同行评审谱系

标注说明：✅ = 已核实为期刊/会议正式发表（含卷页或会议名）；⚠️ = 目前为预印本或基准仓库，未经正式同行评审。

### 2.1 核心：论文 → agent

| 文献 | 出处 / 状态 | 方法论贡献 | 可复用点 |
|---|---|---|---|
| **Paper2Agent** | Nature 658:1272–1280 (2026) ✅ | 六步流水线 + 多专职子 agent；把论文与仓库合成 MCP server；自动生成测试并迭代修复；工具失败即降级移除 | 整条骨架。尤其"结构化资源层"兜底设计 |
| **Paper2Code** | ICLR 2026 ✅ | 论文→可运行代码的三阶段分解（规划 / 分析 / 生成），配套数据集与评测 | 证明"论文→代码"可被形式化为可评测任务 |
| **From articles to code** | Bioinformatics 42, btag015 (2026) ✅ | 面向学术文献的**按需核心算法生成**，而非全流程复现；强调算法粒度的抽取 | "只抽核心算法"这个收敛策略，很适合概念型领域 |
| **MCP: landscape, security threats, future research directions** | ACM TOSEM (2025) ✅ | 系统梳理 MCP 的协议面与攻击面（工具投毒、提示注入、越权） | 你做 AI Risk agent 时，MCP 本身要写进威胁模型 |

### 2.2 上位语境：AI 科学家系统（生产侧）

这批是"让 agent 写论文"，与 Paper2Agent 的"让 agent 用论文"方向相反，但**正是它们把这条路线的合法性撑起来的**——Nature 在 2025–2026 连发一批，评审门槛已经跨过。

| 文献 | 出处 / 状态 | 方法论贡献 |
|---|---|---|
| Towards end-to-end automation of AI research（The AI Scientist） | Nature 651:914–919 (2026) ✅ | idea→实验→写作→自动评审的端到端闭环 |
| The Virtual Lab of AI agents designs new SARS-CoV-2 nanobodies | Nature 646:716–723 (2025) ✅ | 多学科 agent 圆桌 + 人类 PI 主持 |
| Accelerating scientific discovery with Co-Scientist | Nature 655:487–496 (2026) ✅ | 生成-辩论-演化式的假设生成 |
| A multi-agent system for automating scientific discovery（Robin） | Nature 655:497–505 (2026) ✅ | 假设生成与实验数据分析的 agent 闭环 |
| Autonomous biomedical research with an artificial intelligence agent（Biomni） | Science 393, eadz4351 (2026) ✅ | 通用生物医学 agent：工具库 + 内部知识库 + 代码执行 |
| CellVoyager | Nat. Methods 23:749–759 (2026) ✅ | 自主分析单细胞数据并生成新见解 |
| CRISPR-GPT | Nat. Biomed. Eng. 10:245–258 (2026) ✅ | 领域专用 agent 编排基因编辑实验设计 |

> **定位提示**：上表全是 production-side（造论文），Paper2Agent 是 consumption-side（用论文）。这条"生产 / 消费"的二分，就是你 related work 里最干净的定位句。

### 2.3 论文 → 知识 / 证据

| 文献 | 出处 / 状态 | 方法论贡献 |
|---|---|---|
| PaperQA2 / LitQA2 | arXiv 2409.13740 ⚠️ | 引证级溯源的科学问答，用 LitQA2 做文献综合评测，宣称超人类博士水平 |
| TextGrad | Nature 639:609–616 (2025) ✅ | 用自然语言梯度反向优化 agent 输出（Paper2Agent 的基座之一） |

### 2.4 评测侧：这条路线能不能自证

| 文献 | 出处 / 状态 | 方法论贡献 |
|---|---|---|
| PaperBench | arXiv 2504.01848（OpenAI）⚠️ | 把"复现论文"拆成层级化 rubric 逐条打分；设人类 ML 博士基线 |
| CORE-Bench | arXiv 2409.11363（普林斯顿）⚠️ | 计算可复现性 agent 基准，跨学科任务 + 容器化执行 |
| MLE-bench | ICLR 2025 ✅ | 75 个 Kaggle 竞赛级别的端到端 ML 工程能力评测 |

**方法论启示（对你最重要的一条）**：这一支的共同做法是——**有 ground truth 的执行题与无 ground truth 的专家 rubric 必须两条腿走路**。AI Risk 里后者是主力，所以你要提前设计 rubric 协议，而不是指望跑分。

### 2.5 AI Risk 侧可被工具化的候选（MCP 层的原料）

这批不是 Paper2Agent 谱系，但它们是**你这个项目里唯一能进工具层的文献**，必须单列。

| 文献 / 系统 | 状态 | 形式 |
|---|---|---|
| AgentHarm | ICLR 2025 ✅（arXiv 备注明写） | 有代码 + 数据集，测 agent 有害行为 |
| Agent Security Bench (ASB) | ICLR 2025 ✅ | 有代码，攻击/防御形式化基准 |
| HarmBench | arXiv 2402.04249（会议版为 ICML 2024，正式引用前建议复核） | 有代码，标准化红队评测 |
| AIR-Bench 2024 | arXiv 2407.17436 ⚠️ | 基于法规条款构造的安全基准 |
| The AI Risk Repository | arXiv 2408.12622 v3（2026-05 更新）⚠️ | 元综述 + 可查询数据库 + 双层分类法 |

> 注意：AI Risk Repository 这类"分类学 + 数据库"型工作，**价值全在结构化数据上，没有可执行流程**。它正好对应 Paper2Agent 的"结构化资源层"，而不是 MCP 工具层。这个区分决定了你后面架构怎么切。

---

## 3. Paper2Agent 方法论解剖（值得抄的四件事）

### 3.1 六步流水线 / 五个专职子 agent

orchestrator 调度，基于 Claude Code Agent SDK，每步产物自动落盘以保证可追溯：

1. **环境管理**（environment manager）——克隆仓库、建隔离虚拟环境、产出测试配置
2. **tutorial 发现**（tutorial scanner）——扫描仓库，区分"真教程"与其他文件，产出分类索引 JSON
3. **tutorial 执行与审计**（tutorial executor）——端到端跑通，捕获输入/输出/图/运行约束，把隐含假设显式化
4. **工具抽取与实现**（tool extractor–implementor）——把教程转成单职责函数：**参数化硬编码值**（路径、阈值、列名），强制文件式 I/O，加 MCP decorator
5. **测试验证与修复**（test verifier–improver）——用教程自身输出生成 per-function 测试
6. **打包与接入**——生成 MCP server，接 Claude Code 变成 paper agent

### 3.2 四个设计决策（这才是可迁移的贡献）

**（1）tutorial 即 oracle。** 测试的判定标准：产出文件存在、数值在 3% 容差内一致、图像经感知哈希比对（Hamming 距离 < 20）。每个函数最多修 6 次；仍失败则**摘掉 decorator、写入失败注释、不进 MCP**。→ 这是"宁可少一个工具，不可多一个错工具"的工程哲学。

**（2）失败必须显式。** 不静默降级、不假装成功。这对 AI Risk 尤其重要——一个错误的风险结论比一个"我不知道"危害大得多。

**（3）结构化资源层兜底。** 无代码论文不做工具，做"可查询资源"（正文 + 附录 + 元数据 + 数据集）。这是 26 篇 data/discovery 类论文走通的路径，也是你项目的主路径。

**（4）agent 间协作 = 论文间协作。** 银屑病案例里，AlphaGenome agent（方法论文）+ MPRA-scCRISPRi agent（实验论文）+ Perturb-seq agent（数据论文）三方协作，产出了源论文没有提出的"跨筛选、跨模态签名相关"策略。→ **这是整条路线真正的科学价值点，也是最容易在 AI Risk 复刻的形态。**

### 3.3 硬数据（用来做你项目的 benchmark 预期）

| 指标 | 数值 |
|---|---|
| 计算生物学 100 篇 agent 化成功率 | **74/100**，产出 599 个工具，593 个通过自动验证 |
| 主要失败原因 | 无可执行代码、缺数据/模型产物、环境依赖失败、脚本不可泛化 |
| 300 道教程题准确率（Sonnet 4） | **91.2 ± 1.6%** vs Claude+仓库 80.3 ± 2.3%（P<0.0001）vs Sonnet 4.6 86.3 ± 1.1% |
| 单次查询成本 / 延迟 | **$0.20 / 1.6 min**（对照 $0.38 / 4.3 min） |
| 10 篇非生物计算论文、42 道执行题 | 98.1 ± 0.8%（5 次独立运行） |
| 越界拒答（打乱论文-问题配对） | **100%** 正确拒答 |
| 构建成本（Scanpy，7 个工具） | 约 **45 分钟 / $13**，个人笔记本 |
| 消融 | 去掉 test verifier 显著掉分；单 agent 单上下文（20 万 token）不如多 agent |

> **两个要记住的数字**：74% 是"代码密集领域"的天花板参照；$0.20/query 意味着规模化问答很贵，你的 demo 规模要按预算倒推。

---

## 4. 对 AI Risk 场景的适配度

### 4.1 先给结论：整体适配度中等偏低（约 3/5），但分层后差异极大

AI Risk 不是一个同质领域，它内部至少五类文献，适配度天差地别：

| 文献类型 | 典型代表 | 有可执行代码 | 有执行型 ground truth | 适配模式 | 适配度 |
|---|---|---|---|---|---|
| 攻防工具 | HarmBench / ASB / 越狱方法 | 高 | 有 | MCP 工具层 | ★★★★☆ |
| 评测基准 | AgentHarm / AIR-Bench / Cybench | 高 | 有（分数） | MCP + 结构化资源 | ★★★★★ |
| 实证测量 | 越狱成功率、能力涌现、人机对比实验 | 中 | 部分（原始数据） | 结构化资源 + 重分析题 | ★★★☆☆ |
| 分类学 / 治理 | NIST AI RMF、EU AI Act、ISO 42001、AI Risk Repository | 无 | 无 | 本体 + 映射表 + 引证 | ★★☆☆☆ |
| 理论 / 论证 | 存在性风险、对齐理论、可解释性论证 | 无 | 无 | 论证图谱 + 溯源检索 | ★☆☆☆☆ |

粗算：你如果按真实文献分布取样（AI Risk 领域绝大多数是后两类），**MCP 工具层的覆盖率大概只有 20–30%**，远低于生物信息学的 74%。这不是你做得不好，是领域结构决定的。

### 4.2 三条硬约束（照搬会死在这三处）

**约束一：没有执行 oracle。** Paper2Agent 的全部可靠性来自"教程能跑、结果能比"。AI Risk 的分类学论文没有输出可对，test verifier–improver 这个环节直接失效——而消融实验证明这恰恰是最关键的模块。→ 你必须**换一个 oracle**：专家 rubric、跨文献一致性、与既有事件/基准数据的对齐。

**约束二：时效漂移。** 模型版本、法规条款、攻击手法三个月就换代。一篇 2024 年的越狱论文，其结论在 2026 年的模型上可能完全失效。→ 每个 agent / 资源必须带**知识截止日期戳**，答案默认标注"基于截至 X 年 X 月的文献"。这是 AI Risk 特有、生物信息学没有的负担。

**约束三：二用性（dual-use）。** 把攻击类论文变成"一键可调用工具"，是把论文的可复现性直接翻译成可滥用性。生物信息学没有这个问题。→ 攻防类 agent 必须做**能力裁剪**（只暴露评测接口，不暴露生成接口）+ 使用审计。这不是可选项，审稿人一定会问。

### 4.3 建议架构：三层 + 一个编排器

    ┌─────────────────────────────────────────────┐
    │  编排层  Risk Graph Orchestrator            │
    │  跨 agent 证据链：风险项 → 事件 → 测量 → 结论 │
    ├──────────────┬──────────────┬───────────────┤
    │ L1 工具层     │ L2 证据层     │ L3 概念层      │
    │ MCP servers  │ 结构化资源     │ 本体 + 引证     │
    │ 基准/攻防代码 │ 论文+附录+数据 │ 分类法映射      │
    │ 可执行、可验证 │ 可查询、可溯源 │ 可推理、可对齐  │
    └──────────────┴──────────────┴───────────────┘
              每层输出统一带 provenance（论文 ID + 段落 + 版本日期）

对应关系：

- **L1** 直接用 Paper2Agent 原管线（tutorial 即 oracle，失败即摘除），只跑有代码的 20–30%。
- **L2** 用它的结构化资源层模式：正文/附录/表格变成可查询资源，支持"重分析型"问题（把原文的 Pearson 换成 Spearman 重跑结论——这是 Paper2Agent 自己给的范例问法）。
- **L3** 是你必须自研的部分，也是差异化所在：把 NIST AI RMF、EU AI Act、AI Risk Repository 等分类法对齐成一套**风险本体**，让 agent 能在不同框架间翻译（"这个 EU AI Act 条款对应 RMF 的哪个子类、对应哪些实证证据"）。这部分抄不了，但可以引用 Paper2Agent 的"结构化资源"作为方法论背书。

### 4.4 最小可发表 demo：一条"风险证据链"

Paper2Agent 的杀手 demo 是银屑病因果基因（三个 agent 协作产出新见解）。你的对标物应该是：

> **给定一个风险项**（例如"agent 的工具调用被提示注入劫持"）→ agent 自动串起：分类学条目的定义（L3）→ 已有的实证事件/事故记录（L2）→ 相关基准上的实测失败率（L1）→ 生成一份带完整溯源的风险证据卡，并标注每条证据的文献版本与时间戳。

这个 demo 同时证明了：跨层编排能力、溯源可信性、以及"AI Risk 领域特有的时效标注"。比"我能把 10 篇论文变成 agent"强一个量级——后者是工程演示，前者是方法贡献。

### 4.5 在 related work 里怎么定位

一句话版本：

> 已有工作聚焦于把论文转化为可执行工具（Paper2Agent, Nature 2026; Paper2Code, ICLR 2026），其可靠性依赖论文自带的可执行教程与金标准输出。我们针对 AI 风险领域"无执行 oracle、强时效性、双用途敏感"的特性，将论文 agent 化从工具抽取扩展为跨层证据编排，并提出相应的评估协议。

这段的每一句都能被上面的文献支撑，安全。

---

## 5. 评估协议（审稿人一定会问的三件事）

**Q1：你怎么证明 agent 比"直接读论文"强？**
必须有基线：Claude + 全文 + 浏览器（Paper2Agent 对 data 型论文用的就是这个基线）。不要只跟"人"比。

**Q2：你怎么证明不是背答案？**
抄它的做法：自动 reviewer agent 扫描生成物中的硬编码常量、固定路径、缓存输出、数据集特定启发式。这是低成本高说服力的一招。

**Q3：答不出来时会不会瞎编？**
必须做**越界拒答测试**：打乱论文-问题配对，测正确拒答率。Paper2Agent 在这一项拿了 100%，你低于这个数会被直接质疑。

三档题集设计（建议）：

| 档 | 题型 | ground truth 来源 | 评分方式 |
|---|---|---|---|
| L1 执行题 | 在某基准上复现某指标 | 跑原始代码 | 数值容差 |
| L2 重分析题 | 换统计口径/换子集重跑原文结论 | 人工执行 | 结论一致性 + 数值 |
| L3 综合题 | 跨文献证据整合、框架映射 | 无 | 双专家 rubric（报告一致性系数） |

Paper2Agent 用两位独立专家评分，一致性 96.7%。你要准备同样的数字。

---

## 6. 风险与治理（这节别省，是你的加分项）

1. **二用性**：攻击类论文 agent 化 = 降低滥用门槛。缓解：只暴露评测侧接口、请求审计、明确使用条款。
2. **MCP 是新的攻击面**：工具投毒、提示注入、供应链（见 ACM TOSEM 那篇综述）。你的 agent 本身就是一个被攻击目标。
3. **时效性与版本幻觉**：必须时间戳 + 版本锚定，否则会输出"过期但自信"的结论。
4. **责任归属**：风险判断被下游引用后出错，谁负责？建议每个结论强制挂 provenance 与置信度，禁止无出处的断言。

---

## 7. 建议路线（按投入产出排序）

**阶段 0（1–2 周）：先验证领域结构，别先写代码。**
拿 50 篇目标文献抽样，人工标注四件事：有代码？有数据？有教程？有可执行流程？→ 得出你自己的"可 agent 化率"。这个数字决定架构权重，也是论文里最值钱的一张表。

**阶段 1（3–5 周）：L2 证据层先跑通。**
不要一上来做 MCP。先做结构化资源 + 引证溯源 + 越界拒答。这是覆盖面最大、最快出结果的一层。

**阶段 2（4–6 周）：L1 工具层，只挑 5–8 篇高价值基准。**
按 Paper2Agent 原管线做，重点验证"失败即降级"和"测试自动生成"在你领域能不能复现。

**阶段 3（3–4 周）：L3 本体层 + 编排器 + 证据链 demo。**
这是论文的创新点所在，前两阶段是地基。

**阶段 4：评估与消融。** 三档题集 + 双专家 + 拒答测试 + 反作弊扫描。

---

## 8. 参考文献（按可信度分级）

**A. 已正式发表（✅ 可直接引用）**

1. Miao, J., Davis, J. R., Zhang, Y., Pritchard, J. K. & Zou, J. Reimagining research papers as interactive and reliable AI agents. *Nature* **658**, 1272–1280 (2026). doi:10.1038/s41586-026-11044-y
2. Seo, M., Baek, J., Lee, S. & Hwang, S. J. Paper2Code: automating code generation from scientific papers in machine learning. *Proc. 14th ICLR*, 38867–38932 (2026).
3. From articles to code: on-demand generation of core algorithms from scientific publications. *Bioinformatics* **42**, btag015 (2026).
4. Hou, X., Zhao, Y. & Wang, H. Model context protocol (MCP): landscape, security threats, and future research directions. *ACM TOSEM* (2025). doi:10.1145/3796519
5. Lu, C. et al. Towards end-to-end automation of AI research. *Nature* **651**, 914–919 (2026).
6. Swanson, K. et al. The virtual lab of AI agents designs new SARS-CoV-2 nanobodies. *Nature* **646**, 716–723 (2025).
7. Gottweis, J. et al. Accelerating scientific discovery with Co-Scientist. *Nature* **655**, 487–496 (2026).
8. Ghareeb, A. E. et al. A multi-agent system for automating scientific discovery. *Nature* **655**, 497–505 (2026).
9. Huang, K. et al. Autonomous biomedical research with an artificial intelligence agent. *Science* **393**, eadz4351 (2026).
10. Alber, S. et al. CellVoyager. *Nat. Methods* **23**, 749–759 (2026).
11. Qu, Y. et al. CRISPR-GPT for agentic automation of gene-editing experiments. *Nat. Biomed. Eng.* **10**, 245–258 (2026).
12. Yuksekgonul, M. et al. Optimizing generative AI by backpropagating language model feedback. *Nature* **639**, 609–616 (2025).
13. Andriushchenko, M. et al. AgentHarm: a benchmark for measuring harmfulness of LLM agents. *ICLR* (2025).
14. Zhang, H. et al. Agent Security Bench (ASB). *ICLR* (2025).
15. Chan, J. S. et al. MLE-bench: evaluating machine learning agents on machine learning engineering. *ICLR* (2025).

**B. 预印本 / 基准仓库（⚠️ 引用时须标注 arXiv）**

16. Skarlinski, M. D. et al. Language agents achieve superhuman synthesis of scientific knowledge. arXiv:2409.13740.
17. Starace, G. et al. PaperBench: evaluating AI's ability to replicate AI research. arXiv:2504.01848.
18. Siegel, Z. S. et al. CORE-Bench. arXiv:2409.11363.
19. Mazeika, M. et al. HarmBench. arXiv:2402.04249（会议版 ICML 2024，引用前复核）.
20. Zeng, Y. et al. AIR-Bench 2024. arXiv:2407.17436.
21. Slattery, P. et al. The AI risk repository: a meta-review, database, and taxonomy of risks from artificial intelligence. arXiv:2408.12622v3 (2026-05 更新).

---

## 附：一句话给决策用

如果这个项目只能保留一个判断：**别把"论文变 agent"当成工程任务，把它当成"给 AI Risk 文献造一个可验证的证据基础设施"。** Paper2Agent 教会你的是"如何让 agent 的输出可被检验"，而 AI Risk 恰好最缺这个。
