# ai-data-dashboard

用于快速搭建**自然语言 → SQL → 生成式 UI 数据看板**的 Claude Code Skill。

[English](./README.md)

## 这套模式能做什么

| 组件 | 说明 |
|------|------|
| SSE 流式接口 | Express + AI SDK v6，JSON 序列化帧，防换行破帧 |
| `show-widget` 渲染器 | Vue 3 iframe 沙盒，文字与图表交错流式输出 |
| 只读 SQL 工具 | 注入防护：仅允许 SELECT、关键词黑名单、自动追加 LIMIT 500 |
| 枚举 grounding | 启动时加载有限枚举值，注入 system prompt，从源头消除 AI 幻觉 |
| 多轮对话存储 | 内存 Map，TTL 自动 GC，接口稳定可无缝替换为 Redis |
| 预设问题看板 | 一键点击常用问题，降低用户使用门槛 |

## 核心差异点

这套模式不只是"AI 回答数据问题"，关键在三个机制的组合：

1. **`show-widget` 代码围栏** — AI 在流式输出中内嵌 HTML/SVG 围栏，前端实时解析渲染为交互图表，文字与图表交错输出，不是先文字后图表。
2. **只读 SQL 工具 + 枚举 grounding** — LLM 通过 tool call 查实时数据库，枚举值在启动时全量加载进 prompt，防止幻构不存在的部门名、业务模式名等。
3. **预设问题看板** — 前端展示业务常用问题按钮，既降低使用门槛，也隐性约束了 prompt 质量标准。

## Skill 运行方式

分两个阶段：

**阶段一 — 业务上下文收集：** Claude 依次问 5 个问题（数据库表结构、枚举字段、业务规则、是否接 IM、前端技术栈），根据你的回答生成定制化 system prompt 草稿，等你确认。

**阶段二 — 文件生成：** 确认后，Claude 在你的项目里生成完整文件集，所有业务上下文已预填充。

## 安装

```bash
# 方式一：作为 superpowers plugin 安装（推荐）
git clone https://github.com/jinkangliu/ai-data-dashboard-skill \
  ~/.claude/plugins/ai-data-dashboard

# 方式二：直接复制 skill 文件
cp skills/ai-data-dashboard.md ~/.claude/skills/
```

## 使用

在 Claude Code 里说：

```
搭建数据看板
```

或

```
/ai-data-dashboard
```

Claude 会引导你回答 5 个问题，然后生成所有后端和前端文件。

## 生成的文件结构

```
server/
  routes/chat-stream.ts       # SSE 流式接口
  lib/
    sql-guard.ts              # SQL 只读校验
    conversation-store.ts     # 多轮历史（TTL + GC）
    enum-loader.ts            # 枚举 grounding 加载器
    system-prompt.ts          # System prompt 构建器
  db.ts                       # MySQL 连接池 + readonlyQuery
  index.ts                    # Express 入口

src/
  components/
    WidgetRenderer.vue        # show-widget 围栏解析 → iframe 沙盒渲染
    PresetQuestions.vue       # 预设问题按钮组
  composables/
    useChat.ts                # SSE 消费 + 流式状态管理
  lib/
    widget-parser.ts          # 流式围栏提取

.env.example                  # 所有必填环境变量
```

## 示例项目

见 [`examples/dashboard-ai/`](./examples/dashboard-ai/)，可直接运行的精简版示例。

要求：Node.js 18+，MySQL 数据库。

```bash
cd examples/dashboard-ai
cp .env.example .env
# 填写你的 AI API Key 和数据库配置
npm install
npm run dev
# 打开 http://localhost:5173
```

## 关键设计决策

- **SSE 帧格式**：使用 `data: ${JSON.stringify(chunk)}\n\n`，JSON 序列化防止 chunk 内换行破坏 SSE 帧格式（实战踩坑验证）。
- **Widget 沙盒**：`widget_code` 通过 `iframe srcdoc` 注入，不用 `innerHTML`，防止 XSS。
- **SQL 防注入分层**：应用层关键词黑名单 + 数据库层只读账号双重保障。
- **枚举 grounding**：AI 生成 SQL 时极易幻构枚举值。启动时全量加载并在 prompt 中明确"严禁使用列表之外的名称"，从源头消除幻觉。
- **对话 TTL**：通过 `CONV_TTL_MINUTES`、`CONV_MAX_TURNS` 环境变量配置，业务方可按需调整。

## 环境要求

- Node.js 18+
- MySQL（或任何支持只读账号的数据库）
- 兼容 OpenAI 接口的 LLM API Key（支持 OpenAI、Azure、阿里云百炼、其他兼容服务）

## License

MIT
