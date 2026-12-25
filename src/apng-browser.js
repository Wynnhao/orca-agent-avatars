/*
 * Browser-side zero-dependency 512x512 indexed delta APNG encoder.
 * Uses native CompressionStream('deflate') so panel -> worker IPC only ever
 * transfers compact <=620KB APNGs in <=40KB chunks (20x smaller than raw PNGs).
 */
(function (root) {
  'use strict';

  const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function writeU32(arr, offset, val) {
    arr[offset] = (val >>> 24) & 0xff;
    arr[offset + 1] = (val >>> 16) & 0xff;
    arr[offset + 2] = (val >>> 8) & 0xff;
    arr[offset + 3] = val & 0xff;
  }

  function writeU16(arr, offset, val) {
    arr[offset] = (val >>> 8) & 0xff;
    arr[offset + 1] = val & 0xff;
  }

  function makeChunk(type, data) {
    const out = new Uint8Array(12 + data.length);
    writeU32(out, 0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    const crcVal = crc32(out.subarray(4, 8 + data.length));
    writeU32(out, 8 + data.length, crcVal);
    return out;
  }

  function concatUint8(parts) {
    let total = 0;
    for (let i = 0; i < parts.length; i++) total += parts[i].length;
    const out = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < parts.length; i++) {
      out.set(parts[i], off);
      off += parts[i].length;
    }
    return out;
  }

  async function deflateBytes(bytes) {
    if (typeof CompressionStream !== 'function') {
      throw new Error('CompressionStream is not available in this browser');
    }
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const reader = cs.readable.getReader();
    const chunks = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return concatUint8(chunks);
  }

  function buildPalette(frames, maxColors) {
    const counts = new Map();
    const sampleStride = Math.max(1, Math.floor((frames.length * (frames[0].length / 4)) / 180000));
    let pixelCounter = 0;

    for (let f = 0; f < frames.length; f++) {
      const frame = frames[f];
      for (let i = 0; i < frame.length; i += 4) {
        if (pixelCounter++ % sampleStride !== 0) continue;
        const r = frame[i] & 0xf8;
        const g = frame[i + 1] & 0xf8;
        const b = frame[i + 2] & 0xf8;
        const key = (r << 16) | (g << 8) | b;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }

    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const palette = new Uint8Array((maxColors + 1) * 3);
    // Slot 0 reserved transparent black
    const limit = Math.min(maxColors, sorted.length);
    for (let i = 0; i < limit; i++) {
      const key = sorted[i][0];
      const off = (i + 1) * 3;
      palette[off] = (key >> 16) & 0xff;
      palette[off + 1] = (key >> 8) & 0xff;
      palette[off + 2] = key & 0xff;
    }
    return palette;
  }

  function createColorLookup(palette, colorCount) {
    const cache = new Map();
    return function (r, g, b) {
      const key = ((r & 0xf8) << 16) | ((g & 0xf8) << 8) | (b & 0xf8);
      const cached = cache.get(key);
      if (cached !== undefined) return cached;

      let bestIdx = 1;
      let bestDist = 0x7fffffff;
      for (let i = 1; i <= colorCount; i++) {
        const off = i * 3;
        const dr = r - palette[off];
        const dg = g - palette[off + 1];
        const db = b - palette[off + 2];
        const dist = dr * dr * 30 + dg * dg * 59 + db * db * 11;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
          if (dist === 0) break;
        }
      }
      cache.set(key, bestIdx);
      return bestIdx;
    };
  }

  function filterIndexedRows(indices, width, height) {
    const out = new Uint8Array((width + 1) * height);
    for (let y = 0; y < height; y++) {
      const dstRow = y * (width + 1);
      const srcRow = y * width;
      out[dstRow] = 0;
      out.set(indices.subarray(srcRow, srcRow + width), dstRow + 1);
    }
    return out;
  }

  async function encodeAttempt(frames, width, height, delayNum, delayDen, maxColors, diffThreshold) {
    const palette = buildPalette(frames, maxColors);
    const mapColor = createColorLookup(palette, maxColors);
    const pixelCount = width * height;

    const ihdr = new Uint8Array(13);
    writeU32(ihdr, 0, width);
    writeU32(ihdr, 4, height);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 3; // indexed color

    const trns = new Uint8Array([0]);
    const actl = new Uint8Array(8);
    writeU32(actl, 0, frames.length);
    writeU32(actl, 4, 0); // infinite loop

    const parts = [
      PNG_SIG,
      makeChunk('IHDR', ihdr),
      makeChunk('PLTE', palette),
      makeChunk('tRNS', trns),
      makeChunk('acTL', actl)
    ];

    let seq = 0;
    let prevIdx = null;
    let prevRgb = null;
    const threshSq = diffThreshold * diffThreshold * 3;

    for (let f = 0; f < frames.length; f++) {
      const rgba = frames[f];
      const indexed = new Uint8Array(pixelCount);
      const currRgb = new Uint8Array(pixelCount * 3);

      for (let p = 0; p < pixelCount; p++) {
        const r = rgba[p * 4];
        const g = rgba[p * 4 + 1];
        const b = rgba[p * 4 + 2];
        currRgb[p * 3] = r;
        currRgb[p * 3 + 1] = g;
        currRgb[p * 3 + 2] = b;

        if (f > 0 && prevRgb && prevIdx) {
          const dr = r - prevRgb[p * 3];
          const dg = g - prevRgb[p * 3 + 1];
          const db = b - prevRgb[p * 3 + 2];
          if (dr * dr + dg * dg + db * db <= threshSq) {
            indexed[p] = 0;
            continue;
          }
          const mapped = mapColor(r, g, b);
          indexed[p] = mapped === prevIdx[p] ? 0 : mapped;
        } else {
          indexed[p] = mapColor(r, g, b);
        }
      }

      if (!prevIdx) {
        prevIdx = new Uint8Array(indexed);
        prevRgb = new Uint8Array(currRgb);
      } else {
        for (let p = 0; p < pixelCount; p++) {
          if (indexed[p] !== 0) {
            prevIdx[p] = indexed[p];
            prevRgb[p * 3] = currRgb[p * 3];
            prevRgb[p * 3 + 1] = currRgb[p * 3 + 1];
            prevRgb[p * 3 + 2] = currRgb[p * 3 + 2];
          }
        }
      }

      const fctl = new Uint8Array(26);
      writeU32(fctl, 0, seq++);
      writeU32(fctl, 4, width);
      writeU32(fctl, 8, height);
      writeU32(fctl, 12, 0);
      writeU32(fctl, 16, 0);
      writeU16(fctl, 20, delayNum);
      writeU16(fctl, 22, delayDen);
      fctl[24] = 0; // dispose NONE
      fctl[25] = f === 0 ? 0 : 1; // SOURCE for frame 0, OVER for delta frames
      parts.push(makeChunk('fcTL', fctl));

      const filtered = filterIndexedRows(indexed, width, height);
      const compressed = await deflateBytes(filtered);

      if (f === 0) {
        parts.push(makeChunk('IDAT', compressed));
      } else {
        const fdat = new Uint8Array(4 + compressed.length);
        writeU32(fdat, 0, seq++);
        fdat.set(compressed, 4);
        parts.push(makeChunk('fdAT', fdat));
      }
    }

    parts.push(makeChunk('IEND', new Uint8Array(0)));
    return concatUint8(parts);
  }

  async function encodeApngBrowser(frames, opts) {
    const width = opts.width || 512;
    const height = opts.height || 512;
    const fps = opts.fps || 15;
    const delayNum = opts.delayNum || 100;
    const delayDen = opts.delayDen || Math.round(fps * 100);
    const targetMaxBytes = opts.targetMaxBytes || 620 * 1024;
    const initialPalette = Math.min(255, Math.max(16, opts.maxColors || 255));

    const presets = [
      { maxColors: initialPalette, diffThreshold: 0 },
      { maxColors: Math.min(initialPalette, 224), diffThreshold: 4 },
      { maxColors: Math.min(initialPalette, 192), diffThreshold: 6 },
      { maxColors: Math.min(initialPalette, 160), diffThreshold: 9 },
      { maxColors: Math.min(initialPalette, 128), diffThreshold: 12 },
      { maxColors: Math.min(initialPalette, 96), diffThreshold: 16 },
      { maxColors: Math.min(initialPalette, 64), diffThreshold: 22 }
    ];

    let bestBuf = null;
    for (let i = 0; i < presets.length; i++) {
      const p = presets[i];
      bestBuf = await encodeAttempt(frames, width, height, delayNum, delayDen, p.maxColors, p.diffThreshold);
      if (bestBuf.length <= targetMaxBytes) {
        return { bytes: bestBuf, paletteSize: p.maxColors, diffThreshold: p.diffThreshold };
      }
    }
    const last = presets[presets.length - 1];
    return { bytes: bestBuf, paletteSize: last.maxColors, diffThreshold: last.diffThreshold };
  }

  root.AgentApngBrowser = { encodeApngBrowser };
})(typeof window !== 'undefined' ? window : globalThis);
