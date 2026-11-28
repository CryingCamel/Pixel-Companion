# 像素伙伴 Pixel Companion

DeepSeek Harness 的客户端插件：七只像素伙伴住在输入框上沿，跟着打字、生成、代码复制和模型切换一起反应。

角色美术、像素姿势、物理与生态循环移植自 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 及 Codex Pixel Companion / Antigravity Pixel Companion 移植版本，本插件把同一套 `dual-mascot-rig.js` 引擎接到 DeepSeek Harness 的界面与状态上。

## 功能

**角色与物理**

Clawd 螃蟹、小紫猫、GPT 白龙、DeepSeek 蓝鲸，以及牛仔、墨镜、巫师三只迷你蟹。整数像素渲染（`keepTowerSilhouettes`）、棱镜塔（`prismTower`）、自由漫游（`freeRoam`）、跨塔跳跃、全员叠叠乐、活动与回默认布局休息的生态循环全部保留。

位移用按需启停的融合渲染：散步、跳跃、跨塔叠叠乐与拖拽都在 `requestAnimationFrame` 上按屏幕刷新率走，位移与抛物线用真实经过的毫秒计算；没有运动、打盹、窗口隐藏或系统要求减少动效时自动停掉高频循环。抗卡死判定按当前帧步长动态取阈值，60fps 下的小步长不会被误判成停走。

拖拽零滞后：主宠 3px、迷你蟹与摆件 2px 起手，指针移动时同步更新位置并做阻尼倾斜，中间不叠异步帧，起手时缓存舞台尺寸，配合 `will-change` 与 `backface-visibility` 走 GPU 合成。彩虹小紫猫拖动时洒像素星屑（生成限流 64ms、渲染限流 32ms），鼠标划过舞台以 400ms 防抖唤醒打盹的伙伴。像素帧本身仍按原版 `TICK = 100ms` 推进，眨眼、挥手、喷火与小剧场不会加速；拖拽期间阴影与淡蓝柔光滤镜保持显示。

出厂配置与 `config.default.json` 一致：全员登场（`quad-minis`）、左侧沙漏摆件、小紫猫彩虹常开，以及调好的站位与三组叠放（牛仔→蓝鲸、墨镜→小紫猫、巫师→Clawd）。

**右键菜单**

右键任意角色：登场开关、外观与造型、动作、角色特效、彩虹形态、特效样式、伙伴互动、登场伙伴、编辑默认布局、自定义设置。
右键摆件：摆件造型、伙伴互动、登场伙伴、编辑默认布局、自定义设置。

菜单挂在 `body` 上、采用独立语义令牌与三列网格，不受宿主主题的 `[role="menu"]` / `[role="menuitem"]` 全局样式影响，并随客户端亮/暗主题实时切换配色与选中态立体阴影。

**默认布局编辑**

点「编辑默认布局…」后在输入框上沿拖动伙伴与摆件，把角色拖到其他角色头顶即可叠放，顶部浮动栏保存或取消。

**自定义设置**

活动时长 0.5–30 分钟、休息时长 0.5–20 分钟、动作与特效间隔 0.5–10 秒、散步间隔 1–20 秒；七类互动权重与四种随机特效样式占比（0–100，实时换算百分比，0 为关闭）；四套预设（均衡默认 / 热闹活泼 / 安静陪伴 / 特效狂欢）、当前阶段与倒计时、「立即切换活动/休息」与「恢复默认」。

**与聊天框联动**

- 贴合主输入框上沿，窗口缩放、侧栏开合、切换会话、输入框多行增高都实时跟随；舞台本身 `pointer-events: none`，不挡聊天区滚动与点击，并留出 270px 垂直活动空间。
- 打字触发点头、问号歪头、感叹号惊讶；发送与斜杠命令触发对应小剧场；生成中进入流式状态（深度思考档位提高强度）；结束、≥15 秒长任务、报错各有收尾动作；复制代码、文件变更、点击与键盘操作会唤醒打盹的伙伴。
- 模型按钮上的 provider/model 变化会切换领队阵营（DeepSeek 蓝鲸默认领队），并触发交接动画。
- 斜杠命令菜单、模型选择面板、排队卡片、审批卡片出现时自动进入探头避让并禁用宠物点击。

**随客户端主题自适应**

右键菜单、顶部布局编辑栏与「自定义设置…」弹窗跟随 DSH 的亮/暗主题实时切换，不需要刷新：运行时用 `detectClientTheme()` 按「宿主亮暗类名或 `data-theme` 属性 → 主容器背景色 RGB 亮度 → 系统 `prefers-color-scheme`」三级判定，把结果写到 `html[data-pc-theme]`，样式表再由语义令牌换成对应配色（亮色浅白底深黑字，暗色深炭灰底浅白字，两者都保持纯黑/纯白的高对比选中态）；地面投影与淡蓝柔光也按同一结果取明暗参数。切主题由 `MutationObserver` 监听 `html`/`body` 的 `class`、`style`、`data-theme` 变化并即时重算。

