import assert from 'node:assert/strict'
import test from 'node:test'
import { decodePngToRgba, encodeApng, parsePngChunks, validateApng } from './apng-encoder.ts'
import { COLOR_THEMES, extractStaticPngFromApng, recolorIndexedPng } from './apng-recolor.ts'

function makeChromaticTestFrames(w: number, h: number, count = 4): Uint8Array[] {
  const frames: Uint8Array[] = []
  for (let f = 0; f < count; f++) {
    const rgba = new Uint8Array(w * h * 4)
    const cx = w / 2 + Math.cos((f / count) * Math.PI * 2) * 14
    const cy = h / 2 + Math.sin((f / count) * Math.PI * 2) * 14
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const dx = x - cx
        const dy = y - cy
        const d2 = dx * dx + dy * dy
        if (d2 < 8 * 8) {
          // Pure white highlight
          rgba[i] = 250
          rgba[i + 1] = 252
          rgba[i + 2] = 255
          rgba[i + 3] = 255
        } else if (d2 < 26 * 26) {
          // Vivid chromatic blue-violet
          rgba[i] = 96
          rgba[i + 1] = 114
          rgba[i + 2] = 235
          rgba[i + 3] = 255
        } else {
          // Deep dark background
          rgba[i] = 12
          rgba[i + 1] = 14
          rgba[i + 2] = 28
          rgba[i + 3] = 255
        }
      }
    }
    frames.push(rgba)
  }
  return frames
}

function makeMonoTestFrames(w: number, h: number, count = 4): Uint8Array[] {
  const frames: Uint8Array[] = []
  for (let f = 0; f < count; f++) {
    const rgba = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const dx = x - w / 2
        const dy = y - h / 2
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < 14) {
          // Pure white stark mark
          rgba[i] = 255
          rgba[i + 1] = 255
          rgba[i + 2] = 255
          rgba[i + 3] = 255
        } else if (dist < 30) {
          // Mid-dark aura ring
          rgba[i] = 56
          rgba[i + 1] = 64
          rgba[i + 2] = 78
          rgba[i + 3] = 255
        } else {
          // Near-black background
          rgba[i] = 6
          rgba[i + 1] = 7
          rgba[i + 2] = 10
          rgba[i + 3] = 255
        }
      }
    }
    frames.push(rgba)
  }
  return frames
}

test('recolorIndexedPng preserves buffer for default theme and recolors PLTE with valid CRCs across all 8 palettes', () => {
  const master = encodeApng(makeChromaticTestFrames(96, 96), { width: 96, height: 96, fps: 12 }).buffer
  const origChunks = parsePngChunks(master)
  const origPlte = origChunks.find((c) => c.type === 'PLTE')!.data

  const def = recolorIndexedPng(master, 'default', 'gemini')
  assert.deepEqual(def, master)

  for (const theme of COLOR_THEMES) {
    if (theme.id === 'default') continue
    const t0 = performance.now()
    const recolored = recolorIndexedPng(master, theme.id, 'gemini')
    const elapsed = performance.now() - t0
    assert.ok(elapsed < 50, `Expected fast recolor for ${theme.id}, got ${elapsed.toFixed(2)}ms`)

    const valid = validateApng(recolored)
    assert.equal(valid.valid, true, `${theme.id} invalid APNG: ${valid.errors.join(', ')}`)

    const chunks = parsePngChunks(recolored)
    assert.ok(chunks.every((c) => c.crcValid), `All chunks must have valid CRC for ${theme.id}`)

    const newPlte = chunks.find((c) => c.type === 'PLTE')!.data
    assert.equal(newPlte.length, origPlte.length)
    assert.notDeepEqual(newPlte, origPlte, `PLTE should change for ${theme.id}`)
    // Slot 0 transparent must remain unchanged
    assert.deepEqual(newPlte.subarray(0, 3), origPlte.subarray(0, 3))
  }
})

test('recolorIndexedPng keeps stark white and deep black crisp on monochrome avatars while tinting mid-dark aura', () => {
  const master = encodeApng(makeMonoTestFrames(96, 96), { width: 96, height: 96, fps: 12 }).buffer
  const origDecoded = decodePngToRgba(extractStaticPngFromApng(master))
  const recolored = recolorIndexedPng(master, 'emerald', 'grok')
  assert.equal(validateApng(recolored).valid, true)

  const recDecoded = decodePngToRgba(extractStaticPngFromApng(recolored))
  // Center pixel is pure white highlight -> should remain pure white
  const centerIdx = (48 * 96 + 48) * 4
  assert.ok(recDecoded.rgba[centerIdx] > 235)
  assert.ok(recDecoded.rgba[centerIdx + 1] > 235)
  assert.ok(recDecoded.rgba[centerIdx + 2] > 235)

  // Corner pixel is deep black -> should stay very dark
  assert.ok(recDecoded.rgba[0] < 20)
  assert.ok(recDecoded.rgba[1] < 20)
  assert.ok(recDecoded.rgba[2] < 20)

  // Aura ring pixel (offset 22px from center) should be tinted greener than original
  const auraIdx = (48 * 96 + 70) * 4
  const origG = origDecoded.rgba[auraIdx + 1]
  const recG = recDecoded.rgba[auraIdx + 1]
  const recR = recDecoded.rgba[auraIdx]
  assert.ok(recG > origG || recG > recR, 'Emerald aura should emphasize green channel')
})

test('extractStaticPngFromApng produces valid standard static PNG with pixel-identical Frame 0', () => {
  const master = encodeApng(makeChromaticTestFrames(96, 96), { width: 96, height: 96, fps: 12 }).buffer
  const staticPng = extractStaticPngFromApng(master)
  const chunks = parsePngChunks(staticPng)

  assert.deepEqual(
    chunks.map((c) => c.type),
    ['IHDR', 'PLTE', 'IDAT', 'IEND']
  )
  assert.ok(chunks.every((c) => c.crcValid))

  // Compare decoded pixels between APNG Frame 0 (IDAT) and extracted static PNG
  const fromApng = decodePngToRgba(master)
  const fromStatic = decodePngToRgba(staticPng)
  assert.equal(fromStatic.width, fromApng.width)
  assert.equal(fromStatic.height, fromApng.height)
  assert.deepEqual(fromStatic.rgba, fromApng.rgba)
})
