import { deflateSync, inflateSync } from 'node:zlib'

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC_TABLE[n] = c >>> 0
}

export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

export function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

export type ParsedChunk = {
  type: string
  data: Buffer
  crc: number
  crcValid: boolean
}

export function parsePngChunks(buf: Buffer): ParsedChunk[] {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature')
  }
  const chunks: ParsedChunk[] = []
  let offset = 8
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset)
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii')
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > buf.length) {
      throw new Error(`Truncated chunk: ${type}`)
    }
    const data = buf.subarray(dataStart, dataEnd)
    const crc = buf.readUInt32BE(dataEnd)
    const computed = crc32(buf.subarray(offset + 4, dataEnd))
    chunks.push({ type, data, crc, crcValid: crc === computed })
    offset = dataEnd + 4
    if (type === 'IEND') break
  }
  return chunks
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

export type DecodedPng = {
  width: number
  height: number
  rgba: Uint8Array
}

/** Decode standard non-interlaced 8-bit RGB/RGBA PNG (such as Canvas toDataURL output) to RGBA. */
export function decodePngToRgba(pngBuf: Buffer): DecodedPng {
  const chunks = parsePngChunks(pngBuf)
  const ihdr = chunks.find((c) => c.type === 'IHDR')
  if (!ihdr || ihdr.data.length !== 13) throw new Error('Missing or invalid IHDR')

  const width = ihdr.data.readUInt32BE(0)
  const height = ihdr.data.readUInt32BE(4)
  const bitDepth = ihdr.data[8]
  const colorType = ihdr.data[9]
  const interlace = ihdr.data[12]

  if (bitDepth !== 8) throw new Error(`Unsupported PNG bitDepth: ${bitDepth}`)
  if (interlace !== 0) throw new Error('Interlaced PNG is not supported')
  if (colorType !== 6 && colorType !== 2 && colorType !== 3) {
    throw new Error(`Unsupported PNG colorType: ${colorType}`)
  }

  const idatParts = chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)
  const raw = inflateSync(Buffer.concat(idatParts))
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1
  const stride = width * bpp
  const expectedLen = (stride + 1) * height
  if (raw.length < expectedLen) {
    throw new Error(`Inflated PNG length ${raw.length} < expected ${expectedLen}`)
  }

  const recon = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const srcRow = y * (stride + 1) + 1
    const dstRow = y * stride
    for (let x = 0; x < stride; x++) {
      const val = raw[srcRow + x]
      const a = x >= bpp ? recon[dstRow + x - bpp] : 0
      const b = y > 0 ? recon[dstRow - stride + x] : 0
      const c = y > 0 && x >= bpp ? recon[dstRow - stride + x - bpp] : 0
      let out = val
      if (filter === 1) out = (val + a) & 0xff
      else if (filter === 2) out = (val + b) & 0xff
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff
      else if (filter === 4) out = (val + paethPredictor(a, b, c)) & 0xff
      else if (filter !== 0) throw new Error(`Unknown PNG filter: ${filter}`)
      recon[dstRow + x] = out
    }
  }

  const rgba = new Uint8Array(width * height * 4)
  if (colorType === 6) {
    rgba.set(recon)
  } else if (colorType === 2) {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i]
      rgba[j + 1] = recon[i + 1]
      rgba[j + 2] = recon[i + 2]
      rgba[j + 3] = 255
    }
  } else {
    const plte = chunks.find((c) => c.type === 'PLTE')
    const trns = chunks.find((c) => c.type === 'tRNS')
    if (!plte) throw new Error('Indexed PNG missing PLTE')
    for (let i = 0; i < width * height; i++) {
      const idx = recon[i]
      rgba[i * 4] = plte.data[idx * 3] ?? 0
      rgba[i * 4 + 1] = plte.data[idx * 3 + 1] ?? 0
      rgba[i * 4 + 2] = plte.data[idx * 3 + 2] ?? 0
      rgba[i * 4 + 3] = trns && idx < trns.data.length ? trns.data[idx] : 255
    }
  }

  return { width, height, rgba }
}

