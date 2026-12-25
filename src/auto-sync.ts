import { mapAgentToAvatar } from './agent-map.ts'
import { COLOR_THEMES, type ColorThemeId, extractStaticPngFromApng, isValidThemeId, recolorIndexedPng } from './apng-recolor.ts'

export const AUTO_SYNC_CONFIG_KEY = 'autoSyncConfig'
export const AUTO_SYNC_APPLIED_KEY = 'autoSyncApplied'

export type PerBotOverride = {
  avatarId?: string
  lockedAvatar?: boolean
  themeId?: ColorThemeId | 'auto'
  exempt?: boolean
  lastMode?: 'animated' | 'static'
}

export type AutoSyncConfig = {
  autoStateMotion: boolean
  autoModelAvatar: boolean
  autoVariantColors: boolean
  idleDebounceMs: number
  pollIntervalMs: number
  perBot: Record<string, PerBotOverride>
}

export const DEFAULT_AUTO_SYNC_CONFIG: AutoSyncConfig = {
  autoStateMotion: false,
  autoModelAvatar: false,
  autoVariantColors: false,
  idleDebounceMs: 3500,
  pollIntervalMs: 2000,
  perBot: {}
}

export type RuntimeBotRecord = {
  id: string
  name: string
  folder: string
  agent: string
  avatar?: string | null
  paused?: boolean
}

export type RuntimeChatRecord = {
  closed?: boolean
  live?: string
  runningTotal?: number
  running?: unknown[]
}

export type BotComputedState = {
  botId: string
  botKey: string
  name: string
  agent: string
  mappedAvatarId: string
  desiredAvatarId: string
  assignedThemeId: ColorThemeId
  isWorking: boolean
  effectiveMode: 'animated' | 'static'
  signature: string
  exempt: boolean
  lockedAvatar: boolean
  manualThemeId: ColorThemeId | 'auto'
  slotIndex: number
}

export type AutoSyncDeps = {
  callRuntime: (method: string, params: Record<string, unknown>) => Promise<unknown>
  storageGet: (key: string) => Promise<unknown>
  storageSet: (key: string, value: unknown) => Promise<void>
  postPanel: (event: string, payload: unknown) => void
  updateStatusBar: (text: string, tone: 'neutral' | 'accent', tooltip: string) => void
  log: (msg: string) => void
  hasMaster: (avatarId: string) => boolean
  readMaster: (avatarId: string) => Buffer | null
  saveBackup: (botKey: string, botId: string, avatarId: string, mode: 'animated' | 'static') => void
  now?: () => number
  maxConcurrency?: number
}

export function normalizeConfig(raw: unknown): AutoSyncConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<AutoSyncConfig>
  const perBot: Record<string, PerBotOverride> = {}
  if (src.perBot && typeof src.perBot === 'object') {
    for (const [k, v] of Object.entries(src.perBot)) {
      if (!v || typeof v !== 'object') continue
      const ov = v as PerBotOverride
      perBot[k] = {
        avatarId: typeof ov.avatarId === 'string' && ov.avatarId.trim() ? ov.avatarId.trim() : undefined,
        lockedAvatar: ov.lockedAvatar === true,
        themeId: ov.themeId === 'auto' || isValidThemeId(ov.themeId) ? ov.themeId : undefined,
        exempt: ov.exempt === true,
        lastMode: ov.lastMode === 'static' || ov.lastMode === 'animated' ? ov.lastMode : undefined
      }
    }
  }
  return {
    autoStateMotion: src.autoStateMotion === true,
    autoModelAvatar: src.autoModelAvatar === true,
    autoVariantColors: src.autoVariantColors === true,
    idleDebounceMs:
      typeof src.idleDebounceMs === 'number' && src.idleDebounceMs >= 0 && src.idleDebounceMs <= 60000
        ? Math.round(src.idleDebounceMs)
        : DEFAULT_AUTO_SYNC_CONFIG.idleDebounceMs,
    pollIntervalMs:
      typeof src.pollIntervalMs === 'number' && src.pollIntervalMs >= 500 && src.pollIntervalMs <= 60000
        ? Math.round(src.pollIntervalMs)
        : DEFAULT_AUTO_SYNC_CONFIG.pollIntervalMs,
    perBot
  }
}

