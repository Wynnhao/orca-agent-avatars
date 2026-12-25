import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type { OrcaWorkerApi } from 'orca/worker'
import { decodePngToRgba, encodeApng, encodeStaticPng, validateApng } from './apng-encoder.ts'

const execFileAsync = promisify(execFile)
const req = createRequire(import.meta.url)

const PREFS_KEY = 'agent-avatars:prefs'
const BACKUP_INDEX_KEY = 'agent-avatars:backups'
const MAX_STAGED_SESSIONS = 6
const STAGED_TTL_MS = 10 * 60 * 1000
const FRAME_COUNT = 24
const TARGET_MAX_BYTES = 620 * 1024

export type UserPrefs = {
  lang: 'zh' | 'en'
  previewSize: 24 | 32 | 64
  mode: 'animated' | 'static'
}

export type BackupMeta = {
  botKey: string
  botId: string | null
  previousAvatar: string | null
  hasOriginalPng: boolean
  hasLatestPng: boolean
  originalSavedAt: string | null
  latestSavedAt: string | null
  lastAppliedAvatarId: string | null
  lastAppliedMode: 'animated' | 'static' | null
}

export type DiscoveredBotInfo = {
  key: string
  id: string | null
  name: string
  agent: string
  avatar: string | null
  avatarDataUrl: string | null
  online: boolean
  paused: boolean
  hasBackup: boolean
  backup: BackupMeta | null
}

export function getOrcaHome(): string {
  return process.env.ORCA_HOME?.trim() || join(homedir(), '.orca')
}

export function getBackupRoot(): string {
  return process.env.ORCA_AVATAR_BACKUPS_DIR?.trim() || join(getOrcaHome(), 'agent-avatars-backups')
}

export function getOrcaAppSupportDir(): string {
  if (process.env.ORCA_APP_SUPPORT_DIR?.trim()) return process.env.ORCA_APP_SUPPORT_DIR.trim()
  const home = homedir()
  if (process.platform === 'darwin') return join(home, 'Library', 'Application Support', 'orca')
  if (process.platform === 'win32') return join(process.env.APPDATA || join(home, 'AppData', 'Roaming'), 'orca')
  return join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'orca')
}

function resolveOrcaCliBin(): string {
  const fromEnv = process.env.ORCA_CLI_COMMAND?.trim()
  if (fromEnv) return fromEnv
  const execDir = dirname(process.execPath)
  const bundled =
    process.platform === 'win32'
      ? join(execDir, 'resources', 'bin', 'orca.exe')
      : process.platform === 'darwin'
        ? join(execDir, '..', 'Resources', 'bin', 'orca')
        : join(execDir, 'resources', 'bin', 'orca')
  if (existsSync(bundled)) return bundled
  return process.platform === 'win32' ? 'orca.exe' : 'orca'
}

function resolveRuntimeClientPath(): string {
  if (process.platform === 'darwin') {
    return '/Applications/Orca.app/Contents/Resources/app.asar/out/cli/runtime/client.js'
  }
  const execDir = dirname(process.execPath)
  return join(execDir, 'resources', 'app.asar', 'out', 'cli', 'runtime', 'client.js')
}

function resolveElectronBin(): string {
  if (process.platform === 'darwin' && existsSync('/Applications/Orca.app/Contents/MacOS/Orca')) {
    return '/Applications/Orca.app/Contents/MacOS/Orca'
  }
  return process.execPath
}

export function isSafeBotKey(key: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(key) && !key.includes('..')
}

