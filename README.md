# SS7k NanoCitation · 分歧保留型文献证据工作台

面向英文社科 × AI 文献的 **「NanoCitation 句级溯源封装 + 分歧保留型多文献立场分析」** 一期原型。

- 离线单文件演示：**[outputs/nanocitation-demo.html](outputs/nanocitation-demo.html)**
- 一期详细规格书：[outputs/SPEC.md](outputs/SPEC.md)
- 前期技术路线调研：[outputs/paper2agent-ai-risk-survey.md](outputs/paper2agent-ai-risk-survey.md)

---

## 零、极简使用：单文件 HTML 离线演示（推荐）

无需安装 Python、Node 或配置任何 API Key，直接用浏览器双击打开 **[outputs/nanocitation-demo.html](outputs/nanocitation-demo.html)**（`file://` 即可运行）。

1. **内置内容**：已预装 Golden 5 篇原文（`ss_15`、`ss_875`、`ss_3563`、`ss_435`、`ss_112`）、DeepSeek 抽取的原子论断 `NanoClaim`，以及两组真实对比存档（`isolated` 单篇盲判 4 条分歧轴 vs `joint` 联合基线 3 条分歧轴）。
2. **开箱体验 4 步**：
   - **切模式看消融**：在顶部「历史运行」下拉框直接切换 `ISO`（单篇盲判）与 `JNT`（联合基线），对比立场分布与分歧轴差异。
   - **核对原文溯源**：点击中栏任意证据卡、引句或分歧轴里的 `paper_id`，右侧自动展开原摘要并按 `char_span` 精准高亮原句（顶部显示 `Span ✓`）。
   - **看原子论断**：展开右侧下方 `Extracted NanoClaims`，点任意论断可联动定位原句与四元组适用边界（样本 / 领域 / AI 制品 / 调节条件）。
   - **自行试跑与导出**：左栏支持按关键词筛选这 5 篇、勾选子集或改写观点 `Q` 跑浏览器端 Mock 规则；右上角支持一键导出 `JSON` / `Markdown` 简报。
3. **能力边界**：本 HTML 仅含 5 篇示例原文与前端 Mock 规则；如需检索全量 2,477 篇或调用真实 DeepSeek 推理，请按下方本地部署说明启动后端。

---

## 一、本地完整版：如何启动与打开

Web Demo 由 **FastAPI 后端（`127.0.0.1:8765`）** 和 **Vite 前端（`http://localhost:5173`，`/api` 自动代理到 `8765`）** 组成。

### 1. 启动后端服务
默认自动只读加载 Alma 本地已配置的 DeepSeek Key（`deepseek-flash`），无需重复填密钥；若未配置或离线演示，可直接在界面勾选 `Mock 快速演示`。

```bash
cd backend
uv run uvicorn nanocitation.api:app --host 127.0.0.1 --port 8765
```

> 首次在新环境运行时，若 `work/store/papers.jsonl` 尚未生成，先执行一次全量导入：
> ```bash
> cd backend && uv run python -m nanocitation.cli ingest
> ```

### 2. 打开前端 Web Preview
- **在 Alma 内**：直接点右侧栏 **Preview** 标签（或运行 `alma preview start`），自动启动 Vite 并打开 `http://localhost:5173/`。
- **命令行手动启动**：
  ```bash
  bun install
  bun run dev
  ```
- 顶部状态胶囊显示绿色 `2,477 篇已索引 | XX 已抽取 | deepseek-flash` 即代表前后端联调正常。

---

## 二、三栏界面怎么用

### 顶部栏
- **后端状态胶囊**：实时显示已索引篇数、已离线抽取 NanoClaim 的篇数及当前模型；若后端未启动，点红色「后端离线 · 重试」即可重连。
- **历史运行下拉框**：打开页面时会自动加载最新一条已保存的冲突报告（如真实 DeepSeek 跑出的 Golden 5 篇报告），可随时回切任意历史 run。
- **导出按钮**：支持一键导出当前报告为 **JSON**（结构化全量数据）或 **Markdown 简报**（可直接贴入笔记/组会文档）。

### 左栏 · 选篇与观点输入（Step 1）
1. **一键加载预设样例**：
   - **黄金样例：拟人化与信任（5 篇）**：`ss_15`、`ss_875`、`ss_3563`、`ss_435`、`ss_112`，自带正向支持、恐怖谷反驳、零效应反驳、愤怒情绪反转边界与因果角色相关 5 种真实立场。
   - **边界测试样例**：包含完全重复对（`ss_83` + `ss_84`）与 10 字符截断摘要（`ss_1473`），用于验证前端与后端的输入告警和防编造机制。