export function isAnyAutoFeatureEnabled(cfg: AutoSyncConfig): boolean {
  return cfg.autoStateMotion || cfg.autoModelAvatar || cfg.autoVariantColors
}

/** Unwrap Orca RuntimeClient response envelope `{ ok, result }` or raw payload. */
export function unwrapBotsList(resp: unknown): RuntimeBotRecord[] {
  const r = resp as { bots?: unknown[]; result?: { bots?: unknown[] } } | unknown[] | null | undefined
  const arr = Array.isArray(r) ? r : Array.isArray(r?.result?.bots) ? r.result.bots : Array.isArray(r?.bots) ? r.bots : []
  const out: RuntimeBotRecord[] = []
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    if (!id) continue
    const folder = typeof rec.folder === 'string' && rec.folder.trim() ? rec.folder.trim() : id
    out.push({
      id,
      name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : folder,
      folder,
      agent: typeof rec.agent === 'string' && rec.agent.trim() ? rec.agent.trim() : 'orca',
      avatar: typeof rec.avatar === 'string' ? rec.avatar : null,
      paused: rec.paused === true
    })
  }
  return out
}

export function unwrapChatTree(resp: unknown): RuntimeChatRecord[] {
  const r = resp as { chats?: unknown[]; result?: { chats?: unknown[] } } | null | undefined
  const arr = Array.isArray(r?.result?.chats) ? r.result.chats : Array.isArray(r?.chats) ? r.chats : []
  return arr.filter((c): c is RuntimeChatRecord => Boolean(c && typeof c === 'object'))
}

export function isChatWorking(chat: RuntimeChatRecord): boolean {
  if (chat.closed === true) return false
  if (chat.live === 'replying') return true
  if (typeof chat.runningTotal === 'number' && chat.runningTotal > 0) return true
  if (Array.isArray(chat.running) && chat.running.length > 0) return true
  return false
}

export function isBotWorkingFromChats(chats: RuntimeChatRecord[]): boolean {
  return chats.some(isChatWorking)
}

export type ModeTrackingState = {
  lastWorkingAt: Map<string, number>
  effectiveModes: Map<string, 'animated' | 'static'>
}

/**
 * Pure deterministic resolver for avatarId, color variant themeId, and working/idle mode.
 */
export function resolveBotDesiredStates(
  bots: RuntimeBotRecord[],
  workingByBotId: Map<string, boolean>,
  config: AutoSyncConfig,
  tracking: ModeTrackingState,
  nowMs: number
): BotComputedState[] {
  const activeBots = bots.filter((b) => !b.paused)

  // First pass: resolve avatarId and effectiveMode per bot
  const provisional = activeBots.map((bot) => {
    const botKey = bot.folder || bot.id
    const override = config.perBot[botKey] ?? {}
    const mappedAvatarId = mapAgentToAvatar(bot.agent)
    const desiredAvatarId =
      config.autoModelAvatar && !override.lockedAvatar
        ? mappedAvatarId
        : override.avatarId || mappedAvatarId

    const isWorking = workingByBotId.get(bot.id) === true
    if (isWorking) {
      tracking.lastWorkingAt.set(botKey, nowMs)
    }

    let effectiveMode: 'animated' | 'static'
    if (config.autoStateMotion) {
      if (isWorking) {
        effectiveMode = 'animated'
      } else {
        const lastWork = tracking.lastWorkingAt.get(botKey)
        if (lastWork === undefined) {
          // Never seen working in this session; consider idle immediately
          effectiveMode = 'static'
        } else if (nowMs - lastWork >= config.idleDebounceMs) {
          effectiveMode = 'static'
        } else {
          // Still inside idle debounce window -> stay animated
          effectiveMode = tracking.effectiveModes.get(botKey) ?? 'animated'
        }
      }
      tracking.effectiveModes.set(botKey, effectiveMode)
    } else {
      effectiveMode = override.lastMode === 'static' ? 'static' : 'animated'
      tracking.effectiveModes.set(botKey, effectiveMode)
    }

    return {
      bot,
      botKey,
      override,
      mappedAvatarId,
      desiredAvatarId,
      isWorking,
      effectiveMode
    }
  })

  // Group non-exempt bots by resolved desiredAvatarId for deterministic slot coloring
  const groups = new Map<string, typeof provisional>()
  for (const item of provisional) {
    if (item.override.exempt) continue
    const list = groups.get(item.desiredAvatarId) ?? []
    list.push(item)
    groups.set(item.desiredAvatarId, list)
  }

  const slotByBotKey = new Map<string, number>()
  for (const [, list] of groups.entries()) {
    list.sort((a, b) => (a.bot.folder || a.bot.id).localeCompare(b.bot.folder || b.bot.id))
    for (let i = 0; i < list.length; i++) {
      slotByBotKey.set(list[i].botKey, i)
    }
  }

  // Final pass: assign themeId and signature
  const result: BotComputedState[] = provisional.map((item) => {
    const manualTheme =
      item.override.themeId && item.override.themeId !== 'auto' && isValidThemeId(item.override.themeId)
        ? item.override.themeId
        : 'auto'
    const slotIndex = slotByBotKey.get(item.botKey) ?? 0
    let assignedThemeId: ColorThemeId
    if (manualTheme !== 'auto') {
      assignedThemeId = manualTheme
    } else if (config.autoVariantColors && !item.override.exempt) {
      assignedThemeId = COLOR_THEMES[slotIndex % COLOR_THEMES.length].id
    } else {
      assignedThemeId = 'default'
    }

    const signature = `${item.desiredAvatarId}|${assignedThemeId}|${item.effectiveMode}`
    return {
      botId: item.bot.id,
      botKey: item.botKey,
      name: item.bot.name,
      agent: item.bot.agent,
      mappedAvatarId: item.mappedAvatarId,
      desiredAvatarId: item.desiredAvatarId,
      assignedThemeId,
      isWorking: item.isWorking,
      effectiveMode: item.effectiveMode,
      signature,
      exempt: item.override.exempt === true,
      lockedAvatar: item.override.lockedAvatar === true,
      manualThemeId: manualTheme,
      slotIndex
    }
  })

  return result
}

