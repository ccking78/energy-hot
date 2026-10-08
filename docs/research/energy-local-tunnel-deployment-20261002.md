# Energy Hot 本机运行与免费外网访问：方案准备笔记

核实日期：2026-10-02（北京时间）。本文件记录部署事实和拟议开发项，供下一阶段方案确认使用；不代表已选择套餐、已发布网站或已完成部署验证。

## 当前需求与待确认边界

- 在用户自己的 Windows 电脑上运行，先由用户和管理层试用；手机与电脑在公司外通过浏览器访问。
- 最新选择：本期先用免费隧道，固定付费网址暂不纳入本期，不购买 cpolar 基础套餐。免账号 Cloudflare Quick Tunnel 是首选免费测试候选；若手机网络实际不可达，可考虑 cpolar 免费作为备选。采用哪项及启动外网访问仍以完整方案的最终确认为准。
- 测试期开机时长由用户自行控制。电脑关闭、休眠、断网或服务停止时，网站无法访问，也无法按时检查来源；不默认更改电源设置，不默认全天开机。
- 已确认的来源检查时点是北京时间 08:00 和 16:00。开机后补检关机期间漏掉的更新是拟议开发项，尚未实现；需要兼顾补检、去重、预算和上次成功检查时间。
- 价格采集、提取、校验与模型复核采用自动流程；不增加人工内容审核步骤。正式简报与待核实候选信息分开。
- 用户接受公开数据覆盖缺口：品类范围不等于每类每天都有公开报价，缺项与来源未更新需要如实展示，不以模型补造缺失价格。
- 模型月度上限仍为 20 元、总预算目标 100 元/月；免费隧道不占用套餐费，但电脑电费、网络和备份费用未测算。最终实施方案仍须用户确认。

## 本机环境与应用运行事实

现有源码位于 `F:\ChatGPT\work\energy-hot`。项目需要 Node.js >=24.11；本机 PATH 中已核实 Node.js 24.14.1。CPU、内存与操作系统详细规格的 CIM 查询被权限拒绝，未重复申请，因此不记录虚构规格。PATH 和指定进程名检查未发现 cpolar、cloudflared、Tailscale、frpc 或 ngrok；这不能证明电脑上完全未安装它们。

常驻组件为 PostgreSQL、API、worker 和 web；正式数据库路径采用 PostgreSQL 17。现有 Docker 路径还包括启动迁移/种子后退出的 setup，以及可选 Caddy。没有 Redis 这一部署前提。上游文档建议云主机至少 2 核 4 GB，明确包含镜像构建需求；这不是已测量的本机试用最低规格。参见 [部署文档](F:/ChatGPT/work/energy-hot/docs/deploy.md)、[package.json](F:/ChatGPT/work/energy-hot/package.json)、[Dockerfile](F:/ChatGPT/work/energy-hot/Dockerfile)、[Compose](F:/ChatGPT/work/energy-hot/docker-compose.yml)。

当前本机预览证明页面和数据流程已运行，但不等于应用、数据库、worker、隧道在重启后会自动恢复。Windows 服务守护、正确工作目录、服务账户的目录权限和开机启动顺序仍需实现与测试。自启可减少用户操作，但不会改变用户对开关机时段的控制。

## 本期首选候选：Cloudflare Quick Tunnel

