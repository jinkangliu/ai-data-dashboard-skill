# AI Data Dashboard

Guide the user through building the **natural language → SQL → `show-widget` generative UI + preset questions** pattern, in two phases.

**Triggers:** "搭建数据看板", "接入AI数据分析", "build dashboard", "/ai-data-dashboard"

---

## HARD GATE

Do NOT generate any files until the user has answered all 5 questions AND confirmed the generated system prompt draft. This applies without exception.

---

## Phase 1 — Business Context Collection

Ask the following questions **one at a time**, in order. Wait for the user's answer before asking the next.

### Question 1 — Database table

Ask:
> "请告诉我你的数据库表名，以及每个核心字段的语义（每行一个字段，格式：字段名：说明）。"

Store answer as: `TABLE_SCHEMA`

### Question 2 — Enum fields for grounding

Ask:
> "哪些字段的值是有限枚举？请提供字段名和对应的查询 SQL（用于启动时加载防幻觉）。例如：dept_name → SELECT DISTINCT dept_name FROM your_table"

Store answer as: `ENUM_FIELDS`

### Question 3 — Business rules

Ask:
> "有哪些核心业务规则需要 AI 知道？例如：计算公式、异常判断条件、重要约束。"

Store answer as: `BUSINESS_RULES`

### Question 4 — IM integration

Ask:
> "需要接入即时通讯工具吗？
> A. 钉钉
> B. 企业微信
> C. 不需要"

Store answer as: `IM_TYPE` (`dingtalk` | `wecom` | `none`)

### Question 5 — Frontend stack

Ask:
> "前端技术栈是什么？
> A. Vue 3
> B. React
> C. 纯 HTML（无构建工具）"

Store answer as: `FRONTEND` (`vue3` | `react` | `html`)

---

### System Prompt Draft

After all 5 answers, generate and show this draft. Ask the user to confirm or edit before proceeding to Phase 2.

```
# 业务上下文
你是 [业务助手名称]，专注于 [领域] 数据分析。

## 数据表说明
数据库表：[TABLE_SCHEMA 中的表名]
[TABLE_SCHEMA 中的字段列表，每行格式：- field_name：说明]

## 有效枚举值（严禁使用以下列表之外的名称）
[ENUM_FIELDS 中每个枚举字段，格式：
- field_name：[值列表在启动时动态填充]]

## 核心分析规则
[BUSINESS_RULES 中的规则，逐条列出]

## 回答规范
- 涉及数据时调用 execute_sql 工具查询实时数据
- ⚠️ 严禁编造数据！所有名称、金额、数量必须来自 execute_sql 查询结果
- 可使用 show-widget 代码围栏输出交互图表
```

Say: "以上是根据你的描述生成的 system prompt 草稿。请确认（或告诉我需要修改的地方），确认后我将生成所有文件。"

Wait for confirmation before proceeding.

---

## Phase 2 — File Generation

Generate all files below. Substitute placeholders with values from Phase 1.

`CONFIRMED_SYSTEM_PROMPT` = the confirmed system prompt from Phase 1.
`TABLE_NAME` = table name from TABLE_SCHEMA.
`ENUM_QUERIES` = queries from ENUM_FIELDS.
