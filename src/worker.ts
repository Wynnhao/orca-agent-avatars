import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { ALL_AVATAR_IDS, type AvatarId } from './agent-map.ts'
import { decodePngToRgba, encodeStaticPng } from './apng-encoder.ts'
import { COLOR_THEMES, isValidThemeId, type ColorThemeId } from './apng-recolor.ts'
import {
  computeBotRecommendations,
  isValidAvatarId,
  normalizeBotPrefs,
  type BotBaseRecord,
  type BotPreference,
  type BotPreferenceMap
} from './recommendations.ts'

const PREFS_KEY = 'agent-avatars:prefs'
const BOT_PREFS_KEY = 'agent-avatars:bot-prefs'
const FRAME_COUNT = 24
const TARGET_MAX_BYTES = 620 * 1024

export type UserPrefs = {
  lang: 'zh' | 'en'
  previewSize: 24 | 32 | 64
  mode: 'animated' | 'static'
}

export type DiscoveredBotInfo = {
  key: string
  id: string | null
  name: string
  agent: string
  avatar: string | null
  avatarDataUrl: string | null
  mappedAvatarId: AvatarId
  recommendedAvatarId: AvatarId
  recommendedThemeId: ColorThemeId
  assignedThemeId: ColorThemeId
  slotIndex: number
  groupSize: number
  lockedAvatar: boolean
  manualThemeId: ColorThemeId | 'auto'
}

const DEFAULT_PREFS: UserPrefs = {
  lang: 'zh',
  previewSize: 32,
  mode: 'animated'
}

export function getOrcaHome(): string {
  return process.env.ORCA_HOME?.trim() || join(homedir(), '.orca')
}

export function isSafeBotKey(key: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(key) && !key.includes('..')
}

export function buildThumbnailDataUrlFromBuffer(bytes: Buffer, size = 48): string | null {
  try {
    const decoded = decodePngToRgba(bytes)
    const out = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      const sy = Math.min(decoded.height - 1, Math.floor(((y + 0.5) * decoded.height) / size))
      for (let x = 0; x < size; x++) {
        const sx = Math.min(decoded.width - 1, Math.floor(((x + 0.5) * decoded.width) / size))
        const srcIdx = (sy * decoded.width + sx) * 4
        const dstIdx = (y * size + x) * 4
        out[dstIdx] = decoded.rgba[srcIdx]
        out[dstIdx + 1] = decoded.rgba[srcIdx + 1]
        out[dstIdx + 2] = decoded.rgba[srcIdx + 2]
        out[dstIdx + 3] = decoded.rgba[srcIdx + 3]
      }
    }
    const thumbPng = encodeStaticPng(out, size, size)
    return `data:image/png;base64,${thumbPng.toString('base64')}`
  } catch {
    return null
  }
}

export function buildThumbnailDataUrl(pngPath: string, size = 48): string | null {
  try {
    return buildThumbnailDataUrlFromBuffer(readFileSync(pngPath), size)
  } catch {
    return null
  }
}

/**
 * Read-only local Orca Bot discovery.
 * Reads only ~/.orca/bots/<key>/bot.json and optional avatar.png to display
 * current Bot thumbnails and recommend matching avatars + distinct 8-color themes.
 * Never writes, creates, modifies, or deletes any files on disk.
 */
export function discoverBotsReadOnly(
  opts: { botsRoot?: string; botPrefs?: BotPreferenceMap; lightweight?: boolean } = {}
): DiscoveredBotInfo[] {
  const botsRoot = opts.botsRoot ?? join(getOrcaHome(), 'bots')
  if (!existsSync(botsRoot)) return []

  const rawRecords: Array<BotBaseRecord & { avatar: string | null; avatarDataUrl: string | null }> = []
  const entries = readdirSync(botsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    if (!isSafeBotKey(entry.name)) continue
    const dir = join(botsRoot, entry.name)
    const metaPath = join(dir, 'bot.json')
    if (!existsSync(metaPath)) continue
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as Record<string, unknown>
      const id = typeof meta.id === 'string' && meta.id.trim() ? meta.id.trim() : null
      const name = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : entry.name
      const agent = typeof meta.agent === 'string' && meta.agent.trim() ? meta.agent.trim() : 'orca'
      const avatar = typeof meta.avatar === 'string' ? meta.avatar : null

      let avatarDataUrl: string | null = null
      const avatarPngPath = join(dir, 'avatar.png')
      if (existsSync(avatarPngPath)) {
        if (opts.lightweight === false) {
          avatarDataUrl = `data:image/png;base64,${readFileSync(avatarPngPath).toString('base64')}`
        } else {
          avatarDataUrl = buildThumbnailDataUrl(avatarPngPath, 48)
        }
      }

      rawRecords.push({ key: entry.name, id, name, agent, avatar, avatarDataUrl })
    } catch {
      continue
    }
  }

  const recommendations = computeBotRecommendations(rawRecords, opts.botPrefs ?? {})
  return rawRecords.map((rec) => {
    const recInfo = recommendations.get(rec.key)!
    return {
      key: rec.key,
      id: rec.id,
      name: rec.name,
      agent: rec.agent,
      avatar: rec.avatar,
      avatarDataUrl: rec.avatarDataUrl,
      mappedAvatarId: recInfo.mappedAvatarId,
      recommendedAvatarId: recInfo.recommendedAvatarId,
      recommendedThemeId: recInfo.recommendedThemeId,
      assignedThemeId: recInfo.assignedThemeId,
      slotIndex: recInfo.slotIndex,
      groupSize: recInfo.groupSize,
      lockedAvatar: recInfo.lockedAvatar,
      manualThemeId: recInfo.manualThemeId
    }
  })
}