async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let nextIdx = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = nextIdx++
      if (idx >= items.length) break
      results[idx] = await worker(items[idx])
    }
  })
  await Promise.all(workers)
  return results
}

export class AutoSyncEngine {
  private readonly deps: AutoSyncDeps
  private readonly now: () => number
  private readonly maxConcurrency: number
  private config: AutoSyncConfig = normalizeConfig(DEFAULT_AUTO_SYNC_CONFIG)
  private lastApplied = new Map<string, string>() // botKey -> signature
  private backedUpBots = new Set<string>()
  private snapshots = new Map<string, BotComputedState>()
  private tracking: ModeTrackingState = {
    lastWorkingAt: new Map(),
    effectiveModes: new Map()
  }
  private timer: ReturnType<typeof setInterval> | null = null
  private pollInFlight = false
  private lastBroadcastKey = ''
  private lastStatusKey = ''
  private stopped = false

  constructor(deps: AutoSyncDeps) {
    this.deps = deps
    this.now = deps.now ?? (() => Date.now())
    this.maxConcurrency = deps.maxConcurrency ?? 4
  }

  async init(): Promise<void> {
    try {
      const saved = await this.deps.storageGet(AUTO_SYNC_CONFIG_KEY)
      this.config = normalizeConfig(saved)
    } catch {
      this.config = normalizeConfig(DEFAULT_AUTO_SYNC_CONFIG)
    }

    try {
      const applied = await this.deps.storageGet(AUTO_SYNC_APPLIED_KEY)
      if (applied && typeof applied === 'object') {
        for (const [k, v] of Object.entries(applied as Record<string, unknown>)) {
          if (typeof v === 'string') this.lastApplied.set(k, v)
        }
      }
    } catch {
      // ignore
    }

    // Do a single lightweight read-only snapshot on init (never uploads when toggles are false)
    await this.pollOnce({ readOnly: !isAnyAutoFeatureEnabled(this.config) })
    this.syncTimer()
    this.refreshStatusBar()
  }

  getConfig(): AutoSyncConfig {
    return {
      ...this.config,
      perBot: { ...this.config.perBot }
    }
  }

  getSnapshot(botKey: string): BotComputedState | null {
    return this.snapshots.get(botKey) ?? null
  }

  getAllSnapshots(): BotComputedState[] {
    return [...this.snapshots.values()]
  }

