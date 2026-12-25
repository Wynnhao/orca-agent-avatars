import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { decodePngToRgba, encodeApng, encodeStaticPng, parsePngChunks, validateApng } from '../src/apng-encoder.ts'
import activate, { discoverBotsReadOnly, isSafeBotKey } from '../src/worker.ts'

function makeSyntheticFrame(w: number, h: number, frameIdx: number): Uint8Array {
  const rgba = new Uint8Array(w * h * 4)
  const cx = w / 2 + Math.cos((frameIdx / 24) * Math.PI * 2) * 48
  const cy = h / 2 + Math.sin((frameIdx / 24) * Math.PI * 2) * 48
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const bgR = 14 + Math.floor((x / w) * 18)
      const bgG = 22 + Math.floor((y / h) * 24)
      const bgB = 46 + Math.floor(((x + y) / (w + h)) * 32)
      const dx = x - cx
      const dy = y - cy
      const d2 = dx * dx + dy * dy
      if (d2 < 64 * 64) {
        rgba[i] = 56
        rgba[i + 1] = 189
        rgba[i + 2] = 248
        rgba[i + 3] = 255
      } else {
        rgba[i] = bgR
        rgba[i + 1] = bgG
        rgba[i + 2] = bgB
        rgba[i + 3] = 255
      }
    }
  }
  return rgba
}