/** Fast popularity + bit-depth quantization to <= maxColors opaque RGB entries. Index 0 is reserved transparent. */
function buildPalette(frames: Uint8Array[], maxColors: number): Uint8Array {
  const counts = new Map<number, number>()
  const sampleStride = Math.max(1, Math.floor((frames.length * (frames[0].length / 4)) / 180000))
  let pixelCounter = 0

  for (const frame of frames) {
    for (let i = 0; i < frame.length; i += 4) {
      if (pixelCounter++ % sampleStride !== 0) continue
      const r = frame[i] & 0xf8
      const g = frame[i + 1] & 0xf8
      const b = frame[i + 2] & 0xf8
      const key = (r << 16) | (g << 8) | b
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }

  // Sort by frequency, pick top entries while keeping diversity via coarse bucket cap
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const selected: number[] = []
  const used = new Set<number>()

  for (const [key] of sorted) {
    if (selected.length >= maxColors) break
    selected.push(key)
    used.add(key)
  }

  const palette = new Uint8Array((maxColors + 1) * 3)
  // Slot 0: transparent black
  for (let i = 0; i < selected.length; i++) {
    const key = selected[i]
    const off = (i + 1) * 3
    palette[off] = (key >> 16) & 0xff
    palette[off + 1] = (key >> 8) & 0xff
    palette[off + 2] = key & 0xff
  }
  return palette
}

function createColorLookup(palette: Uint8Array, colorCount: number) {
  const cache = new Map<number, number>()
  return (r: number, g: number, b: number): number => {
    const key = ((r & 0xf8) << 16) | ((g & 0xf8) << 8) | (b & 0xf8)
    const cached = cache.get(key)
    if (cached !== undefined) return cached

    let bestIdx = 1
    let bestDist = 0x7fffffff
    for (let i = 1; i <= colorCount; i++) {
      const off = i * 3
      const dr = r - palette[off]
      const dg = g - palette[off + 1]
      const db = b - palette[off + 2]
      const dist = dr * dr * 30 + dg * dg * 59 + db * db * 11
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = i
        if (dist === 0) break
      }
    }
    cache.set(key, bestIdx)
    return bestIdx
  }
}

function filterIndexedRows(indices: Uint8Array, width: number, height: number): Buffer {
  const out = Buffer.alloc((width + 1) * height)
  for (let y = 0; y < height; y++) {
    const dstRow = y * (width + 1)
    const srcRow = y * width
    out[dstRow] = 0 // Filter type None compresses best for paletted delta APNGs
    out.set(indices.subarray(srcRow, srcRow + width), dstRow + 1)
  }
  return out
}

export type EncodeApngOptions = {
  width: number
  height: number
  fps?: number
  delayNum?: number
  delayDen?: number
  targetMaxBytes?: number
  maxColors?: number
}

export type EncodeApngResult = {
  buffer: Buffer
  frameCount: number
  paletteSize: number
  diffThreshold: number
  sizeBytes: number
}