## 安装

### 方式一：通过 npm / 插件市场安装（推荐）

- **DeepSeek Harness 桌面端**：打开「设置 → 插件 / 插件市场」，搜索 **`dsh-pixel-companion`** 点击安装并启用，刷新窗口（`Ctrl+R`）即可看到像素伙伴。
- **DeepSeek Harness Web 版**：一行命令安装：

```bash
dsh plugin --profile web add dsh-pixel-companion
```

### 方式二：从本地目录安装（离线或开发调试）

环境：DeepSeek Harness 桌面端（Windows），可选 Node.js 22 以上用于重新构建产物。

1. 把整个目录放到一个长期保留的位置（本地模式以 `link:` 方式引用该目录，移动或删除会让插件失效）。
2. 运行安装脚本做一次自检（会校验清单、重建并语法检查 `client.js`）：

```powershell
pwsh -File .\Install.ps1
```

   也可以直接用 Windows PowerShell：`powershell -ExecutionPolicy Bypass -File .\Install.ps1`。

3. 在 DeepSeek Harness 里打开「设置 → 插件」，选择「从本地目录安装」，指向本目录。启用后刷新窗口（`Ctrl+R`）即可生效。

安装完成后可以随时复核：

```powershell
pwsh -File .\Install.ps1 -Verify
```

## 卸载

在「设置 → 插件」中停用或移除「像素伙伴」即可，舞台、右键菜单、编辑栏、设置面板、注入样式与所有监听器会一并清理。

也可以先跑一遍脚本确认当前安装状态：

```powershell
pwsh -File .\Uninstall.ps1
```

配置保存在渲染进程的 localStorage（键名 `pixel-companion:config:v1`），只写这一条 JSON 记录；如需彻底清除，在应用开发者工具里执行 `localStorage.removeItem('pixel-companion:config:v1')`。

## 目录结构

```
client.js                      构建产物：引擎 + 运行时 + 样式 + 默认配置，注册给 __ModuleLoader__
index.js                       宿主侧入口（纯客户端插件，无服务）
cordis.patch.yml               插件插入补丁
locale/{zh,en}.json            插件列表里的标题、说明与详情页
runtime/companion-runtime.dsh.js   DeepSeek Harness 适配层
runtime/companion.css          舞台、菜单、编辑栏、设置面板样式
vendor/dual-mascot-rig.js      像素引擎（原样保留，GPL-3.0-only）
config.default.json            出厂默认配置
tools/build-client.mjs         把上述文件拼成 client.js
docs/DETAIL.md                 插件详情页
```

改完 `runtime/`、`vendor/`、`config.default.json` 或 `companion.css` 后重新生成产物：

```powershell
node tools/build-client.mjs
node --check client.js
```

重新构建不改变已安装插件的引用路径，刷新窗口即可生效。

## 已知限制

- 客户端插件只能拿到 `connection/reset`、`locale/change`、`slots/changed`、`theme/change` 四个事件，没有会话与流式事件，所以运行状态、错误、文件变更、斜杠菜单等全部通过页面上的语义化 `data-*` 标记观察：`[data-chat-running]`、`[data-streaming]`、`[data-error]`、`[data-changed-files]`、`[data-trigger-menu]`、`[data-queue-dock]`、`[data-approval-key]`、`[data-provider-id]`。
- 客户端插件没有向宿主写文件的接口，配置因此存在浏览器存储里，不写入 profile 目录。
- 折叠成 `peek` 时只做淡化与禁用点击，不改变宿主布局。

## 许可与致谢

GPL-3.0-only。角色美术、像素姿势、物理与生态联动源自 RMvdesi 的 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 与 Codex Pixel Companion / Antigravity Pixel Companion 移植版本；完整声明见 `LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`。

### 本移植版的修改记录

- 修改日期：2026-11-27（首个 DSH 适配版）、2026-11-28（主题自适应与合规署名补充）。
- 维护与移植者：CryingCamel（https://github.com/CryingCamel）。
- 60fps 动效与零滞后拖拽优化致谢：NandaNg314（https://github.com/NandaNg314）。
- 修改内容：把 Obsidian Prism 的伙伴引擎适配为 DeepSeek Harness 客户端插件（DOM 锚定到 `[data-composer-card]`、DSH 语义化选择器联动、localStorage 原子持久化替代 sidecar 桥）；新增 `detectClientTheme()` 与主题令牌实现菜单/编辑栏/设置弹窗的亮暗自适应。开源许可、修改记录与致谢只保留在本 README、`LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md` 中，界面（设置弹窗与右键菜单）不展示任何版权或致谢文字。上游 `vendor/dual-mascot-rig.js` 保持原样，仅在运行时补了打盹唤醒钩子。
- 上游版权原文、`LICENSE`（GPL-3.0-only）与 `NOTICE` 第 1–3 节均未改动；「Obsidian Prism」与「RMvdesi」仅用于署名，不代表本移植版获得原作者背书。