test('encodeApng produces valid 24-frame 512x512 APNG with exact CRCs, fcTL=26B, num_plays=0, size<=640KB', () => {
  const width = 512
  const height = 512
  const frames: Uint8Array[] = []
  for (let i = 0; i < 24; i++) {
    frames.push(makeSyntheticFrame(width, height, i))
  }

  const res = encodeApng(frames, { width, height, fps: 15, targetMaxBytes: 620 * 1024 })
  assert.equal(res.frameCount, 24)
  assert.ok(res.sizeBytes <= 640 * 1024, `APNG size ${res.sizeBytes} exceeded 640KB`)

  const validation = validateApng(res.buffer)
  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join(', ')}`)
  assert.equal(validation.width, 512)
  assert.equal(validation.height, 512)
  assert.equal(validation.frameCount, 24)
  assert.equal(validation.numPlays, 0)
  assert.equal(validation.fctlCount, 24)
  assert.equal(validation.fdatCount, 23)

  const chunks = parsePngChunks(res.buffer)
  assert.ok(chunks.every((c) => c.crcValid), 'Every PNG chunk must have a valid CRC32')
  for (const fc of chunks.filter((c) => c.type === 'fcTL')) {
    assert.equal(fc.data.length, 26, 'fcTL payload must be exactly 26 bytes')
  }
})

test('decodePngToRgba round-trips encodeStaticPng accurately', () => {
  const frame = makeSyntheticFrame(64, 64, 0)
  const png = encodeStaticPng(frame, 64, 64)
  const decoded = decodePngToRgba(png)
  assert.equal(decoded.width, 64)
  assert.equal(decoded.height, 64)
  assert.deepEqual(decoded.rgba, frame)
})

test('isSafeBotKey rejects path traversal and invalid names', () => {
  assert.equal(isSafeBotKey('orca'), true)
  assert.equal(isSafeBotKey('bot-8'), true)
  assert.equal(isSafeBotKey('my_bot.1'), true)
  assert.equal(isSafeBotKey('../etc'), false)
  assert.equal(isSafeBotKey('a/b'), false)
  assert.equal(isSafeBotKey(''), false)
})

test('discoverBotsReadOnly reads bots strictly read-only and assigns distinct color recommendations', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'orca-avatars-ro-test-'))
  try {
    const botsRoot = join(tmp, 'bots')
    const botADir = join(botsRoot, 'alpha')
    const botBDir = join(botsRoot, 'beta')
    mkdirSync(botADir, { recursive: true })
    mkdirSync(botBDir, { recursive: true })

    const samplePng = encodeStaticPng(makeSyntheticFrame(32, 32, 0), 32, 32)
    writeFileSync(join(botADir, 'avatar.png'), samplePng)
    writeFileSync(
      join(botADir, 'bot.json'),
      JSON.stringify({ id: 'uuid-1', name: 'Alpha', agent: 'antigravity', avatar: 'upload:abc' })
    )
    writeFileSync(
      join(botBDir, 'bot.json'),
      JSON.stringify({ id: 'uuid-2', name: 'Beta', agent: 'antigravity' })
    )

    const bots = discoverBotsReadOnly({ botsRoot })
    assert.equal(bots.length, 2)
    assert.equal(bots[0].key, 'alpha')
    assert.equal(bots[0].mappedAvatarId, 'gemini')
    assert.equal(bots[0].recommendedThemeId, 'default')
    assert.equal(bots[0].slotIndex, 0)
    assert.equal(bots[0].groupSize, 2)
    assert.ok(bots[0].avatarDataUrl?.startsWith('data:image/png;base64,'))

    assert.equal(bots[1].key, 'beta')
    assert.equal(bots[1].mappedAvatarId, 'gemini')
    assert.equal(bots[1].recommendedThemeId, 'emerald')
    assert.equal(bots[1].slotIndex, 1)
    assert.equal(bots[1].avatarDataUrl, null)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('worker activate registers only compliant handlers and stores all preferences in orca.storage', async () => {
  const handlers = new Map<string, (input: unknown, ctx: unknown) => unknown>()
  const store = new Map<string, unknown>()
  const mockOrca = {
    api: 1,
    log: () => {},
    grantedCapabilities: ['storage:own'],
    commands: { register: () => ({ dispose() {} }) },
    events: { on: () => ({ dispose() {} }) },
    hooks: { on: () => ({ dispose() {} }) },
    host: {},
    settings: {},
    secrets: {},
    storage: {
      async get(key: string) { return store.get(key) },
      async set(key: string, val: unknown) { store.set(key, val) },
      async delete(key: string) { store.delete(key) },
      onDidChange: () => ({ dispose() {} })
    },
    panels: {
      handle(name: string, fn: (input: unknown, ctx: unknown) => unknown) {
        handlers.set(name, fn)
        return { dispose() {} }
      },
      post: () => {}
    }
  }

  activate(mockOrca as never)

  const expected = [
    'avatars.init',
    'avatars.savePreference',
    'avatars.setBotPreference',
    'avatars.resetBotPreference',
    'avatars.log'
  ]
  for (const rpc of expected) {
    assert.equal(handlers.has(rpc), true, `Missing handler: ${rpc}`)
  }
  assert.equal(handlers.size, expected.length, 'No unexpected private RPC handlers should be registered')

  const initRes = (await handlers.get('avatars.init')!({}, {})) as {
    totalAvatars: number
    colorThemes: unknown[]
    prefs: { lang: string; previewSize: number; mode: string }
  }
  assert.equal(initRes.totalAvatars, 15)
  assert.equal(initRes.colorThemes.length, 8)
  assert.equal(initRes.prefs.lang, 'zh')

  const prefRes = (await handlers.get('avatars.savePreference')!(
    { lang: 'en', previewSize: 64, mode: 'static' },
    {}
  )) as { ok: boolean; prefs: { lang: string; previewSize: number; mode: string } }
  assert.equal(prefRes.ok, true)
  assert.equal(prefRes.prefs.lang, 'en')
  assert.equal(prefRes.prefs.previewSize, 64)
  assert.equal(prefRes.prefs.mode, 'static')

  const botPrefRes = (await handlers.get('avatars.setBotPreference')!(
    { botKey: 'demo-bot', preference: { lockedAvatar: true, avatarId: 'claude', themeId: 'violet' } },
    {}
  )) as { ok: boolean; botPrefs: Record<string, { lockedAvatar?: boolean; avatarId?: string; themeId?: string }> }
  assert.equal(botPrefRes.ok, true)
  assert.equal(botPrefRes.botPrefs['demo-bot']?.lockedAvatar, true)
  assert.equal(botPrefRes.botPrefs['demo-bot']?.avatarId, 'claude')
  assert.equal(botPrefRes.botPrefs['demo-bot']?.themeId, 'violet')

  const resetRes = (await handlers.get('avatars.resetBotPreference')!(
    { botKey: 'demo-bot' },
    {}
  )) as { ok: boolean; botPrefs: Record<string, unknown> }
  assert.equal(resetRes.ok, true)
  assert.equal(resetRes.botPrefs['demo-bot'], undefined)
})
