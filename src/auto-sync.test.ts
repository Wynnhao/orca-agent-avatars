import assert from 'node:assert/strict'
import test from 'node:test'
import { mapAgentToAvatar } from './agent-map.ts'
import { encodeApng } from './apng-encoder.ts'
import {
  AutoSyncEngine,
  isBotWorkingFromChats,
  isChatWorking,
  normalizeConfig,
  resolveBotDesiredStates,
  type RuntimeBotRecord
} from './auto-sync.ts'

function makeTinyMasterApng(): Buffer {
  const w = 16
  const h = 16
  const f0 = new Uint8Array(w * h * 4)
  const f1 = new Uint8Array(w * h * 4)
  for (let i = 0; i < f0.length; i += 4) {
    f0[i] = 80; f0[i + 1] = 120; f0[i + 2] = 240; f0[i + 3] = 255
    f1[i] = 90; f1[i + 1] = 130; f1[i + 2] = 245; f1[i + 3] = 255
  }
  return encodeApng([f0, f1], { width: w, height: h, fps: 10 }).buffer
}

test('mapAgentToAvatar maps all mainstream agents accurately', () => {
  assert.equal(mapAgentToAvatar('antigravity'), 'gemini')
  assert.equal(mapAgentToAvatar('gemini'), 'gemini')
  assert.equal(mapAgentToAvatar('codex'), 'codex')
  assert.equal(mapAgentToAvatar('kimi'), 'kimi')
  assert.equal(mapAgentToAvatar('claude'), 'claude')
  assert.equal(mapAgentToAvatar('claude-agent-teams'), 'claude')
  assert.equal(mapAgentToAvatar('grok'), 'grok')
  assert.equal(mapAgentToAvatar('cursor'), 'cursor')
  assert.equal(mapAgentToAvatar('minimax-code'), 'minimax')
  assert.equal(mapAgentToAvatar('trae'), 'trae')
  assert.equal(mapAgentToAvatar('copilot'), 'copilot')
  assert.equal(mapAgentToAvatar('qwen-code'), 'qwen')
  assert.equal(mapAgentToAvatar('zcode'), 'zcode')
  assert.equal(mapAgentToAvatar('qoder'), 'qoder')
  assert.equal(mapAgentToAvatar('qoder-cn'), 'qoder')
  assert.equal(mapAgentToAvatar('codebuddy'), 'codebuddy')
  assert.equal(mapAgentToAvatar('dsh'), 'deepseek')
  assert.equal(mapAgentToAvatar('reasonix'), 'deepseek')
  assert.equal(mapAgentToAvatar('unknown-agent-xyz'), 'orca')
  assert.equal(mapAgentToAvatar(null), 'orca')
})

test('isChatWorking detects replying and active workers while ignoring closed chats', () => {
  assert.equal(isChatWorking({ closed: false, live: 'idle' }), false)
  assert.equal(isChatWorking({ closed: false, live: 'replying' }), true)
  assert.equal(isChatWorking({ closed: false, live: 'idle', runningTotal: 2 }), true)
  assert.equal(isChatWorking({ closed: false, live: 'idle', running: [{ key: 'w1' }] }), true)
  assert.equal(isChatWorking({ closed: true, live: 'replying', runningTotal: 3 }), false)
  assert.equal(
    isBotWorkingFromChats([
      { closed: true, live: 'replying' },
      { closed: false, live: 'idle', running: [] }
    ]),
    false
  )
})

