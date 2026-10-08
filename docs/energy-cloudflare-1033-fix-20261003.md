# Energy Hot 1033故障修复报告

日期：2026-10-03，北京时间。

当前入口：[Energy Hot](https://checklist-execute-insulation-derek.trycloudflare.com/)。此前网址已失效。

## 原因与证据

用户手机截图于10:10显示Cloudflare Error 1033。复现检查中，公网返回HTTP 530且正文含1033；本机3000端口拒绝连接，网页、API、更新及隧道进程均已退出，状态心跳停在10:08:43。电脑本次开机时间仍为09:50，故障期间没有再次重启。

原启动方式通过执行会话直接创建后台进程。执行环境的Windows进程组设置了KILL_ON_JOB_CLOSE，标志值10240；会话结束后，控制程序及其子服务会被一起清理。此前“当时可访问”的验收没有验证这项持续运行条件。

1033表示Cloudflare找不到可用的cloudflared连接，与本轮本机隧道进程退出的证据一致。[Cloudflare故障说明](https://developers.cloudflare.com/tunnel/troubleshooting/)。

## 完成的修复

1. 外网启动脚本改用Windows原生WMI进程创建方式，直接启动独立的Node控制程序，隐藏窗口。没有设置计划任务、开机自启动或系统服务。
2. 验证控制程序父进程为WmiPrvSE.exe，网页、API、更新和隧道的父进程为该独立控制程序；重复启动保留同一个控制程序和网址。
3. 修复旧PID被其他程序复用时误判“控制程序仍存活”的问题：核对实际Node进程及本项目运行脚本；状态命令将已退出的控制程序显示为offline，不再展示过期网址。
4. 数据库继续使用原数据目录和本机15439端口。异常结束后的实际恢复耗时约74秒，超过原60秒启动等待；改为180秒等待。数据库恢复完成，没有删除PID文件、重建数据或改变系统端口预留设置。
5. 更新当前入口、部署报告及公网和手机尺寸截图。

微软文档说明，WMI创建的子进程不继承调用者的进程组。[Windows进程组说明](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects)。Node/libuv会为自身及其子进程创建另外的进程组，所以仅凭“进程属于某个job”不能判断它依赖执行会话；本轮采用启动来源及实际进程归属验收。[libuv Windows实现](https://github.com/libuv/libuv/blob/v1.x/src/win/process.c)。

## 验收

- 同一本机和公网首页复现检查恢复为HTTP 200，正文为正常首页，不含1033。
- 匿名专项30项及全站出口34项通过；后台及采集写入仍受认证保护。
- 检查期间新增付费模型回执0条。
- 后端493项：488通过、5跳过、0失败；使用全新隔离测试库。
- 类型检查、生产构建及31项前端测试通过。
- 进程编号复用的2项回归测试通过，原判断方式会失败。
- 当前公网首页、价格页在浏览器中打开；390像素视口没有横向溢出。
- 用户已对本轮新网址完成手机复测，确认：“首页和价格参考都恢复了”。
- 服务持续运行约10分钟后再次验收，控制程序及全部子服务仍存活，心跳正常，公网首页HTTP 200。

进程归属验收命令：

`powershell.exe -NoProfile -File scripts/energy-local-independent-check.ps1`

HTTP与公开出口验收命令：

`node --env-file=.env.preview scripts/energy-public-smoke.ts https://checklist-execute-insulation-derek.trycloudflare.com`

## 使用

打开新网址即可，无需读者登录。电脑必须保持开机、联网并运行服务。电脑重启后双击交付目录中的“EnergyHot_启动外网.cmd”，从“EnergyHot_当前访问入口.md”获取新地址。

本轮修复了执行会话结束导致的退出。Quick Tunnel仍是测试方案，停止或重建隧道会更换地址，无法承诺持续可用。[Cloudflare Quick Tunnel说明](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)。
