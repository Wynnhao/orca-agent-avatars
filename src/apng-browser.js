/*
 * Browser-side zero-dependency 512x512 indexed delta APNG encoder,
 * instant PLTE color-theme recolorer, and static Frame-0 PNG extractor.
 * Uses native CompressionStream('deflate') so export works 100% locally
 * in the panel via window.orca.files.saveAs with zero large IPC payloads.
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

  const COLOR_THEMES = [
    { id: 'default', nameEn: 'Original', nameZh: '原版品牌色', swatchHex: '#64748B', targetHue: null },
    { id: 'emerald', nameEn: 'Emerald', nameZh: '翡翠绿', swatchHex: '#10B981', targetHue: 158 },
    { id: 'amber', nameEn: 'Amber Gold', nameZh: '琥珀金', swatchHex: '#F59E0B', targetHue: 38 },
    { id: 'coral', nameEn: 'Coral Red', nameZh: '珊瑚红', swatchHex: '#F43F5E', targetHue: 350 },
    { id: 'cyan', nameEn: 'Ice Cyan', nameZh: '冰海青', swatchHex: '#06B6D4', targetHue: 189 },
    { id: 'rose', nameEn: 'Sakura Rose', nameZh: '樱花粉', swatchHex: '#EC4899', targetHue: 325 },
    { id: 'violet', nameEn: 'Neon Violet', nameZh: '霓虹紫', swatchHex: '#8B5CF6', targetHue: 263 },
    { id: 'orange', nameEn: 'Electric Orange', nameZh: '电光橙', swatchHex: '#F97316', targetHue: 24 }
  ];

  const MONOCHROME_AVATARS = new Set(['grok', 'cursor', 'orca']);

  function readU32(arr, offset) {
    return (
      ((arr[offset] << 24) |
        (arr[offset + 1] << 16) |
        (arr[offset + 2] << 8) |
        arr[offset + 3]) >>>
      0
    );
  }

  function parsePngChunks(bytes) {
    const chunks = [];
    if (bytes.length < 8) return chunks;
    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const length = readU32(bytes, offset);
      if (offset + 12 + length > bytes.length) break;
      const type = String.fromCharCode(
        bytes[offset + 4],
        bytes[offset + 5],
        bytes[offset + 6],
        bytes[offset + 7]
      );
      const data = bytes.subarray(offset + 8, offset + 8 + length);
      const storedCrc = readU32(bytes, offset + 8 + length);
      const calcCrc = crc32(bytes.subarray(offset + 4, offset + 8 + length));
      chunks.push({ type, data, crcValid: storedCrc === calcCrc });
      offset += 12 + length;
      if (type === 'IEND') break;
    }
    return chunks;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) * 0.5;
    let h = 0;
    let s = 0;
    const d = max - min;
    if (d > 1e-6) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) {
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
      } else if (max === gn) {
        h = (bn - rn) / d + 2;
      } else {
        h = (rn - gn) / d + 4;
      }
      h *= 60;
    }
    return [h, s, l];
  }

  function hueToRgb(p, q, t) {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  }

  function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sc = Math.max(0, Math.min(1, s));
    const lc = Math.max(0, Math.min(1, l));
    if (sc <= 1e-6) {
      const v = Math.round(lc * 255);
      return [v, v, v];
    }
    const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
    const p = 2 * lc - q;
    return [
      Math.round(hueToRgb(p, q, hn + 1 / 3) * 255),
      Math.round(hueToRgb(p, q, hn) * 255),
      Math.round(hueToRgb(p, q, hn - 1 / 3) * 255)
    ];
  }

  function shortestHueDelta(h, anchor) {
    let d = ((h - anchor + 540) % 360) - 180;
    if (d < -180) d += 360;
    return d;
  }

  function findAnchorHue(plte) {
    let sumCos = 0;
    let sumSin = 0;
    for (let i = 3; i + 2 < plte.length; i += 3) {
      const [h, s, l] = rgbToHsl(plte[i], plte[i + 1], plte[i + 2]);
      if (s < 0.14 || l < 0.08 || l > 0.9) continue;
      const w = s * (1 - Math.abs(l - 0.5) * 1.4);
      const rad = (h * Math.PI) / 180;
      sumCos += Math.cos(rad) * w;
      sumSin += Math.sin(rad) * w;
    }
    if (sumCos * sumCos + sumSin * sumSin < 1e-6) return 0;
    return ((Math.atan2(sumSin, sumCos) * 180) / Math.PI + 360) % 360;
  }

  function recolorIndexedPngBrowser(apngBytes, themeId, avatarId) {
    if (!themeId || themeId === 'default') return new Uint8Array(apngBytes);
    const theme = COLOR_THEMES.find((t) => t.id === themeId);
    if (!theme || theme.targetHue === null) return new Uint8Array(apngBytes);
    const targetHue = theme.targetHue;
    const isMono = MONOCHROME_AVATARS.has(String(avatarId || '').toLowerCase());
    const chunks = parsePngChunks(apngBytes);
    const parts = [PNG_SIG];

    for (let c = 0; c < chunks.length; c++) {
      const chunk = chunks[c];
      if (chunk.type !== 'PLTE') {
        parts.push(makeChunk(chunk.type, chunk.data));
        continue;
      }
      const src = chunk.data;
      const out = new Uint8Array(src);
      const anchorHue = isMono ? 0 : findAnchorHue(src);

      for (let i = 3; i + 2 < src.length; i += 3) {
        const r = src[i];
        const g = src[i + 1];
        const b = src[i + 2];
        const [h, s, l] = rgbToHsl(r, g, b);

        if (isMono) {
          if (l > 0.85 || l < 0.06) {
            out[i] = r; out[i + 1] = g; out[i + 2] = b;
            continue;
          }
          const midWeight = l < 0.14
            ? (l - 0.06) / 0.08
            : l > 0.60
              ? (0.85 - l) / 0.25
              : 1;
          const auraSat = Math.max(0.45 * midWeight, Math.min(0.70, 0.45 + 0.25 * midWeight));
          const finalSat = l > 0.72 ? Math.min(auraSat, 0.35) : auraSat;
          const boostedL = l < 0.22 ? Math.min(0.28, l + 0.04 * midWeight) : l;
          const [nr, ng, nb] = hslToRgb(targetHue, finalSat, boostedL);
          out[i] = nr; out[i + 1] = ng; out[i + 2] = nb;
        } else {
          if (s < 0.08 || l > 0.94 || l < 0.04) {
            out[i] = r; out[i + 1] = g; out[i + 2] = b;
            continue;
          }
          const delta = shortestHueDelta(h, anchorHue);
          const newH = (targetHue + delta * 0.58 + 360) % 360;
          const newS = Math.min(0.95, Math.max(s, s < 0.45 ? s * 1.12 : s));
          let newL = l;
          if (themeId === 'amber' && l > 0.42 && l < 0.72) newL = Math.min(0.76, l + 0.04);
          if (themeId === 'violet' && l < 0.25) newL = Math.min(0.32, l + 0.03);
          const [nr, ng, nb] = hslToRgb(newH, newS, newL);
          out[i] = nr; out[i + 1] = ng; out[i + 2] = nb;
        }
      }
      parts.push(makeChunk('PLTE', out));
    }

    return concatUint8(parts);
  }

  function extractStaticPngFromApngBrowser(apngBytes) {
    const chunks = parsePngChunks(apngBytes);
    const parts = [PNG_SIG];
    let sawIhdr = false, sawPlte = false, sawIdat = false, sawIend = false;
    for (let c = 0; c < chunks.length; c++) {
      const chunk = chunks[c];
      if (chunk.type === 'IHDR') {
        parts.push(makeChunk('IHDR', chunk.data));
        sawIhdr = true;
      } else if (chunk.type === 'PLTE') {
        parts.push(makeChunk('PLTE', chunk.data));
        sawPlte = true;
      } else if (chunk.type === 'IDAT') {
        parts.push(makeChunk('IDAT', chunk.data));
        sawIdat = true;
      } else if (chunk.type === 'IEND') {
        parts.push(makeChunk('IEND', new Uint8Array(0)));
        sawIend = true;
        break;
      }
    }
    if (!sawIhdr || !sawPlte || !sawIdat || !sawIend) {
      throw new Error('APNG missing required static PNG chunks (IHDR/PLTE/IDAT/IEND)');
    }
    return concatUint8(parts);
  }

  root.AgentApngBrowser = {
    encodeApngBrowser,
    recolorIndexedPngBrowser,
    extractStaticPngFromApngBrowser,
    parsePngChunks,
    COLOR_THEMES
  };
})(typeof window !== 'undefined' ? window : globalThis);