export function deactivate() {
  // No background timers, subprocesses, or handles to tear down.
}

export default function activate(orca: OrcaWorkerApi) {
  orca.log('Agent Avatars v1.2.0 worker activated (read-only discovery + orca.storage)')

  async function readPrefs(): Promise<UserPrefs> {
    try {
      const saved = (await orca.storage.get(PREFS_KEY)) as Partial<UserPrefs> | undefined
      return {
        lang: saved?.lang === 'en' ? 'en' : 'zh',
        previewSize: saved?.previewSize === 24 || saved?.previewSize === 64 ? saved.previewSize : 32,
        mode: saved?.mode === 'static' ? 'static' : 'animated'
      }
    } catch {
      return { ...DEFAULT_PREFS }
    }
  }

  async function readBotPrefs(): Promise<BotPreferenceMap> {
    try {
      return normalizeBotPrefs(await orca.storage.get(BOT_PREFS_KEY))
    } catch {
      return {}
    }
  }

  orca.commands.register('panel.open', () => {
    return 'Agent Avatars Studio is ready in the sidebar.'
  })

  orca.panels.handle('avatars.init', async () => {
    const [prefs, botPrefs] = await Promise.all([readPrefs(), readBotPrefs()])
    const bots = discoverBotsReadOnly({ botPrefs, lightweight: true })
    return {
      bots,
      prefs,
      botPrefs,
      frameCount: FRAME_COUNT,
      maxBytes: TARGET_MAX_BYTES,
      totalAvatars: ALL_AVATAR_IDS.length,
      colorThemes: COLOR_THEMES
    }
  })

  orca.panels.handle('avatars.savePreference', async (input) => {
    const raw = (input ?? {}) as Partial<UserPrefs>
    const current = await readPrefs()
    const next: UserPrefs = {
      lang: raw.lang === 'en' || raw.lang === 'zh' ? raw.lang : current.lang,
      previewSize: raw.previewSize === 24 || raw.previewSize === 32 || raw.previewSize === 64 ? raw.previewSize : current.previewSize,
      mode: raw.mode === 'static' || raw.mode === 'animated' ? raw.mode : current.mode
    }
    await orca.storage.set(PREFS_KEY, next)
    return { ok: true, prefs: next }
  })

  orca.panels.handle('avatars.setBotPreference', async (input) => {
    const raw = (input ?? {}) as { botKey?: string; preference?: Partial<BotPreference> }
    const botKey = typeof raw.botKey === 'string' ? raw.botKey.trim() : ''
    if (!isSafeBotKey(botKey)) throw new Error('Invalid botKey')

    const botPrefs = await readBotPrefs()
    const existing: BotPreference = { ...(botPrefs[botKey] ?? {}) }
    const patch = raw.preference ?? {}

    if (patch.lockedAvatar === false) {
      delete existing.lockedAvatar
      delete existing.avatarId
    } else if (patch.lockedAvatar === true) {
      existing.lockedAvatar = true
      if (isValidAvatarId(patch.avatarId)) existing.avatarId = patch.avatarId
    } else if (patch.avatarId !== undefined) {
      if (isValidAvatarId(patch.avatarId)) existing.avatarId = patch.avatarId
    }

    if (patch.themeId === 'auto') {
      delete existing.themeId
    } else if (isValidThemeId(patch.themeId)) {
      existing.themeId = patch.themeId
    }

    if (existing.avatarId !== undefined || existing.lockedAvatar || existing.themeId !== undefined) {
      botPrefs[botKey] = existing
    } else {
      delete botPrefs[botKey]
    }

    await orca.storage.set(BOT_PREFS_KEY, botPrefs)
    const bots = discoverBotsReadOnly({ botPrefs, lightweight: true })
    return { ok: true, botPrefs, bots }
  })

  orca.panels.handle('avatars.resetBotPreference', async (input) => {
    const raw = (input ?? {}) as { botKey?: string }
    const botKey = typeof raw.botKey === 'string' ? raw.botKey.trim() : ''
    if (!isSafeBotKey(botKey)) throw new Error('Invalid botKey')

    const botPrefs = await readBotPrefs()
    delete botPrefs[botKey]
    await orca.storage.set(BOT_PREFS_KEY, botPrefs)
    const bots = discoverBotsReadOnly({ botPrefs, lightweight: true })
    return { ok: true, botPrefs, bots }
  })

  orca.panels.handle('avatars.log', async (input) => {
    const raw = (input ?? {}) as { level?: string; message?: string }
    const level = raw.level === 'error' ? 'ERROR' : raw.level === 'warn' ? 'WARN' : 'INFO'
    const message = typeof raw.message === 'string' ? raw.message.slice(0, 500) : ''
    if (message) orca.log(`[panel:${level}] ${message}`)
    return { ok: true }
  })
}
