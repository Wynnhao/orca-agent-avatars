import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { decodePngToRgba, encodeApng, encodeStaticPng, parsePngChunks, validateApng } from './apng-encoder.ts'
import activate, { discoverBots, isSafeBotKey, readBackupMeta, readBackupPngBase64, saveBotBackup } from './worker.ts'

function makeSyntheticFrame(w: number, h: number, frameIdx: number): Uint8Array {
  const rgba = new Uint8Array(w * h * 4)
  const cx = w / 2 + Math.cos((frameIdx / 24) * Math.PI * 2) * 48
  const cy = h / 2 + Math.sin((frameIdx / 24) * Math.PI * 2) * 48
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      // Static dark gradient background (compresses cleanly)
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

test('discoverBots and saveBotBackup/readBackupPngBase64 work cleanly in isolated temp dir', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'orca-avatars-test-'))
  try {
    const botsRoot = join(tmp, 'bots')
    const backupRoot = join(tmp, 'backups')
    const botDir = join(botsRoot, 'demo-bot')
    mkdirSync(botDir, { recursive: true })

    const samplePng = encodeStaticPng(makeSyntheticFrame(32, 32, 0), 32, 32)
    writeFileSync(join(botDir, 'avatar.png'), samplePng)
    writeFileSync(
      join(botDir, 'bot.json'),
      JSON.stringify({ id: 'uuid-demo-1', name: 'Demo Bot', agent: 'claude', avatar: 'upload:abc' })
    )

    const bots = await discoverBots({ botsRoot, backupRoot, offline: true })
    assert.equal(bots.length, 1)
    assert.equal(bots[0].key, 'demo-bot')
    assert.equal(bots[0].name, 'Demo Bot')
    assert.equal(bots[0].agent, 'claude')
    assert.ok(bots[0].avatarDataUrl?.startsWith('data:image/png;base64,'))
    assert.equal(bots[0].hasBackup, false)

    const savedMeta = saveBotBackup('demo-bot', 'uuid-demo-1', 'claude', 'animated', botsRoot, backupRoot)
    assert.equal(savedMeta.hasOriginalPng, true)
    assert.equal(savedMeta.hasLatestPng, true)
    assert.equal(savedMeta.previousAvatar, 'upload:abc')

    const readMeta = readBackupMeta('demo-bot', backupRoot)
    assert.equal(readMeta?.lastAppliedAvatarId, 'claude')

    const restoredB64 = readBackupPngBase64('demo-bot', 'original', backupRoot)
    assert.equal(restoredB64, samplePng.toString('base64'))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('worker activate registers all required panel RPC handlers and persists preferences', async () => {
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

  process.env.ORCA_AGENT_AVATARS_OFFLINE = '1'
  activate(mockOrca as never)

  for (const rpc of [
    'avatars.init',
    'avatars.savePreference',
    'avatars.log',
    'avatars.stageChunk',
    'avatars.cacheStatus',
    'avatars.cacheMaster',
    'avatars.getAutoSync',
    'avatars.setAutoSync',
    'avatars.setBotOverride',
    'avatars.syncNow',
    'avatars.stageFrame',
    'avatars.exportApng',
    'avatars.apply',
    'avatars.restore'
  ]) {
    assert.equal(handlers.has(rpc), true, `Missing handler: ${rpc}`)
  }

  // Test stageChunk rejects oversized chunk (>44 KiB)
  await assert.rejects(
    async () => {
      await handlers.get('avatars.stageChunk')!(
        { uploadId: 'too-big', chunkIndex: 0, totalChunks: 1, data: 'A'.repeat(45 * 1024) },
        {}
      )
    },
    /Chunk too large/
  )

  // Test stageChunk -> exportApng with packed binary frames
  const pngABuf = encodeStaticPng(makeSyntheticFrame(32, 32, 0), 32, 32)
  const pngBBuf = encodeStaticPng(makeSyntheticFrame(32, 32, 6), 32, 32)
  const packed = Buffer.alloc(4 + 4 + pngABuf.length + 4 + pngBBuf.length)
  packed.writeUInt32BE(2, 0)
  packed.writeUInt32BE(pngABuf.length, 4)
  pngABuf.copy(packed, 8)
  packed.writeUInt32BE(pngBBuf.length, 8 + pngABuf.length)
  pngBBuf.copy(packed, 12 + pngABuf.length)
  const b64 = packed.toString('base64')
  const chunkSize = 1000
  const totalChunks = Math.ceil(b64.length / chunkSize)
  for (let i = 0; i < totalChunks; i++) {
    await handlers.get('avatars.stageChunk')!(
      { uploadId: 'u1', chunkIndex: i, totalChunks, data: b64.slice(i * chunkSize, (i + 1) * chunkSize) },
      {}
    )
  }
  const chunkExported = (await handlers.get('avatars.exportApng')!(
    { uploadId: 'u1', avatarId: 'gemini', themeId: 'emerald', fps: 12 },
    {}
  )) as { ok: boolean; apngBase64: string; frameCount: number }
  assert.equal(chunkExported.ok, true)
  assert.equal(chunkExported.frameCount, 2)
  assert.equal(validateApng(Buffer.from(chunkExported.apngBase64, 'base64')).valid, true)

  const prefRes = (await handlers.get('avatars.savePreference')!(
    { lang: 'en', previewSize: 64, mode: 'static' },
    {}
  )) as { ok: boolean; prefs: { lang: string; previewSize: number; mode: string } }
  assert.equal(prefRes.ok, true)
  assert.equal(prefRes.prefs.lang, 'en')
  assert.equal(prefRes.prefs.previewSize, 64)
  assert.equal(prefRes.prefs.mode, 'static')

  // Test stageFrame -> exportApng with 2 small frames
  const pngA = encodeStaticPng(makeSyntheticFrame(32, 32, 0), 32, 32).toString('base64')
  const pngB = encodeStaticPng(makeSyntheticFrame(32, 32, 6), 32, 32).toString('base64')
  await handlers.get('avatars.stageFrame')!({ sessionId: 's1', index: 0, pngBase64: pngA }, {})
  await handlers.get('avatars.stageFrame')!({ sessionId: 's1', index: 1, pngBase64: pngB }, {})
  const exported = (await handlers.get('avatars.exportApng')!({ sessionId: 's1', fps: 12 }, {})) as {
    ok: boolean
    apngBase64: string
    frameCount: number
  }
  assert.equal(exported.ok, true)
  assert.equal(exported.frameCount, 2)
  const check = validateApng(Buffer.from(exported.apngBase64, 'base64'))
  assert.equal(check.valid, true)
})