function encodeApngAttempt(
  frames: Uint8Array[],
  width: number,
  height: number,
  delayNum: number,
  delayDen: number,
  maxColors: number,
  diffThreshold: number
): Buffer {
  const palette = buildPalette(frames, maxColors)
  const paletteSlots = maxColors + 1
  const mapColor = createColorLookup(palette, maxColors)
  const pixelCount = width * height

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 3 // indexed color
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const plte = Buffer.from(palette.subarray(0, paletteSlots * 3))
  const trns = Buffer.from([0]) // Slot 0 is transparent

  const actl = Buffer.alloc(8)
  actl.writeUInt32BE(frames.length, 0)
  actl.writeUInt32BE(0, 4) // num_plays = 0 (infinite loop)

  const parts: Buffer[] = [
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('PLTE', plte),
    makeChunk('tRNS', trns),
    makeChunk('acTL', actl)
  ]

  let seq = 0
  let prevIdx: Uint8Array | null = null
  let prevRgb: Uint8Array | null = null
  const threshSq = diffThreshold * diffThreshold * 3

  for (let f = 0; f < frames.length; f++) {
    const rgba = frames[f]
    const indexed = new Uint8Array(pixelCount)
    const currRgb = new Uint8Array(pixelCount * 3)

    for (let p = 0; p < pixelCount; p++) {
      const r = rgba[p * 4]
      const g = rgba[p * 4 + 1]
      const b = rgba[p * 4 + 2]
      currRgb[p * 3] = r
      currRgb[p * 3 + 1] = g
      currRgb[p * 3 + 2] = b

      if (f > 0 && prevRgb && prevIdx) {
        const dr = r - prevRgb[p * 3]
        const dg = g - prevRgb[p * 3 + 1]
        const db = b - prevRgb[p * 3 + 2]
        if (dr * dr + dg * dg + db * db <= threshSq) {
          indexed[p] = 0 // Transparent delta (dispose=0, blend=1 OVER)
          continue
        }
        const mapped = mapColor(r, g, b)
        if (mapped === prevIdx[p]) {
          indexed[p] = 0
        } else {
          indexed[p] = mapped
        }
      } else {
        indexed[p] = mapColor(r, g, b)
      }
    }

    // Track canvas state after OVER composite
    if (!prevIdx) {
      prevIdx = new Uint8Array(indexed)
      prevRgb = new Uint8Array(currRgb)
    } else {
      for (let p = 0; p < pixelCount; p++) {
        if (indexed[p] !== 0) {
          prevIdx[p] = indexed[p]
          prevRgb![p * 3] = currRgb[p * 3]
          prevRgb![p * 3 + 1] = currRgb[p * 3 + 1]
          prevRgb![p * 3 + 2] = currRgb[p * 3 + 2]
        }
      }
    }

    const fctl = Buffer.alloc(26)
    fctl.writeUInt32BE(seq++, 0)
    fctl.writeUInt32BE(width, 4)
    fctl.writeUInt32BE(height, 8)
    fctl.writeUInt32BE(0, 12) // x_offset
    fctl.writeUInt32BE(0, 16) // y_offset
    fctl.writeUInt16BE(delayNum, 20)
    fctl.writeUInt16BE(delayDen, 22)
    fctl[24] = 0 // dispose_op = APNG_DISPOSE_OP_NONE
    fctl[25] = f === 0 ? 0 : 1 // blend_op: SOURCE for frame 0, OVER for delta frames
    parts.push(makeChunk('fcTL', fctl))

    const filtered = filterIndexedRows(indexed, width, height)
    const compressed = deflateSync(filtered, { level: 9 })

    if (f === 0) {
      parts.push(makeChunk('IDAT', compressed))
    } else {
      const fdatHeader = Buffer.alloc(4)
      fdatHeader.writeUInt32BE(seq++, 0)
      parts.push(makeChunk('fdAT', Buffer.concat([fdatHeader, compressed])))
    }
  }

  parts.push(makeChunk('IEND', Buffer.alloc(0)))
  return Buffer.concat(parts)
}

/**
 * Pure Node.js zero-dependency APNG encoder.
 * Auto-fits output <= targetMaxBytes (default 620KB) by stepping palette size & delta threshold.
 */