test('resolveBotDesiredStates enforces deterministic multi-bot color slots, debounce, lock, and exempt', () => {
  const bots: RuntimeBotRecord[] = [
    { id: 'id-c', name: 'C', folder: 'bot-c', agent: 'antigravity' },
    { id: 'id-a', name: 'A', folder: 'bot-a', agent: 'antigravity' },
    { id: 'id-b', name: 'B', folder: 'bot-b', agent: 'antigravity' },
    { id: 'id-d', name: 'D', folder: 'bot-d', agent: 'codex' },
    { id: 'id-ex', name: 'EX', folder: 'bot-ex', agent: 'antigravity' }
  ]

  const cfg = normalizeConfig({
    autoStateMotion: true,
    autoModelAvatar: true,
    autoVariantColors: true,
    idleDebounceMs: 3500,
    perBot: {
      'bot-b': { lockedAvatar: true, avatarId: 'deepseek' },
      'bot-ex': { exempt: true }
    }
  })

  const tracking = {
    lastWorkingAt: new Map<string, number>(),
    effectiveModes: new Map<string, 'animated' | 'static'>()
  }

  // t=0: bot-a is working, others idle
  const working = new Map([['id-a', true]])
  const s0 = resolveBotDesiredStates(bots, working, cfg, tracking, 1000)
  const byKey0 = new Map(s0.map((s) => [s.botKey, s]))

  // Deterministic order for non-exempt gemini bots: bot-a (0 -> default), bot-c (1 -> emerald)
  assert.equal(byKey0.get('bot-a')?.desiredAvatarId, 'gemini')
  assert.equal(byKey0.get('bot-a')?.assignedThemeId, 'default')
  assert.equal(byKey0.get('bot-a')?.effectiveMode, 'animated')
  assert.equal(byKey0.get('bot-c')?.desiredAvatarId, 'gemini')
  assert.equal(byKey0.get('bot-c')?.assignedThemeId, 'emerald')
  assert.equal(byKey0.get('bot-c')?.effectiveMode, 'static')

  // bot-b is locked to deepseek (slot 0 -> default)
  assert.equal(byKey0.get('bot-b')?.desiredAvatarId, 'deepseek')
  assert.equal(byKey0.get('bot-b')?.assignedThemeId, 'default')

  // bot-ex is exempt -> stays default
  assert.equal(byKey0.get('bot-ex')?.exempt, true)
  assert.equal(byKey0.get('bot-ex')?.assignedThemeId, 'default')

  // t=2000 (1000ms after bot-a stopped working, < 3500ms debounce): still animated!
  const s1 = resolveBotDesiredStates(bots, new Map(), cfg, tracking, 2000)
  assert.equal(s1.find((s) => s.botKey === 'bot-a')?.effectiveMode, 'animated')

  // t=4600 (3600ms after bot-a stopped working, >= 3500ms debounce): transitions to static!
  const s2 = resolveBotDesiredStates(bots, new Map(), cfg, tracking, 4600)
  assert.equal(s2.find((s) => s.botKey === 'bot-a')?.effectiveMode, 'static')
})

test('AutoSyncEngine defaults all toggles false, backs up once, deduplicates uploads, and updates status bar', async () => {
  const store = new Map<string, unknown>()
  const uploads: Array<{ botId: string; bytes: number }> = []
  const backups: string[] = []
  const statusUpdates: Array<{ text: string; tone: string }> = []
  const posts: string[] = []
  const master = makeTinyMasterApng()

  let nowMs = 10000
  let botWorking = true
  let botAgent = 'antigravity'

  const engine = new AutoSyncEngine({
    now: () => nowMs,
    callRuntime: async (method, params) => {
      if (method === 'bots.list') {
        return {
          ok: true,
          result: {
            bots: [{ id: 'b1', name: 'One', folder: 'one', agent: botAgent, paused: false }]
          }
        }
      }
      if (method === 'bots.chatTree') {
        return {
          ok: true,
          result: {
            chats: [{ closed: false, live: botWorking ? 'replying' : 'idle', running: [] }]
          }
        }
      }
      if (method === 'bots.avatar.upload') {
        uploads.push({
          botId: String(params.botId),
          bytes: Buffer.from(String(params.png), 'base64').length
        })
        return { ok: true }
      }
      return { ok: true }
    },
    storageGet: async (k) => store.get(k),
    storageSet: async (k, v) => { store.set(k, v) },
    postPanel: (ev) => { posts.push(ev) },
    updateStatusBar: (text, tone) => { statusUpdates.push({ text, tone }) },
    log: () => {},
    hasMaster: () => true,
    readMaster: () => master,
    saveBackup: (botKey) => { backups.push(botKey) }
  })

  await engine.init()
  // All 3 toggles default false -> zero uploads on init!
  assert.equal(engine.getConfig().autoStateMotion, false)
  assert.equal(engine.getConfig().autoModelAvatar, false)
  assert.equal(engine.getConfig().autoVariantColors, false)
  assert.equal(uploads.length, 0)

  // Enable auto-sync -> triggers backup + animated upload
  await engine.updateConfig({
    autoStateMotion: true,
    autoModelAvatar: true,
    autoVariantColors: true,
    idleDebounceMs: 3500
  })
  assert.equal(backups.length, 1)
  assert.equal(uploads.length, 1)
  assert.ok(statusUpdates.some((s) => s.text.includes('1 active') && s.tone === 'accent'))

  // Polling again with same state -> deduplicated (no extra upload)
  await engine.pollOnce()
  assert.equal(uploads.length, 1)

  // Switch agent -> triggers immediate upload even while working
  botAgent = 'codex'
  await engine.pollOnce()
  assert.equal(uploads.length, 2)
  assert.equal(backups.length, 1) // backup only once per bot per engine lifetime

  // Stop working and pass debounce -> switches to static PNG
  botWorking = false
  nowMs += 4000
  await engine.pollOnce()
  assert.equal(uploads.length, 3)
  assert.ok(posts.includes('avatars.stateChanged'))

  engine.stop()
})
