# Agent Avatars for Orca

**15 seamless-loop animated APNG & static PNG avatars for mainstream AI agents** — now with **v1.1.0 Smart Auto-Sync**: automatic working/idle motion switching, base-model avatar adaptation, and distinct 8-color variants for multiple Bots sharing the same base agent.

![Agent Avatars Cover](assets/cover.png)

## What's New in v1.1.0 — Smart Auto-Sync

All 3 auto-sync switches default to **OFF** on fresh install so your existing Bot avatars are never overwritten unexpectedly. Turn them on from the sidebar panel whenever you're ready:

1. **Motion on Work (`autoStateMotion`)**: Automatically switches a Bot to its **animated APNG** when it is replying or running workers (`live === 'replying'` or active `running` tasks in `bots.chatTree`), and switches back to a pixel-identical **static PNG** (Frame 0) after a short idle debounce (`3.5s`).
2. **Auto Base Model (`autoModelAvatar`)**: Continuously tracks each Bot's base agent (`antigravity`/`gemini` → Gemini, `codex` → Codex, `kimi` → Kimi, `claude`/`claude-agent-teams` → Claude, `grok` → Grok, `cursor` → Cursor, `minimax-code` → MiniMax, `trae` → Trae, `copilot` → Copilot, `qwen-code` → Qwen, `zcode` → ZCode, `qoder`/`qoder-cn` → Qoder, `codebuddy` → CodeBuddy, `dsh`/`reasonix` → DeepSeek, fallback → Orca) and updates its avatar whenever you switch agents in Orca settings.
3. **Distinct Multi-Bot Colors (`autoVariantColors`)**: When multiple Bots share the same base agent, deterministically assigns each Bot a distinct color palette from **8 curated themes** (`Original`, `Emerald`, `Amber Gold`, `Coral Red`, `Ice Cyan`, `Sakura Rose`, `Neon Violet`, `Electric Orange`) — stable across restarts.
4. **Per-Bot Controls**: Lock a specific Bot's avatar (`Lock Avatar`), exempt it from auto-sync (`Exempt`), or pick any of the 8 color swatches manually right from the panel.
5. **Instant Zero-Decompression Recolor & Local Cache**: Master 512×512 APNGs are progressively cached under `~/.orca/agent-avatars-cache/v1/`. Recoloring edits only the indexed `PLTE` chunk with exact IEEE CRC32 (<2ms), and static Frame 0 extraction drops animation chunks (<0.5ms) with zero visual jump.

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

## Core Features

- **Zero Runtime Dependencies**: Pure Node.js APNG encoder, instant `PLTE` recolorer, and Frame 0 static extractor (`<620 KB` per APNG).
- **True Periodic Seamless Loops**: Every animation satisfies `frame(t=0) === frame(t=1)` with zero ping-pong playback.
- **One-Click Apply + Auto Backup & Restore**: Backs up your Bot's previous `avatar.png` and `bot.json` `avatar` value to `~/.orca/agent-avatars-backups/<botKey>/` before every apply or first auto-sync write.
- **Export PNG / APNG**: Save any avatar (with optional color theme) as a 512×512 static PNG or 24-frame seamless APNG.
- **Native Orca Light & Dark Themes**: Syncs live with Orca's appearance and remembers your `中文 / EN`, mode, and preview size preferences.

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

**Agent Avatars** 是一款轻量、零外部依赖的 Orca 插件，内置 **15 款主流 AI Agent 无缝循环动态 APNG / 静态 PNG 头像**（512×512，纯数学周期循环无往返抖动）。

### v1.1.0 智能联动亮点（默认全部关闭，按需开启）

- **状态动静联动**：Bot 回复中或有后台 Worker 运行时自动切换为**动态 APNG**，持续空闲 `3.5s` 后自动切回像素完全一致的**静态 PNG**（Frame 0，零跳变）。
- **基座自动适配**：持续监听各 Bot 的基座 Agent，切换基座后自动更新为对应品牌形象。
- **同基座多色区分**：同一基座下多个 Bot 自动按确定性顺序分配 **8 套精选色板**（原版 / 翡翠绿 / 琥珀金 / 珊瑚红 / 冰海青 / 樱花粉 / 霓虹紫 / 电光橙），重启后配色依旧稳定。
- **单 Bot 精细控制**：支持**锁定形象**（保留自定义形象同时享受动静切换）、**排除自动**及手动指定 8 色板。
- **毫秒级零解压换色 + 母版缓存**：15 款母版 APNG 后台渐进缓存至 `~/.orca/agent-avatars-cache/v1/`，仅重写 `PLTE` 调色板与 CRC32（<2ms），零外部依赖。

## Trademark Disclaimer / 商标声明

Unofficial community avatar pack. All agent names and brand marks belong to their respective owners.

本插件为非官方社区头像包，所涉及的所有 Agent 名称与品牌标识均归其各自所有者所有。

## License

MIT © 2026 Wynnhao