export function encodeApng(frames: Uint8Array[], opts: EncodeApngOptions): EncodeApngResult {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error('encodeApng requires at least 1 frame')
  }
  const { width, height } = opts
  const expectedFrameLen = width * height * 4
  for (let i = 0; i < frames.length; i++) {
    if (frames[i].length !== expectedFrameLen) {
      throw new Error(`Frame ${i} has length ${frames[i].length}, expected ${expectedFrameLen}`)
    }
  }

  const fps = opts.fps ?? 15
  const delayNum = opts.delayNum ?? 100
  const delayDen = opts.delayDen ?? Math.round(fps * 100)
  const targetMaxBytes = opts.targetMaxBytes ?? 620 * 1024
  const initialPalette = Math.min(255, Math.max(16, opts.maxColors ?? 255))

  const presets: Array<{ maxColors: number; diffThreshold: number }> = [
    { maxColors: initialPalette, diffThreshold: 0 },
    { maxColors: Math.min(initialPalette, 224), diffThreshold: 4 },
    { maxColors: Math.min(initialPalette, 192), diffThreshold: 6 },
    { maxColors: Math.min(initialPalette, 160), diffThreshold: 9 },
    { maxColors: Math.min(initialPalette, 128), diffThreshold: 12 },
    { maxColors: Math.min(initialPalette, 96), diffThreshold: 16 },
    { maxColors: Math.min(initialPalette, 64), diffThreshold: 22 }
  ]

  let bestBuf: Buffer | null = null
  let usedPalette = initialPalette
  let usedThreshold = 0

  for (const preset of presets) {
    const buf = encodeApngAttempt(
      frames,
      width,
      height,
      delayNum,
      delayDen,
      preset.maxColors,
      preset.diffThreshold
    )
    bestBuf = buf
    usedPalette = preset.maxColors
    usedThreshold = preset.diffThreshold
    if (buf.length <= targetMaxBytes) break
  }

  return {
    buffer: bestBuf!,
    frameCount: frames.length,
    paletteSize: usedPalette,
    diffThreshold: usedThreshold,
    sizeBytes: bestBuf!.length
  }
}

export type ApngValidation = {
  valid: boolean
  errors: string[]
  width: number
  height: number
  frameCount: number
  numPlays: number
  fctlCount: number
  fdatCount: number
  sizeBytes: number
}

export function validateApng(buf: Buffer): ApngValidation {
  const errors: string[] = []
  let width = 0
  let height = 0
  let frameCount = 0
  let numPlays = -1
  let fctlCount = 0
  let fdatCount = 0

  try {
    const chunks = parsePngChunks(buf)
    for (const c of chunks) {
      if (!c.crcValid) errors.push(`Invalid CRC on chunk ${c.type}`)
    }
    const ihdr = chunks.find((c) => c.type === 'IHDR')
    if (!ihdr || ihdr.data.length !== 13) {
      errors.push('Missing or invalid IHDR')
    } else {
      width = ihdr.data.readUInt32BE(0)
      height = ihdr.data.readUInt32BE(4)
      if (ihdr.data[9] !== 3) errors.push(`Expected colorType 3 (indexed), got ${ihdr.data[9]}`)
    }
    const actl = chunks.find((c) => c.type === 'acTL')
    if (!actl || actl.data.length !== 8) {
      errors.push('Missing or invalid acTL')
    } else {
      frameCount = actl.data.readUInt32BE(0)
      numPlays = actl.data.readUInt32BE(4)
    }
    const fctls = chunks.filter((c) => c.type === 'fcTL')
    fctlCount = fctls.length
    for (const fc of fctls) {
      if (fc.data.length !== 26) errors.push(`fcTL length ${fc.data.length} !== 26`)
    }
    fdatCount = chunks.filter((c) => c.type === 'fdAT').length
    if (!chunks.some((c) => c.type === 'PLTE')) errors.push('Missing PLTE')
    if (!chunks.some((c) => c.type === 'tRNS')) errors.push('Missing tRNS')
    if (!chunks.some((c) => c.type === 'IDAT')) errors.push('Missing IDAT')
    if (!chunks.some((c) => c.type === 'IEND')) errors.push('Missing IEND')
    if (fctlCount !== frameCount) errors.push(`fcTL count (${fctlCount}) !== acTL frameCount (${frameCount})`)
    if (fdatCount !== Math.max(0, frameCount - 1)) {
      errors.push(`fdAT count (${fdatCount}) !== frameCount - 1 (${Math.max(0, frameCount - 1)})`)
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
  }

  return {
    valid: errors.length === 0,
    errors,
    width,
    height,
    frameCount,
    numPlays,
    fctlCount,
    fdatCount,
    sizeBytes: buf.length
  }
}

/** Encode a single 512x512 RGBA frame into a standard static PNG buffer. */
export function encodeStaticPng(rgba: Uint8Array, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  }
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0))
  ])
}