async function callOrcaRuntime(method: string, params: Record<string, unknown>): Promise<unknown> {
  const clientPath = resolveRuntimeClientPath()
  const appSupportDir = getOrcaAppSupportDir()

  // Fast path: direct require when running inside Orca's Electron Node worker
  try {
    const mod = req(clientPath) as { RuntimeClient?: new (dir: string) => { call(m: string, p: Record<string, unknown>): Promise<unknown> } }
    if (mod?.RuntimeClient) {
      const client = new mod.RuntimeClient(appSupportDir)
      return await client.call(method, params)
    }
  } catch {
    // Fall back to child process with ELECTRON_RUN_AS_NODE=1
  }

  const electronBin = resolveElectronBin()
  const script = `
    const { RuntimeClient } = require(${JSON.stringify(clientPath)});
    const chunks = [];
    process.stdin.on('data', c => chunks.push(c));
    process.stdin.on('end', async () => {
      try {
        const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const client = new RuntimeClient(input.appSupportDir);
        const res = await client.call(input.method, input.params);
        process.stdout.write(JSON.stringify({ ok: true, data: res }));
      } catch (err) {
        process.stdout.write(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        process.exitCode = 1;
      }
    });
  `
  const payload = JSON.stringify({ appSupportDir, method, params })
  const { stdout } = await new Promise<{ stdout: string }>((resolve, reject) => {
    const child = execFile(
      electronBin,
      ['-e', script],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        maxBuffer: 12 * 1024 * 1024,
        timeout: 20000
      },
      (err, out) => {
        if (err && !out) return reject(err)
        resolve({ stdout: String(out || '') })
      }
    )
    child.stdin?.write(payload)
    child.stdin?.end()
  })

  const parsed = JSON.parse(stdout) as { ok?: boolean; data?: unknown; error?: string }
  if (!parsed.ok) {
    throw new Error(parsed.error || `Orca runtime call failed: ${method}`)
  }
  return parsed.data
}

async function fetchLiveBots(): Promise<Map<string, { id: string; name: string; agent: string; paused: boolean; avatar: string | null }> | null> {
  if (process.env.ORCA_AGENT_AVATARS_OFFLINE === '1') return null
  try {
    const { stdout } = await execFileAsync(resolveOrcaCliBin(), ['bot', 'list', '--json'], {
      timeout: 5000,
      maxBuffer: 4 * 1024 * 1024
    })
    const parsed = JSON.parse(stdout) as { ok?: boolean; result?: { bots?: unknown[] } }
    if (!parsed?.ok || !Array.isArray(parsed.result?.bots)) return null
    const map = new Map<string, { id: string; name: string; agent: string; paused: boolean; avatar: string | null }>()
    for (const item of parsed.result.bots) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      if (typeof rec.id !== 'string' || !rec.id) continue
      map.set(rec.id, {
        id: rec.id,
        name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : rec.id,
        agent: typeof rec.agent === 'string' ? rec.agent : '',
        paused: rec.paused === true,
        avatar: typeof rec.avatar === 'string' ? rec.avatar : null
      })
    }
    return map
  } catch {
    return null
  }
}

export function readBackupMeta(botKey: string, backupRoot = getBackupRoot()): BackupMeta | null {
  if (!isSafeBotKey(botKey)) return null
  const metaPath = join(backupRoot, botKey, 'meta.json')
  if (!existsSync(metaPath)) return null
  try {
    return JSON.parse(readFileSync(metaPath, 'utf8')) as BackupMeta
  } catch {
    return null
  }
}