  async updateConfig(patch: Partial<AutoSyncConfig>): Promise<AutoSyncConfig> {
    const merged: AutoSyncConfig = normalizeConfig({
      ...this.config,
      ...patch,
      perBot: patch.perBot ? { ...this.config.perBot, ...patch.perBot } : this.config.perBot
    })
    this.config = merged
    await this.deps.storageSet(AUTO_SYNC_CONFIG_KEY, this.config)
    this.syncTimer()
    this.refreshStatusBar()
    if (isAnyAutoFeatureEnabled(this.config)) {
      await this.pollOnce()
    } else {
      await this.pollOnce({ readOnly: true })
    }
    return this.getConfig()
  }

  async updateBotOverride(botKey: string, patch: Partial<PerBotOverride>): Promise<AutoSyncConfig> {
    const current = this.config.perBot[botKey] ?? {}
    const nextOv: PerBotOverride = {
      ...current,
      ...patch
    }
    if (nextOv.themeId === 'auto') delete nextOv.themeId
    if (!nextOv.avatarId) delete nextOv.avatarId
    this.config = normalizeConfig({
      ...this.config,
      perBot: {
        ...this.config.perBot,
        [botKey]: nextOv
      }
    })
    await this.deps.storageSet(AUTO_SYNC_CONFIG_KEY, this.config)
    await this.pollOnce({ readOnly: !isAnyAutoFeatureEnabled(this.config) })
    return this.getConfig()
  }

  async recordManualApply(
    botKey: string,
    avatarId: string,
    themeId: ColorThemeId,
    mode: 'animated' | 'static'
  ): Promise<void> {
    const current = this.config.perBot[botKey] ?? {}
    this.config.perBot[botKey] = {
      ...current,
      avatarId,
      themeId: themeId === 'default' ? 'auto' : themeId,
      lastMode: mode
    }
    const signature = `${avatarId}|${themeId}|${mode}`
    this.lastApplied.set(botKey, signature)
    this.tracking.effectiveModes.set(botKey, mode)
    await Promise.all([
      this.deps.storageSet(AUTO_SYNC_CONFIG_KEY, this.config),
      this.persistApplied()
    ])
  }

  async syncNow(): Promise<{ ok: boolean; applied: string[]; skipped: string[]; workingCount: number }> {
    const result = await this.pollOnce({ forceReadOnly: false })
    return {
      ok: true,
      applied: result.applied,
      skipped: result.skipped,
      workingCount: result.workingCount
    }
  }

  private async persistApplied(): Promise<void> {
    const obj: Record<string, string> = {}
    for (const [k, v] of this.lastApplied.entries()) obj[k] = v
    await this.deps.storageSet(AUTO_SYNC_APPLIED_KEY, obj)
  }

  private syncTimer(): void {
    if (this.stopped) return
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    // Always poll gently when auto-sync is enabled; when disabled, don't spin a background timer
    if (!isAnyAutoFeatureEnabled(this.config)) return
    this.timer = setInterval(() => {
      this.pollOnce().catch((err) => {
        this.deps.log(`auto-sync poll error: ${err instanceof Error ? err.message : String(err)}`)
      })
    }, this.config.pollIntervalMs)
    if (typeof this.timer === 'object' && this.timer && 'unref' in this.timer) {
      ;(this.timer as { unref?: () => void }).unref?.()
    }
  }

