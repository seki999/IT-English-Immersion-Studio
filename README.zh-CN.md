# IT English Immersion Studio — Master English for Your IT Career

[English](README.md) · **在线地址：** https://seki999.github.io/IT-English-Immersion-Studio/

面向有多年经验、希望用英语工作的 IT 工程师的免费开源 PWA，覆盖面试、站会、设计评审、故障处理、客户沟通和架构讲解。全部在浏览器中运行，运行成本 ¥0，无需账号，也无需 API Key。

## 功能模块

| 模块 | 说明 |
|---|---|
| **学习首页** | 今日学习时长、连续天数、待复习、掌握统计、60 分钟每日计划、一键开始训练 |
| **自我介绍中心** | 6 种时长（30 秒～10 分钟）、9 种岗位、14 个模块；用你本地填写的资料生成，未填写的保持 [方括号]，不编造经历；分 4 级逐步撤稿，并可录音对比 |
| **面试中心** | 9 大类共 50 题，每题有基础/标准/高级三档答案、个人经历模板、追问；15/30/45/60 分钟模拟面试；职位描述本地匹配，并可生成 ChatGPT 定制题提示词 |
| **职场场景** | 10 个场景（站会、代码评审、Terraform plan 评审、流水线失败、IAM、DNS、生产故障、客户报告等），每个场景含简单版和进阶版对话 |
| **技术英语 · 3D** | 10 个可交互 Three.js 架构模型（AWS VPC、AWS↔OCI 互联、Kubernetes、CI/CD、Terraform、OSI、HTTP、可观测性、事件驱动、RAG），含数据流和故障动画、讲解朗读，以及 2D 降级 |
| **会议模拟** | “Project Skyline” 系列 5 集；时长按词数计算；5 种模式：盲听 → 字幕 → 关键句 → 扮演自己 → 复述总结 |
| **主动词汇** | 50 个核心词（英美音标）、212 个搭配；浏览/回忆/造句三种模式；掌握度 0–5 级必须有证据才能提升 |
| **七层句子引擎** | 整句听 → 意群 → 词汇 → 语法 → 替换 → 场景 → 输出，共 325 个句子 |
| **IT 英语电视台** | 12 种播放模式、自动生成播放列表、单句/段落/课程/列表循环、A-B 循环、睡眠定时、学习时长、大字幕、锁屏控制；保证不会两段语音同时播放 |
| **口语工作室** | 本地录音、实时或手动转写、逐词对比、流利度（语速、停顿、填充词）、关键词覆盖，以及 ChatGPT 反馈 JSON 往返 |
| **角色扮演** | 离线对话树和关键词反馈，并提供现成的 ChatGPT 角色扮演提示词 |
| **复习中心** | 0/1/3/7/14/30/60 天间隔复习、收藏、错题、隐藏 |
| **学习分析** | 能力雷达图（无数据显示“未测评”，绝不编造分数）、每日时长、掌握度分布 |
| **内容管理** | ChatGPT 提示词生成、JSON 导入校验预览、版本与回滚、导出、图片覆盖率 |
| **3D 虚拟公司** | 15 栋建筑，各对应一个学习模块（可选；主入口是 2D 首页） |

## 快速开始

```bash
npm install
npm run dev          # http://localhost:5173/IT-English-Immersion-Studio/
```

| 命令 | 作用 |
|---|---|
| `npm run build` | 先校验内容，再构建到 `dist/`（PWA） |
| `npm run typecheck` / `npm run lint` | 类型检查 / 代码规范 |
| `npm run test` | Vitest 单元测试 |
| `npm run test:e2e` | 对生产构建运行 Playwright（需先 `npm run build`） |
| `npm run content:check` | 校验 `content/` 下所有 JSON |
| `npm run schemas:generate` | 从 Zod 源导出 `schemas/*.schema.json` |
| `npm run images:requests` / `npm run images:check` | 生成 Codex 图片任务清单 / 输出覆盖率报告 |

## 添加课程（无需改代码）

1. **内容管理 → ChatGPT 提示词**：选择类型、主题、难度、岗位后复制。
2. 把 ChatGPT 返回的 JSON 粘贴到 **导入 JSON → 校验 → 导入**，即可在本浏览器中立即使用。
3. 如需让所有人都能用，保存为 `content/<目录>/<id>.json`，运行 `npm run content:check`，然后提交 PR。

详见 [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) 和 [prompts/](prompts/)。

## 隐私与安全

- 学习记录、录音、个人资料、简历文本和职位描述都只保存在**本浏览器**（IndexedDB），可在设置中导出或导入备份。
- 代码和仓库中没有任何 API Key。可选的 OpenAI 兼容 Key 在运行时输入，只存在本设备，且不会写入备份。
- 浏览器语音识别**默认关闭，需要你同意后才启用**（Chrome 会把音频发送给厂商）。手动输入转写文本始终可用。
- 导入的 JSON 视为不可信：会按 Schema 校验、拒绝脚本，并且只作为纯文本显示。
- 内容只使用虚构的公司和人物。禁止提交真实客户名、内部系统名、IP、云账号 ID、Key、简历和录音。

## 部署

推送到 `main` 会触发 `.github/workflows/deploy.yml`：依次执行类型检查、lint、单元测试、构建、E2E，然后部署到 GitHub Pages。
首次需要设置一次：**Settings → Pages → Build and deployment → Source: GitHub Actions**。

## 许可证

MIT。所有人物、公司和场景均为虚构。