官方文档明确其不需要 Cloudflare 账号或自有域名，可把本机 HTTP 服务映射为临时 HTTPS 网址。它面向开发测试，没有可用性保证；重建隧道会换主机名，停止隧道进程后网址失效，最多 200 个在途请求，不支持 SSE。仅适用于本轮浏览器测试，国内不同手机网络的可达性和速度尚未实测。[官方 Quick Tunnel 文档](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

代码检查未发现现有核心网页依赖 SSE：员工登录/退出为普通表单；首页与筛选由 SSR/HTTP JSON 加载；CSV 是普通下载；后台操作使用普通 JSON fetch 并刷新 loader。唯一明确的 SSE 是 `/api/mcp` 的 `subscriptions/listen` 长连接，Quick Tunnel 不支持这种订阅流。因此普通浏览器试用可采用 Quick 作为候选，不承诺外网 MCP/SSE 订阅可用；后续新功能也不应把 SSE 作为本期必需路径。[员工鉴权](F:/ChatGPT/work/energy-hot/apps/api/src/routes/energy-auth.ts)、[首页](F:/ChatGPT/work/energy-hot/apps/web/app/routes/home.tsx)、[资讯与 CSV API](F:/ChatGPT/work/energy-hot/apps/api/src/routes/energy.ts)、[后台 fetch](F:/ChatGPT/work/energy-hot/apps/web/app/features/admin/action.ts)、[MCP SSE](F:/ChatGPT/work/energy-hot/apps/api/src/routes/mcp.ts)

临时 HTTPS 地址每次变化后，必须同步实际 `SITE_URL` 并重启相关进程；目前没有自动处理此步骤的启动脚本。把隧道启动、获取新地址、更新后端/网页地址配置、保留员工门禁和向用户显示本次入口连成可重复执行的本机流程，是拟议开发项，不是当前已实现功能。不能用取消 Origin 检查来适配随机域名。

## 备选候选：cpolar 免费；固定套餐留作后续选择

官网价格页当前列出：免费版 1 Mbps、随机 URL；基础版 99 元/年、2 Mbps、3 个保留子域名；专业版 149 元/年、3 Mbps、支持自定义域名及端到端 HTTPS。固定二级域名不要求用户购买自有域名。[cpolar 价格](https://www.cpolar.com/pricing)

官网文档说明，普通 HTTP 隧道同时生成 HTTP 与 HTTPS 公网地址；免费随机地址在 24 小时内会变化；基础及以上可保留固定二级域名。这里的浏览器 HTTPS 与专业版“端到端 HTTPS”是不同能力，不能混为一个套餐要求。[cpolar 文档，第 2.1.1、2.2 节](https://www.cpolar.com/docs)

官方文档称 Windows 安装后默认配置后台服务；也有服务安装与开机启动教程。实际采用当前客户端时仍需验证服务自启、账户绑定和断线重连。[cpolar 文档，第 3.3 节](https://www.cpolar.com/docs)、[官方 Windows 自启教程](https://www.cpolar.com/blog/how-to-configure-cpolar-intranet-penetration-for-booting-and-self-starting)

免费套餐标称 1 Mbps，基础套餐标称 2 Mbps；本项目均未测量并发访问、手机移动网络、不同运营商、连接稳定性或首次加载耗时。cpolar 免费可在 Cloudflare Quick 手机网络不可达时作为备选测试，不保证替换后一定可达或更快。

若采用 cpolar 免费备选，用户本人需要完成账户注册/验证、登录及客户端账户绑定；本期不购买固定付费域名。Cloudflare Quick 本身不要求注册或绑定账号。当前未下载安装、注册、购买或开公网。

### 后续如考虑固定付费网址：年付与月度预算须分开计算

基础套餐按年付 99 元，月均 8.25 元。加模型每月 20 元上限，约为 28.25 元/月的摊销值，尚未包含电脑电费、网络及备份服务费用。

若 100 元/月指当月实际现金支出硬上限，首次付款 99 元后，当月其他费用只剩 1 元；不能因为摊销值较低就自动认定符合预算。本期不执行年付；若后续改用固定付费网址，需由用户确认是否允许一次性年付并按月均衡量运行成本。模型上限是应用的调用预算，不是隧道套餐，也不包含同一百炼账户其他应用的消费。[现有实现说明](F:/ChatGPT/work/energy-hot/README.energy-hot.md)

## 其他方案简要对照

- 固定 Cloudflare Tunnel 需要 Cloudflare 账号和托管域名，可在 Windows 注册系统服务；基础发布不要求付费 Access 套餐，域名费用及国内实际访问效果另行验证。[创建固定 Tunnel](https://developers.cloudflare.com/tunnel/get-started/)、[Windows 服务](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/as-a-service/windows/)、[发布应用与 Access 费用边界](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/)
- Tailscale Funnel 可供公网浏览器访问，仍为 beta，仅支持 tailnet 的 `*.ts.net` 域名和固定的带宽限制。商业客户有 14 天试用，当前 Standard 为 8 美元/用户/月；Personal 明确仅用于非商业用途，不能擅自作为公司的长期免费方案。[Funnel 文档](https://tailscale.com/docs/features/tailscale-funnel)、[当前价格与用途说明](https://tailscale.com/pricing)

## 只发布 web 入口及地址配置

项目没有 `PUBLIC_BASE_URL` 变量，公网地址由 `SITE_URL` 管理。每次实际 HTTPS 网址确定后，需要在相关服务统一设置当前公网 `SITE_URL` 并重启；API 的内部访问地址 `API_BASE_URL` 仍是 `http://127.0.0.1:3001`。[后端配置](F:/ChatGPT/work/energy-hot/packages/backend/src/config.ts)、[网页地址生成](F:/ChatGPT/work/energy-hot/apps/web/app/lib/seo.ts)

本机部署只将隧道指向 web 的 `127.0.0.1:3000`。web 已代理 `/api/*`、feed、OG 与媒体等 API 所属路径，后台页面也通过此入口访问。API、数据库、隧道本地管理界面继续仅在本机使用，不额外映射到公网。[web 服务器](F:/ChatGPT/work/energy-hot/apps/web/server.ts)、[路由归属](F:/ChatGPT/work/energy-hot/packages/contracts/src/http-policy.ts)

`SITE_URL` 同时影响员工登录 Origin 检查、Secure cookie、绝对链接、可选 OAuth 回调和 MCP 允许域。临时网址变化后，旧 Origin 配置可能导致浏览器登录 403，旧 Cookie 不跨域沿用，绝对链接也会过期；因此固定地址能减少运行维护步骤。[员工鉴权路由](F:/ChatGPT/work/energy-hot/apps/api/src/routes/energy-auth.ts)、[后台鉴权路由](F:/ChatGPT/work/energy-hot/apps/api/src/routes/admin-auth.ts)

`ENERGY_PRIVATE=true` 必须在 API/web 明确设置，不能因为用了隧道就假定内容是私有的。员工会话为 7 天，服务器保存 token 哈希，员工不能访问管理员功能；停用账号或退出会撤销访问。私有 API/SSR 强制 `private,no-store`，穿透或 CDN 不得改成共享缓存。[员工认证](F:/ChatGPT/work/energy-hot/packages/backend/src/energy/auth.ts)、[私有入口](F:/ChatGPT/work/energy-hot/apps/api/src/routes/energy-auth.ts)、[web 缓存策略](F:/ChatGPT/work/energy-hot/apps/web/server.ts)

管理员写操作已有 CSRF token；员工登录和退出检查浏览器提供的 Origin。Secure cookie 依据配置的 HTTPS `SITE_URL`，而非依赖请求的 `X-Forwarded-Proto`。web 的 `TRUST_PROXY=true` 读取最后一段转发 IP；API 会信任代理，因此部署时必须维持 loopback 入口和可信转发链，并验证访客 IP 不会被伪造或全部合并。公网 Host/转发 Host 要保持正确，特别是 MCP；不能用放开所有域名来绕过校验。[后台鉴权](F:/ChatGPT/work/energy-hot/apps/api/src/routes/admin-auth.ts)、[web 转发](F:/ChatGPT/work/energy-hot/apps/web/server.ts)、[API 初始化](F:/ChatGPT/work/energy-hot/apps/api/src/app.ts)

## 自启、定时检查及备份缺口

当前 worker 按来源间隔，每分钟调度到期来源；08:00 已有日报任务，但 08:00/16:00 两轮检查尚未实现。拟议实现应区分“开始检查”和“处理完成后刷新”，并记录最后成功时间；开机补检应去重，不把历史原文日期改成当天。关机期间没有运行机会，不能承诺准点更新。[调度代码](F:/ChatGPT/work/energy-hot/apps/worker/src/schedules.ts)、[来源调度](F:/ChatGPT/work/energy-hot/packages/backend/src/sources/collect.ts)

原有自动备份只有对象存储配置完整才登记北京时间 04:10 任务。备份包括数据库自定义格式 dump 与 uploads 包，使用 `pg_restore --list` 检查包结构，本地分别保留最近 3 份；daily/weekly/monthly 的远端保存期限依赖存储生命周期规则。[备份实现](F:/ChatGPT/work/energy-hot/packages/backend/src/operations/backup.ts)、[调度](F:/ChatGPT/work/energy-hot/apps/worker/src/schedules.ts)

Windows 路径不能直接假定自动备份可用：现有实现要求 PATH 中有 `pg_dump`/`pg_restore`，空包使用 `tar -T /dev/null` 的 POSIX 路径；需要适配、安排本机在线时可执行的备份/补跑策略，并实际恢复验证。现有文档未给出完整恢复演练记录。[备份实现](F:/ChatGPT/work/energy-hot/packages/backend/src/operations/backup.ts)

其他访问运维缺口：缺员工自助改密/重置页面，过期员工会话尚未在每日清理中删除。正式试用至少需要独立用户账户、管理员密码、停用与重置渠道，而不继续使用演示凭据。[员工开户脚本](F:/ChatGPT/work/energy-hot/scripts/energy-members.ts)、[认证](F:/ChatGPT/work/energy-hot/packages/backend/src/energy/auth.ts)、[每日清理](F:/ChatGPT/work/energy-hot/packages/backend/src/operations/retention.ts)

## 条款、隐私与数据边界

项目 [AGENTS.md](F:/ChatGPT/work/energy-hot/AGENTS.md) 明确要求使用者本人确认条款和隐私说明；现有模板仍称匿名使用、不需要登录，与 Energy Hot 私有员工站不一致，需要改写后提交用户确认，而不是以原模板直接上线。[使用规则模板](F:/ChatGPT/work/energy-hot/industry/pages/terms.md)、[隐私模板](F:/ChatGPT/work/energy-hot/industry/pages/privacy.md)

拟议改写需要覆盖：

1. 运营主体、版本、生效日期和联系方式；仅授权员工内部使用、导出与再分发边界，原文与报价条件为最终依据。
2. 员工账号/显示名、密码哈希、会话 cookie、账号停用；实际采用的访问日志、限流与反馈数据保存期限和删除联系渠道。
3. 最终选定隧道供应商及其流量/日志处理；不能把浏览器 HTTPS 等同于没有任何第三方处理。
4. 阿里云百炼 Flash/Plus 接收公开原文及提取上下文，站内保存模型结果/依据与调用成本记录；员工密码、密钥、内部问卷原始答卷不进入模型。供应商的数据留存或训练条款尚未在本次研究中核实，不作“绝不留存/绝不训练”的承诺。
5. 当前 `/terms`、`/privacy` 会被 web 私有门禁拦住，需提供登录前可阅读的告知入口；这不意味着匿名公开业务内容。

本文未保存密钥、密码或问卷正文，没有改变任何功能或运行配置。最新方向是免费临时隧道浏览器测试；下一步将新网址自动配置、自启、补检、备份、访问控制与告知页面纳入完整开发方案，等待用户最终确认。固定付费网址留作后续选择。