  stop(): void {
    this.stopped = true
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private refreshStatusBar(): void {
    const active = isAnyAutoFeatureEnabled(this.config)
    const workingCount = [...this.snapshots.values()].filter((s) => s.isWorking).length
    let text = 'Agent Avatars'
    let tone: 'neutral' | 'accent' = 'neutral'
    let tooltip = 'Open Agent Avatars to preview and apply 15 animated AI agent avatars'

    if (active) {
      if (workingCount > 0) {
        text = `Agent Avatars · ${workingCount} active`
        tone = 'accent'
        tooltip = `${workingCount} Bot${workingCount > 1 ? 's' : ''} working — Auto-Sync active`
      } else {
        text = 'Agent Avatars · Auto'
        tone = 'neutral'
        tooltip = 'Smart Auto-Sync is monitoring your Bots'
      }
    }

    const key = `${text}|${tone}`
    if (key !== this.lastStatusKey) {
      this.lastStatusKey = key
      this.deps.updateStatusBar(text, tone, tooltip)
    }
  }

  async pollOnce(opts: { readOnly?: boolean; forceReadOnly?: boolean } = {}): Promise<{
    applied: string[]
    skipped: string[]
    workingCount: number
    states: BotComputedState[]
  }> {
    if (this.pollInFlight || this.stopped) {
      return { applied: [], skipped: [], workingCount: 0, states: this.getAllSnapshots() }
    }
    this.pollInFlight = true
    const applied: string[] = []
    const skipped: string[] = []
    let dirtyApplied = false

    try {
      const botsResp = await this.deps.callRuntime('bots.list', {})
      const bots = unwrapBotsList(botsResp).filter((b) => !b.paused)

      const workingByBotId = new Map<string, boolean>()
      await runWithConcurrency(bots, this.maxConcurrency, async (bot) => {
        try {
          const treeResp = await this.deps.callRuntime('bots.chatTree', { botId: bot.id })
          const chats = unwrapChatTree(treeResp)
          workingByBotId.set(bot.id, isBotWorkingFromChats(chats))
        } catch {
          workingByBotId.set(bot.id, false)
        }
      })

      const states = resolveBotDesiredStates(bots, workingByBotId, this.config, this.tracking, this.now())
      this.snapshots.clear()
      for (const s of states) this.snapshots.set(s.botKey, s)

      const shouldUpload =
        opts.forceReadOnly === true
          ? false
          : opts.readOnly === true
            ? false
            : isAnyAutoFeatureEnabled(this.config)

      if (shouldUpload) {
        for (const s of states) {
          if (s.exempt) {
            skipped.push(`${s.botKey}:exempt`)
            continue
          }
          const prevSig = this.lastApplied.get(s.botKey)
          if (prevSig === s.signature) {
            continue
          }
          if (!this.deps.hasMaster(s.desiredAvatarId)) {
            skipped.push(`${s.botKey}:missing-master:${s.desiredAvatarId}`)
            continue
          }
          const masterBuf = this.deps.readMaster(s.desiredAvatarId)
          if (!masterBuf) {
            skipped.push(`${s.botKey}:unreadable-master:${s.desiredAvatarId}`)
            continue
          }

          try {
            // Safely back up before the first auto-sync write on this bot
            if (!this.backedUpBots.has(s.botKey)) {
              this.deps.saveBackup(s.botKey, s.botId, s.desiredAvatarId, s.effectiveMode)
              this.backedUpBots.add(s.botKey)
            }

            const recolored = recolorIndexedPng(masterBuf, s.assignedThemeId, s.desiredAvatarId)
            const finalBuf =
              s.effectiveMode === 'static' ? extractStaticPngFromApng(recolored) : recolored

            await this.deps.callRuntime('bots.avatar.upload', {
              botId: s.botId,
              png: finalBuf.toString('base64')
            })
            this.lastApplied.set(s.botKey, s.signature)
            dirtyApplied = true
            applied.push(`${s.botKey}:${s.signature}`)
            this.deps.log(
              `auto-sync applied ${s.effectiveMode} '${s.desiredAvatarId}' (${s.assignedThemeId}) to '${s.botKey}' (${Math.round(finalBuf.length / 1024)} KB)`
            )
          } catch (err) {
            skipped.push(`${s.botKey}:error`)
            this.deps.log(
              `auto-sync failed for '${s.botKey}': ${err instanceof Error ? err.message : String(err)}`
            )
          }
        }
      }

      if (dirtyApplied) {
        await this.persistApplied()
      }

      this.refreshStatusBar()

      const broadcastKey = states
        .map((s) => `${s.botKey}:${s.agent}:${s.isWorking ? 1 : 0}:${s.signature}:${s.lockedAvatar ? 1 : 0}:${s.exempt ? 1 : 0}`)
        .join('|')
      if (broadcastKey !== this.lastBroadcastKey || applied.length > 0) {
        this.lastBroadcastKey = broadcastKey
        this.deps.postPanel('avatars.stateChanged', {
          states,
          applied,
          autoSyncConfig: this.getConfig()
        })
      }

      const workingCount = states.filter((s) => s.isWorking).length
      return { applied, skipped, workingCount, states }
    } finally {
      this.pollInFlight = false
    }
  }
}
