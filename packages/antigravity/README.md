# Pixel Companion (Antigravity 插件)

独立衍生自 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 的 Google Antigravity 原生像素伙伴插件（属于 [CryingCamel/Pixel-Companion](https://github.com/CryingCamel/Pixel-Companion) 三端合集的一部分），在输入框上沿呈现完整 7 只角色与摆件，支持 60fps 融合引擎、亮/暗主题自适应菜单、可视化自定义设置面板、默认布局编辑与聊天框实时联动。

## 核心特性

- **完整形象与物理**：Clawd 螃蟹、小紫猫、GPT 白龙、DeepSeek 蓝鲸及三只迷你蟹（牛仔、墨镜、巫师），保留整数像素渲染、跨塔跳跃、全员叠叠乐、活动 75–100 秒后回默认布局休息 25–40 秒的生态循环。
- **完整右键菜单与逐只配置**：右键点击任意角色或摆件即可配置外观与造型（原版像素 / 柔光、待机造型）、动作（喂甜甜圈 / 喝咖啡 / 抛起来 / 各类待机动作与主题小剧场）、角色特效与特效样式、小紫猫彩虹形态、摆件造型（自动 / 仙人掌 / 小台灯 / 沙漏）、伙伴互动与登场名单。
- **默认布局编辑**：右键点击「编辑默认布局…」，可在输入框上沿自由拖动伙伴与摆件、叠放角色塔并保存布局。
- **自定义设置面板**：右键点击「自定义设置…」，可实时调节自由活动时长、默认布局休息时长、动作/特效切换间隔、散步间隔，以及 7 类互动与特效的触发概率权重和随机特效样式（原有/爱心/星芒/音符）的占比，并内置 4 套快捷预设与「立即切换活动/休息」按钮。
- **Antigravity 聊天框深度联动**：
  - 自动贴合主聊天输入框上沿（兼容主页与会话页，窗口缩放与侧栏变化自动跟随）。
  - 自动识别当前所选模型阵营（Claude / Gemini / GPT / DeepSeek 及 Orchestrator / High / XHigh 档位）并触发领队交接。
  - 实时联动打字点头/问号/感叹号、发送消息、`/plan` `/goal` `/boost` `/teamwork` `/swarm` `/browser` `/compact` `/schedule` `/grill-me` `/learn` 斜杠命令主题小剧场、流式生成/完成/长任务庆典/报错、代码复制与文件变更提示。
  - 当斜杠命令菜单、模型选择面板、排队消息卡片或决策接管卡片出现时自动进入 `peek` 探头避让并让出点击。
- **与 Obsidian Prism 无缝共存**：采用独立命名空间与独立 Sidecar 守护进程，零外部 npm 依赖。建议将 Obsidian Prism 设置中的内置宠物关闭。

## 安装方法（Windows）

环境要求：已安装 Google Antigravity 与 Node.js 22.12 或更新版本。

1. 将压缩包解压到任意文件夹。
2. 在解压后的文件夹内右键打开终端（PowerShell 7 或 Windows PowerShell），运行：

```powershell
pwsh -File .\Install.ps1
```

（若未安装 PowerShell 7，也可运行 `powershell -ExecutionPolicy Bypass -File .\Install.ps1`。）

3. 安装脚本会自动把插件部署到 `%USERPROFILE%\.gemini\config\plugins\pixel-companion`，并自动初始化默认布局配置到 `%USERPROFILE%\.gemini\config\pixel-companion.json`（再次运行脚本更新时会自动保留你自己的已有设置；如需恢复随包默认布局可附加 `-ResetConfig`）。
4. 若你已在使用 Obsidian Prism，Antigravity 调试端口已就绪，等待数秒（或在 Antigravity 插件管理页确认开启 **Pixel Companion**）即可在输入框上沿看到像素伙伴；若未使用 Obsidian Prism，请按安装脚本提示为 Antigravity 快捷方式追加 `--remote-debugging-port=0` 后重启一次 Antigravity。

### 手动安装（跨平台通用）

直接将整个插件目录（含 `plugin.json`、`assets/`、`runtime/`、`vendor/`、`sidecars/`、`config.default.json`）复制到 `~/.gemini/config/plugins/pixel-companion/` 即可。

## 卸载方法

- 在 Antigravity 插件管理页中禁用或卸载 **Pixel Companion**；或
- 在解压目录运行：

```powershell
pwsh -File .\Uninstall.ps1
```

（如需同时删除个人配置文件，附加 `-RemoveConfig` 参数。）

## 配置文件位置

- 插件配置保存在 `~/.gemini/config/pixel-companion.json`。

## 许可与致谢

本项目基于 **GPL-3.0-only** 许可发布（详见 `LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`），属于独立的第三方衍生作品，与 Google LLC 及 Obsidian Prism 原作者无官方隶属或背书关系。

- **核心美术与生态引擎上游**：角色像素画、姿势、物理与生态联动源自 [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) 及其 `THIRD_PARTY_NOTICES.md` 中列明的 MIT 上游项目（包括 `0DNANCY/agy-claude-style`、`wp3171216237/dsh-TUI` 等）。
- **60fps 动效与零滞后拖拽手感贡献致谢**：感谢 [NandaNg314](https://github.com/NandaNg314) 提供的按需 60fps 丝滑运动、零滞后跟手拖拽与平滑阻尼优化思路及改进。
- **修改记录**：2026-11-26 至 2026-11-28 完成 Antigravity 原生 Sidecar 插件适配、右键菜单与亮暗主题自适应、可视化自定义设置面板（周期与触发概率）以及 60fps 融合优化。
