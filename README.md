<p align="center">
  <img src="docs/overview/cover.svg" width="100%" alt="Energy Hot：基于 AIHOT 定制的新能源行业价格、招投标与政策情报平台">
</p>

<p align="center">
  <strong>Energy Hot · 新能源行业情报与多报价对比平台</strong><br>
  基于开源项目 <a href="https://github.com/KKKKhazix/AIHOT">AIHOT</a>（MIT 许可）深度行业定制，自动采集并结构化整理新能源领域的<strong>参考报价、招投标全阶段与行业政策</strong>。
</p>

<p align="center">
  <a href="#怎么避免-ai-编造数据和报价">防幻觉设计</a> &ensp;·&ensp;
  <a href="#核心管线图解">管线图解</a> &ensp;·&ensp;
  <a href="#快速开始">快速开始</a> &ensp;·&ensp;
  <a href="README.energy-hot.md">首期详细验收</a> &ensp;·&ensp;
  <a href="README.en.md">English</a>
</p>

---

## 行业公告又长又杂，怎么避免 AI 编造报价和遗漏关键信息？

传统资讯聚合只吐一段泛泛总结，业务团队根本不敢直接拿来做招投标和报价参考。Energy Hot 在 TypeScript Monorepo 架构上把**“可溯源、可分流、不瞎比价”**做进了核心管线：

| 业务痛点 | Energy Hot 的解法 | 关键工程保障 |
| :--- | :--- | :--- |
| **同一公告藏着多条报价、口径不统一** | 支持从单篇原文拆出多条独立报价（对象、金额、单位、地区、规格、税费、标段、报价方） | 税费等比较条件不全时仅保留参考、**绝不硬算差价** |
| **大模型胡编项目编号或资格条件** | 项目名、编号、标段、时间与资格要求**强制绑定原文依据**，无依据字段留空 | 常规提取用 `qwen3.7-flash`，证据冲突或难核验自动触发 `qwen3.7-plus` 复核 |
| **半成品或存疑内容混进正式页面** | 核心字段不明或复核未解决的条目**自动分流至独立候选池** | 严格隔离正式列表、简报与导出出口；含候选信息的历史简报自动撤回重建 |
| **手机上看不清、导表有安全隐患** | 围绕移动端阅读设计（已过 390px 视口检查），支持按地域/业务/招投标 10 阶段/截止时间筛选 | 导出 UTF-8 BOM CSV 时自动转义电子表格公式字符，超 5,000 条提示缩小筛选 |

## 核心管线图解

<p align="center">
  <img src="docs/overview/flow.svg" width="100%" alt="Energy Hot 管线：官方信源采集、Flash/Plus 双阶复核、正式与候选池分流、零模型调用阅读与导出">
</p>

- **严格成本控制**：Flash 与 Plus 共用每月人民币 **20 元**应用预算（发送前预占、北京时间按月重置），前台读者浏览与导出页面**零模型调用**。
- **高覆盖工程检验**：已完成 440 项后端测试、31 项前端测试、17 项多报价与自动分流专项测试及 TypeScript 全仓类型检查。

## 快速开始

需要 Node.js `>= 24.11`（推荐使用 Docker Compose 或本地三进程启动）：

```bash
# 1. 安装工作区依赖并准备环境变量
npm install
cp .env.example .env

# 2. 执行数据库迁移
npm run db:migrate

# 3. 分别启动 API、后台采集 Worker 与 Web 前端
npm run dev:api
npm run dev:worker
npm run dev:web
```

启动后访问 `http://localhost:3000/` 即可查看首页简报、资讯筛选与多报价页面；管理后台需管理员权限。

> [!IMPORTANT]
> **上游开源致谢与版权声明**：本项目基于 [数字生命卡兹克 / AIHOT](https://github.com/KKKKhazix/AIHOT)（提交 `8d5a39bb`）二次定制，完整保留原项目 [MIT 许可证](LICENSE) 与 [NOTICE](NOTICE) 声明，并按要求使用独立名称 **Energy Hot**（不含 AIHOT 商标与 Logo）。仓库不携带任何真实密钥、数据库文件或员工账号；部分信源正文提取与公网部署验收仍持续推进，详见 [README.energy-hot.md](README.energy-hot.md)。

<details>
<summary><strong>展开查看：Monorepo 目录结构、首批官方信源与常用校验命令</strong></summary>

### Monorepo 结构

```text
apps/web/           前端网站（移动端优先、筛选、报价对照、CSV 导出）
apps/api/           HTTP API、员工/管理员认证与 OG 海报渲染
apps/worker/        定时采集、双模型解析复核与简报重建任务
packages/backend/   领域核心逻辑、预算账本、候选分流与存储层
packages/contracts/ 前后端共享契约类型
industry/           新能源行业专属配置包（信源、词表、提示词、门槛）
docs/               部署方案、本地试用与批次验收文档
tests/              全仓自动化测试套件
```

### 首批验证官方信源

| 来源 | 地址 | 覆盖重点 |
| :--- | :--- | :--- |
| 安阳市公共资源交易中心 | `https://ggzy.anyang.gov.cn/` | 地方招投标与公告变更 |
| 河南省公共资源交易中心 | `https://hnsggzyjy.henan.gov.cn/` | 省级招投标项目 |
| 国家能源局 | `https://www.nea.gov.cn/` | 国家级行业政策与通知 |
| 河南省发改委公示公告 | `https://fgw.henan.gov.cn/xwzx/tzgg/gs` | 省级项目公示与政策 |

### 常用检查命令

```bash
npm run typecheck   # 全工作区 TypeScript 严格检查
npm test            # 运行后端与多报价专项测试
```

</details>

---

[首期详细实现与验收](README.energy-hot.md) · [行业包定制说明](industry/README.md) · [部署指南](docs/deploy.md) · [版权与第三方声明](NOTICE) · [English](README.en.md) · [MIT](LICENSE)