2. **自定义选篇（1–10 篇，推荐 5 篇）**：
   - 在检索框按 `paper_id`（如 `ss_435`）、标题或摘要关键词检索全部 2,477 篇，可配合 `paper_type` 下拉框筛选（定量实证、综述、定性/案例、理论概念、规范/政策等）。
   - 列表徽章会标注 `已抽取 · N` 或 `未抽取`；选中**未抽取**论文无需提前批跑，点分析时后端会**自动按需懒抽取并缓存**。
   - 若同时勾选同一重复组或截断摘要，已选篮子下方会即时弹出黄色告警条。
3. **输入观点 `Q` 与模式选择**：
   - **Isolated 单篇盲判（推荐）**：每篇论文独立调用一次模型、互相不可见，防止多数派把少数派反对观点平滑掉。
   - **Joint 联合基线**：把所选论文一次性拼进同一个 Prompt 联合判定，专门用于对比观察「联合输入 vs 单篇盲判」的冲突保留差异。
   - **Mock 快速演示**：勾选后不消耗 API 额度，走确定性离线规则引擎快速走完流程。
   - 点击 **「开始分歧分析」** 运行（耗时约 5–10 秒，期间可随时取消）。

### 中栏 · 分歧保留证据看板（Step 2）
- **观点 Q 与立场分布条**：顶部一眼看清所选文献在 `SUPPORT / REFUTE / QUALIFY / RELATED / IRRELEVANT` 的比例分布。
- **分歧轴卡片（Disagreement Axes）**：当检出立场张力时以高对比度黑底标题置顶显示，明确标注 **「分歧保留 · 不强行裁决胜负」**，并按维度（如实证方向、操作化定义、调节边界、因果角色）拆解分歧原因；点击卡片内任意 `paper_id` 标签可联动定位。
- **四组证据标签页**：可在「全部分组 / 支持 / 不支持与附条件 / 相关」间切换（`REFUTE` 与 `QUALIFY` 保留独立颜色徽章，`IRRELEVANT` 默认折叠置底便于审计）。每条引证均附 `Span ✓` 校验标记。

### 右栏 · NanoCitation 原文溯源（Step 3）
- **零改写原句高亮**：点击中栏任意证据卡、引句或分歧轴中的 `paper_id`，右侧立即展开该篇完整原始英文摘要，严格按 `[start, end)` `char_span` 切片高亮对应原句并平滑滚动居中，顶部同步显示客户端二次复验结果 `Span ✓`。
- **句标开关**：右上角 `句标 开/关` 可显示或隐藏确定性分句编号（`S0..Sn`），方便核对带粘连小标题的结构化摘要切分位置。
- **Extracted NanoClaims 面板**：摘要下方可展开该篇抽出的全部原子论断与四元组适用条件（样本 / 领域 / AI 制品 / 调节与边界）；点击任意一条 NanoClaim 同样会直接跳转高亮其在原摘要中的对应句。

---

## 三、推荐的 3 分钟快速体验路径
1. 打开 Preview 后先直接看自动加载的 **Golden 5 篇真实 DeepSeek 报告**：依次点击 `ss_15`（支持）、`ss_875`（恐怖谷反驳）、`ss_3563`（零效应反驳）、`ss_435`（愤怒反转 `QUALIFY`）、`ss_112`（`RELATED`），观察右侧原文高亮和 `Span ✓`。
2. 在左栏把模式切换为 **Joint 联合基线** 再跑一遍同一组 5 篇，然后用顶部「历史运行」下拉框在两次 run 之间来回切换对比。
3. 加载边界样例（含 `ss_83`、`ss_84`、`ss_1473`），确认重复篇告警与截断摘要不编造引证的保护逻辑。
4. 点右上角 **导出 Markdown**，查看生成的带精确 `char_span` 溯源的证据简报。

---

## 四、常用 CLI 命令与合规提醒

```bash
cd backend
uv run pytest                                  # 11 项离线单元测试
uv run python -m nanocitation.cli eval-golden  # 对比 Golden 5 的 isolated vs joint
```

> **数据合规提醒**：原始 `papers.csv` 来自 Web of Science，仅通过配置路径（默认 `~/Documents/research/ss7k_core_ss_ai_stage1b_2477/papers.csv`，可通过 `SS7K_CSV_PATH` 环境变量覆盖）只读引用；所有本地生成的 `work/store/` 与 `.env` 均已加入 `.gitignore`，请勿提交或公开发布原始摘要数据。