export function saveBotBackup(
  botKey: string,
  botId: string | null,
  avatarId: string,
  mode: 'animated' | 'static',
  botsRoot = join(getOrcaHome(), 'bots'),
  backupRoot = getBackupRoot()
): BackupMeta {
  if (!isSafeBotKey(botKey)) throw new Error(`Unsafe bot key: ${botKey}`)
  const botDir = join(botsRoot, botKey)
  const botJsonPath = join(botDir, 'bot.json')
  const avatarPngPath = join(botDir, 'avatar.png')

  let previousAvatar: string | null = null
  if (existsSync(botJsonPath)) {
    try {
      const meta = JSON.parse(readFileSync(botJsonPath, 'utf8')) as Record<string, unknown>
      if (typeof meta.avatar === 'string') previousAvatar = meta.avatar
    } catch {
      previousAvatar = null
    }
  }

  const destDir = join(backupRoot, botKey)
  mkdirSync(destDir, { recursive: true })
  const existing = readBackupMeta(botKey, backupRoot)
  const now = new Date().toISOString()

  const originalPngPath = join(destDir, 'original-avatar.png')
  const latestPngPath = join(destDir, 'latest-avatar.png')
  let hasOriginalPng = existsSync(originalPngPath)
  let hasLatestPng = existsSync(latestPngPath)
  let originalSavedAt = existing?.originalSavedAt ?? null
  let latestSavedAt = existing?.latestSavedAt ?? null

  if (existsSync(avatarPngPath)) {
    const pngBytes = readFileSync(avatarPngPath)
    if (!hasOriginalPng) {
      writeFileSync(originalPngPath, pngBytes)
      hasOriginalPng = true
      originalSavedAt = now
    }
    writeFileSync(latestPngPath, pngBytes)
    hasLatestPng = true
    latestSavedAt = now
  }

  const meta: BackupMeta = {
    botKey,
    botId,
    previousAvatar: existing?.previousAvatar ?? previousAvatar,
    hasOriginalPng,
    hasLatestPng,
    originalSavedAt: originalSavedAt ?? now,
    latestSavedAt: latestSavedAt ?? now,
    lastAppliedAvatarId: avatarId,
    lastAppliedMode: mode
  }
  writeFileSync(join(destDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  return meta
}

export function readBackupPngBase64(
  botKey: string,
  which: 'latest' | 'original' = 'latest',
  backupRoot = getBackupRoot()
): string | null {
  if (!isSafeBotKey(botKey)) return null
  const primary = join(backupRoot, botKey, which === 'original' ? 'original-avatar.png' : 'latest-avatar.png')
  const fallback = join(backupRoot, botKey, which === 'original' ? 'latest-avatar.png' : 'original-avatar.png')
  const target = existsSync(primary) ? primary : existsSync(fallback) ? fallback : null
  if (!target) return null
  return readFileSync(target).toString('base64')
}

export function buildThumbnailDataUrl(pngPath: string, size = 48): string | null {
  try {
    const bytes = readFileSync(pngPath)
    const decoded = decodePngToRgba(bytes)
    const out = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      const sy = Math.min(decoded.height - 1, Math.floor((y + 0.5) * decoded.height / size))
      for (let x = 0; x < size; x++) {
        const sx = Math.min(decoded.width - 1, Math.floor((x + 0.5) * decoded.width / size))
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

export async function discoverBots(
  opts: { botsRoot?: string; backupRoot?: string; offline?: boolean; lightweight?: boolean } = {}
): Promise<DiscoveredBotInfo[]> {
  const botsRoot = opts.botsRoot ?? join(getOrcaHome(), 'bots')
  const backupRoot = opts.backupRoot ?? getBackupRoot()
  const liveById = opts.offline ? null : await fetchLiveBots()
  const bots: DiscoveredBotInfo[] = []

  if (!existsSync(botsRoot)) return bots

  const entries = readdirSync(botsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const dir = join(botsRoot, entry.name)
    const metaPath = join(dir, 'bot.json')
    if (!existsSync(metaPath)) continue
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as Record<string, unknown>
      const id = typeof meta.id === 'string' && meta.id.trim() ? meta.id.trim() : null
      const live = id && liveById ? liveById.get(id) : undefined
      // Match live Orca bot list when available so deleted bot folders stay hidden
      if (liveById && !live) continue

      let avatarDataUrl: string | null = null
      let hasAvatarPng = false
      const avatarPngPath = join(dir, 'avatar.png')
      if (existsSync(avatarPngPath)) {
        hasAvatarPng = true
        if (!opts.lightweight) {
          const bytes = readFileSync(avatarPngPath)
          avatarDataUrl = `data:image/png;base64,${bytes.toString('base64')}`
        } else {
          avatarDataUrl = buildThumbnailDataUrl(avatarPngPath, 48)
        }
      }

      const backup = readBackupMeta(entry.name, backupRoot)
      bots.push({
        key: entry.name,
        id,
        name: live?.name || (typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : entry.name),
        agent: live?.agent || (typeof meta.agent === 'string' ? meta.agent : 'orca'),
        avatar: live?.avatar ?? (typeof meta.avatar === 'string' ? meta.avatar : null),
        avatarDataUrl,
        online: liveById ? Boolean(live) && !live?.paused : true,
        paused: live?.paused ?? false,
        hasBackup: Boolean(backup && (backup.hasLatestPng || backup.hasOriginalPng || backup.previousAvatar)),
        backup
      })
    } catch {
      continue
    }
  }

  return bots
}

type StagedSession = {
  frames: Map<number, string>
  createdAt: number
}

const stagedSessions = new Map<string, StagedSession>()

function pruneStagedSessions() {
  const now = Date.now()
  for (const [id, s] of stagedSessions.entries()) {
    if (now - s.createdAt > STAGED_TTL_MS) stagedSessions.delete(id)
  }
  while (stagedSessions.size > MAX_STAGED_SESSIONS) {
    const oldestKey = stagedSessions.keys().next().value
    if (!oldestKey) break
    stagedSessions.delete(oldestKey)
  }
}

function stripDataUrl(input: string): string {
  const idx = input.indexOf('base64,')
  return idx >= 0 ? input.slice(idx + 7) : input
}

function buildApngFromBase64Frames(framesBase64: string[], fps: number) {
  const rgbaFrames: Uint8Array[] = []
  let width = 512
  let height = 512
  for (const b64 of framesBase64) {
    const buf = Buffer.from(stripDataUrl(b64), 'base64')
    const decoded = decodePngToRgba(buf)
    width = decoded.width
    height = decoded.height
    rgbaFrames.push(decoded.rgba)
  }
  const encoded = encodeApng(rgbaFrames, {
    width,
    height,
    fps,
    targetMaxBytes: TARGET_MAX_BYTES,
    maxColors: 255
  })
  const validation = validateApng(encoded.buffer)
  if (!validation.valid) {
    throw new Error(`Encoded APNG failed validation: ${validation.errors.join('; ')}`)
  }
  return { ...encoded, validation }
}

const DEFAULT_PREFS: UserPrefs = {
  lang: 'zh',
  previewSize: 32,
  mode: 'animated'
}

export default function activate(orca: OrcaWorkerApi) {
  orca.log('Agent Avatars worker activated')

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

  orca.commands.register('panel.open', () => {
    return 'Agent Avatars panel is ready in the sidebar.'
  })

  orca.panels.handle('avatars.init', async () => {
    const [bots, prefs] = await Promise.all([discoverBots({ lightweight: true }), readPrefs()])
    const backups: Record<string, BackupMeta> = {}
    for (const bot of bots) {
      if (bot.backup) backups[bot.key] = bot.backup
    }
    return {
      bots,
      backups,
      prefs,
      frameCount: FRAME_COUNT,
      maxBytes: TARGET_MAX_BYTES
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

  orca.panels.handle('avatars.stageFrame', async (input) => {
    const raw = (input ?? {}) as { sessionId?: string; index?: number; pngBase64?: string }
    const sessionId = typeof raw.sessionId === 'string' && raw.sessionId.trim() ? raw.sessionId.trim() : ''
    const index = typeof raw.index === 'number' ? raw.index : -1
    const pngBase64 = typeof raw.pngBase64 === 'string' ? raw.pngBase64 : ''
    if (!sessionId || index < 0 || index >= 60 || !pngBase64) {
      throw new Error('Invalid stageFrame payload')
    }
    pruneStagedSessions()
    let session = stagedSessions.get(sessionId)
    if (!session) {
      session = { frames: new Map(), createdAt: Date.now() }
      stagedSessions.set(sessionId, session)
    }
    session.frames.set(index, pngBase64)
    return { ok: true, stagedCount: session.frames.size }
  })

  orca.panels.handle('avatars.exportApng', async (input) => {
    const raw = (input ?? {}) as { sessionId?: string; framesBase64?: string[]; fps?: number }
    let frames: string[] = []
    if (Array.isArray(raw.framesBase64) && raw.framesBase64.length > 0) {
      frames = raw.framesBase64
    } else if (raw.sessionId && stagedSessions.has(raw.sessionId)) {
      const session = stagedSessions.get(raw.sessionId)!
      stagedSessions.delete(raw.sessionId)
      frames = [...session.frames.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])
    }
    if (frames.length === 0) throw new Error('No frames provided for APNG export')

    const fps = typeof raw.fps === 'number' && raw.fps >= 4 && raw.fps <= 60 ? raw.fps : 15
    const encoded = buildApngFromBase64Frames(frames, fps)
    return {
      ok: true,
      apngBase64: encoded.buffer.toString('base64'),
      sizeBytes: encoded.sizeBytes,
      frameCount: encoded.frameCount,
      paletteSize: encoded.paletteSize,
      diffThreshold: encoded.diffThreshold
    }
  })

  orca.panels.handle('avatars.apply', async (input) => {
    const raw = (input ?? {}) as {
      botId?: string
      botKey?: string
      mode?: 'animated' | 'static'
      avatarId?: string
      sessionId?: string
      framesBase64?: string[]
      pngBase64?: string
      fps?: number
    }

    const botKey = typeof raw.botKey === 'string' ? raw.botKey.trim() : ''
    const botId = typeof raw.botId === 'string' ? raw.botId.trim() : ''
    const avatarId = typeof raw.avatarId === 'string' ? raw.avatarId.trim() : 'unknown'
    const mode = raw.mode === 'static' ? 'static' : 'animated'

    if (!botId || !isSafeBotKey(botKey)) {
      throw new Error('Missing or invalid target bot')
    }

    let finalPngBuf: Buffer
    let frameCount = 1
    let paletteSize = 0
    let diffThreshold = 0

    if (mode === 'animated') {
      let frames: string[] = []
      if (Array.isArray(raw.framesBase64) && raw.framesBase64.length > 0) {
        frames = raw.framesBase64
      } else if (raw.sessionId && stagedSessions.has(raw.sessionId)) {
        const session = stagedSessions.get(raw.sessionId)!
        stagedSessions.delete(raw.sessionId)
        frames = [...session.frames.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])
      }
      if (frames.length === 0) throw new Error('No animation frames provided')
      const fps = typeof raw.fps === 'number' && raw.fps >= 4 && raw.fps <= 60 ? raw.fps : 15
      const encoded = buildApngFromBase64Frames(frames, fps)
      finalPngBuf = encoded.buffer
      frameCount = encoded.frameCount
      paletteSize = encoded.paletteSize
      diffThreshold = encoded.diffThreshold
    } else {
      if (!raw.pngBase64) throw new Error('Missing static PNG payload')
      finalPngBuf = Buffer.from(stripDataUrl(raw.pngBase64), 'base64')
    }

    // 1. Always back up the previous avatar before uploading
    const backup = saveBotBackup(botKey, botId, avatarId, mode)
    const backupsIndex = ((await orca.storage.get(BACKUP_INDEX_KEY)) as Record<string, BackupMeta> | undefined) ?? {}
    backupsIndex[botKey] = backup
    await orca.storage.set(BACKUP_INDEX_KEY, backupsIndex)

    // 2. Upload via Orca runtime RPC
    const base64Payload = finalPngBuf.toString('base64')
    await callOrcaRuntime('bots.avatar.upload', { botId, png: base64Payload })
    orca.log(`Applied ${mode} avatar '${avatarId}' to bot '${botKey}' (${Math.round(finalPngBuf.length / 1024)} KB, ${frameCount} frames)`)

    return {
      ok: true,
      botKey,
      botId,
      avatarId,
      mode,
      sizeBytes: finalPngBuf.length,
      frameCount,
      paletteSize,
      diffThreshold,
      backup,
      avatarDataUrl: `data:image/png;base64,${base64Payload}`
    }
  })

  orca.panels.handle('avatars.restore', async (input) => {
    const raw = (input ?? {}) as { botId?: string; botKey?: string; which?: 'latest' | 'original' }
    const botKey = typeof raw.botKey === 'string' ? raw.botKey.trim() : ''
    const botId = typeof raw.botId === 'string' ? raw.botId.trim() : ''
    const which = raw.which === 'original' ? 'original' : 'latest'

    if (!botId || !isSafeBotKey(botKey)) throw new Error('Missing or invalid target bot')
    const meta = readBackupMeta(botKey)
    if (!meta) throw new Error(`No backup found for bot '${botKey}'`)

    const pngBase64 = readBackupPngBase64(botKey, which)
    if (!pngBase64) {
      return {
        ok: false,
        needsManualMascotRestore: true,
        previousAvatar: meta.previousAvatar,
        message: `Previous avatar was a built-in mascot (${meta.previousAvatar ?? 'default'}). Please switch back to it inside Orca Bot Settings.`
      }
    }

    await callOrcaRuntime('bots.avatar.upload', { botId, png: pngBase64 })
    orca.log(`Restored ${which} backup avatar for bot '${botKey}'`)

    return {
      ok: true,
      botKey,
      botId,
      which,
      avatarDataUrl: `data:image/png;base64,${pngBase64}`
    }
  })
}
