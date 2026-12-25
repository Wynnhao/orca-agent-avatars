# Agent Avatars for Orca

**15 seamless-loop animated APNG & static PNG avatars for mainstream AI agents**, built as a lightweight, zero-dependency Orca plugin with one-click Bot apply, automatic backup/restore, real-size preview (`24px` / `32px` / `64px`), and bilingual **EN / 中文** UI.

![Agent Avatars Cover](assets/cover.png)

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

## Features

- **Zero Runtime Dependencies**: Pure Node.js APNG encoder (`IHDR` indexed + `PLTE` + `tRNS` + `acTL` + `fcTL` delta + `IDAT`/`fdAT` deflate level 9 + `IEND`), auto-fitting every APNG under **620 KB**.
- **True Periodic Seamless Loops**: Every animation satisfies `frame(t=0) === frame(t=1)` with zero ping-pong playback.
- **One-Click Apply + Auto Backup & Restore**: Backs up your Bot's previous `avatar.png` and `bot.json` `avatar` value to `~/.orca/agent-avatars-backups/<botKey>/` before every apply.
- **Export PNG / APNG**: Save any avatar locally as a 512×512 static PNG or 24-frame seamless APNG.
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

**Agent Avatars** 是一款轻量、零外部依赖的 Orca 插件，内置 **15 款主流 AI Agent 无缝循环动态 APNG / 静态 PNG 头像**（512×512，纯数学周期循环无往返抖动）。支持：

- 60fps 实时预览与 **24px / 32px / 64px** 真实侧栏尺寸对比
- 自动识别本地 Orca Bot，并高亮匹配其当前 Agent 类型
- **一键应用到 Bot**（自动备份旧头像至 `~/.orca/agent-avatars-backups/`，随时一键还原）
- 纯 Node.js 零依赖 APNG 编码器（自动控制在 620KB 以内）
- 支持导出 512×512 静态 PNG / 动态 APNG 文件
- 原生适配 Orca **深色 / 浅色**主题与 **中文 / EN** 双语切换

## Trademark Disclaimer / 商标声明

Unofficial community avatar pack. All agent names and brand marks belong to their respective owners.

本插件为非官方社区头像包，所涉及的所有 Agent 名称与品牌标识均归其各自所有者所有。

## License

MIT © 2026 Wynnhao
