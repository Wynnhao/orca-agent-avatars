# Agent Avatars for Orca

**15 seamless-loop animated APNG & static PNG avatars for mainstream AI agents** — **v1.2.0 Avatar Studio & Export Gallery** is a sleek, self-contained, 100% policy-compliant Orca plugin featuring live 60fps Canvas2D previews, **8 curated color themes**, read-only local Bot matching with deterministic distinct-color recommendations, and official **PNG / APNG export** via `window.orca.files.saveAs`.

> [!NOTE]
> **Why Export-Only Right Now? (Roadmap & Waiting for Official Orca API)**
>
> We originally built full end-to-end automation for this plugin — including **one-click Bot avatar apply**, **automatic animated APNG ↔ static PNG switching based on Bot working/idle state**, **auto-adaptation when switching a Bot's base agent**, and **automatic multi-Bot color differentiation** (see `v1.1.0` in commit history).
>
> During the Orca Community Plugin Directory review ([Issue #1](https://github.com/Wynnhao/orca-agent-avatars/issues/1)), those write/auto-apply features had to be removed because **Orca does not yet expose an official Host API or `orca bot` CLI subcommand for setting Bot avatars or subscribing to Bot live status**, and directory security policy prohibits calling Orca's internal `RuntimeClient` / private RPCs.
>
> To meet community security requirements, `v1.2.0` uses official `window.orca.files.saveAs` export for now. **As soon as Orca adds official Bot avatar & status APIs, we will bring back one-click apply and automatic working/idle animation switching right away!**

![Agent Avatars Cover](assets/cover.png)

## Features (v1.2.0)

- **15 Seamless-Loop 512×512 Avatars**: Live 60fps Canvas2D gallery where every animation satisfies `frame(t=0) === frame(t=1)` with zero ping-pong playback.
- **8 Curated Color Themes & Live Recoloring**: `Original`, `Emerald`, `Amber Gold`, `Coral Red`, `Ice Cyan`, `Sakura Rose`, `Neon Violet`, and `Electric Orange`. Switch swatches for an instant preview; exported APNGs and static PNGs apply exact `PLTE` palette remapping (preserving monochrome white-on-tinted-glow contrast and chromatic gradient depth) with IEEE CRC32 integrity and `≤ 620 KB` output.
- **Read-Only Local Bot Matching & Distinct Colors**: Displays your local Orca Bots with their current thumbnail and base agent badge, automatically recommends the matching Agent avatar (`MATCH` / `匹配`), and deterministically assigns distinct palettes across Bots sharing the same base agent.
- **Remember Per-Bot Picks**: Lock your preferred avatar or choose a custom color swatch for any Bot — saved strictly in Orca's official `orca.storage`.
- **Real Icon Size Preview**: Toggle **24px / 32px / 64px** live previews to verify crispness at actual Orca sidebar and chat sizes.
- **Official Export (`window.orca.files.saveAs`)**:
  - **Export Animated APNG**: Saves a 512×512, 24-frame seamless-loop APNG (`<bot-or-agent>-<theme>-animated.png`).
  - **Export Static PNG**: Saves a crisp Frame-0 512×512 PNG matching the selected theme (`<bot-or-agent>-<theme>-static.png`).
  - Upload the exported `.png` in **Orca Bot Settings**. Direct one-click apply will return once Orca exposes an official Bot avatar API.
- **Native Light & Dark Themes + Bilingual UI**: Syncs live with Orca's appearance and remembers your `中文 / EN`, preview mode, and size preferences in `orca.storage`.

## Local Filesystem Access

This plugin is designed for strict transparency and zero unintended side effects:

- **Read-only local Bot discovery**: Reads `~/.orca/bots/*/bot.json` and optional `~/.orca/bots/*/avatar.png` using read-only filesystem calls (`existsSync`, `readdirSync`, `readFileSync`) strictly to display your current Bots' thumbnails and compute matching avatar and distinct-color recommendations.
- **Zero writes outside `orca.storage`**: Never creates, modifies, or deletes any file or directory under `~/.orca/` (no backup folders, no cache folders, no writes to `avatar.png` or `bot.json`).
- **Official plugin storage only**: All UI preferences (`lang`, `previewSize`, `mode`) and per-Bot choices (locked avatar, color theme override) are stored strictly in Orca's `orca.storage` (`storage:own`).
- **Zero subprocesses, zero private RPCs, zero network calls**: Does not spawn child processes, does not import internal Orca runtime modules, does not call undocumented host RPCs, and makes zero external network requests.

## Included 15 AI Agent Avatars

1. **Claude Code** (`claude`) — Terracotta Clawd pixel mascot with idle hop, blink & sparkles
2. **Codex / OpenAI** (`codex`) — 6-petal interwoven blossom, exact 60° seamless rotation
3. **Kimi** (`kimi`) — Luminous crescent moon, 4-point star & depth-occluded comet ring
4. **Gemini** (`gemini`) — Iconic 4-point sparkle with rotating aura & 4 orbiting satellites
5. **DeepSeek** (`deepseek`) — Friendly blue whale swimming with wagging tail, spout & bubbles
6. **Grok** (`grok`) — xAI black-hole slash mark with continuous orbital comet arc & sheen
7. **Cursor** (`cursor`) — Isometric titanium hexagon cube with white cursor wedge & neon trace
8. **MiniMax** (`minimax`) — 7 rounded wave bars in M-envelope with traveling acoustic wave
9. **Trae** (`trae`) — Crimson geek bot head with dark visor, glowing eyes & radar pulse
10. **GitHub Copilot** (`copilot`) — Indigo/cyan pilot helmet with visor scan sweep & blink
11. **Qwen** (`qwen`) — Violet-indigo faceted 6-point prism rotating seamlessly by 60°
12. **ZCode / GLM** (`zcode`) — Cobalt-cyan geometric `Z` crystal badge with tracing energy pulse
13. **Qoder** (`qoder`) — Purple-violet neon quantum ring `Q` with orbiting cyan orb
14. **CodeBuddy** (`codebuddy`) — Teal-emerald friendly coding buddy emblem with cheerful blink
15. **Orca** (`orca`) — Crisp black-and-white playful Orca whale over deep ocean gradient

## Screenshots

| Dark Theme | Light Theme |
| --- | --- |
| ![Dark Theme](assets/screenshot-dark.png) | ![Light Theme](assets/screenshot-light.png) |

## Local Development & Verification

```bash
orca plugin validate .
orca plugin test .
orca plugin check .
orca plugin dev load . --approve
orca plugin open agent-avatars
```

---

## 中文简介

**Agent Avatars v1.2.0** 是一款轻量、零外部依赖、**100% 符合 Orca 官方社区插件规范**的头像工坊与导出画廊插件，内置 **15 款主流 AI Agent 无缝循环 512×512 动态 APNG / 静态 PNG 头像**。

> [!NOTE]
> **为什么当前市场版暂仅支持导出、不能一键/自动换头像？**
>
> 本项目其实已经完整实现过 **一键应用到 Bot、工作动态 APNG ↔ 空闲静态 PNG 自动切换、更换基座模型自动换头像、同基座多 Bot 自动分配不同配色** 等全自动体验（可参考仓库历史 `v1.1.0`）。
>
> 但在 Orca 官方社区插件市场审核（[Issue #1](https://github.com/Wynnhao/orca-agent-avatars/issues/1)）中，由于 **Orca 目前尚未开放设置 Bot 头像与订阅 Bot 运行状态的公开 Host API 或 `orca bot` CLI 子命令**，且社区市场安全规范明确禁止插件加载内部 `RuntimeClient` 或调用私有写操作 RPC，因此上架版本 `v1.2.0` 暂时只能收敛为「只读智能推荐 + 官方文件导出」。
>
> **待 Orca 官方开放正式的 Bot 头像与状态公开接口后，我们将第一时间恢复一键应用与状态动静自动切换！**

### v1.2.0 核心特性

- **15 款 60fps 实时预览头像**：纯数学周期循环，满足 `frame(t=0) === frame(t=1)`，无往返抖动。
- **8 套精选配色主题 & 实时换色**：支持原版品牌色 / 翡翠绿 / 琥珀金 / 珊瑚红 / 冰海青 / 樱花粉 / 霓虹紫 / 电光橙。导出时直接重写索引 `PLTE` 调色板并重算 IEEE CRC32，保持高对比度与渐变层次（`≤ 620 KB`）。
- **只读本地 Bot 匹配与同基座多色推荐**：自动读取本地 Bot 基座并高亮推荐形象（`匹配`），同一基座下多个 Bot 按确定性顺序推荐不同配色主题，并支持在 `orca.storage` 中**锁定推荐**或自定义色板。
- **24px / 32px / 64px 真实尺寸预览**：即时查看头像在 Orca 侧边栏与聊天界面的清晰度。
- **官方文件导出（`window.orca.files.saveAs`）**：一键导出 **512×512 动态 APNG**（24 帧无缝循环）或 **静态 PNG**（与动态首帧色彩一致），保存后在 Orca Bot 设置中上传即可应用；待官方开放 Bot 头像 API 后将恢复一键应用。

### 本地文件系统访问

本插件坚持最小权限与完全透明原则：

- **仅只读本地 Bot 信息**：仅使用 `existsSync`、`readdirSync`、`readFileSync` 只读访问 `~/.orca/bots/*/bot.json` 与 `~/.orca/bots/*/avatar.png`，仅用于展示当前 Bot 缩略图与生成匹配形象及多色推荐。
- **零磁盘写入**：绝不在 `~/.orca/` 下创建、修改或删除任何文件或目录（无备份目录、无缓存目录、绝不改写 `avatar.png` 或 `bot.json`）。
- **仅使用 `orca.storage`**：所有界面偏好（语言、尺寸、模式）及单 Bot 锁定/配色偏好均严格保存在官方 `orca.storage`（`storage:own`）中。
- **零子进程、零私有 RPC、零网络请求**：不启动任何子进程，不加载任何 Orca 内部运行时模块，不调用未公开宿主 RPC，也不发起任何外部网络请求。

## Trademark Disclaimer / 商标声明

Unofficial community avatar pack. All agent names and brand marks belong to their respective owners.

本插件为非官方社区头像包，所涉及的所有 Agent 名称与品牌标识均归其各自所有者所有。

## License

MIT © 2026 Wynnhao
