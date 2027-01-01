// Keep only what an image needs to display. Phone photos carry GPS, device names,
// comments and even a short film with sound, and an anonymous poster shouldn't
// publish where they stood. Container-level only (no re-encode), so pixels are
// byte-identical. Every format is an ALLOWLIST: a block we don't know is dropped,
// and so is everything after the end of the image. The ICC colour profile stays.
// Returns null when no image is left (only a signature, or cut before the pixels).

const cat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) out.set(p, (o += p.length) - p.length);
  return out;
};
const ascii = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

// EXIF Orientation (tag 0x0112) from an APP1 body, or 0 if absent/unreadable.
function orientation(body: Uint8Array): number {
  if (ascii(body, 0) !== "Exif") return 0;
  try {
    const t = new DataView(body.buffer, body.byteOffset + 6, body.length - 6);
    const le = t.getUint8(0) === 0x49; // "II"
    const ifd = t.getUint32(4, le);
    const n = t.getUint16(ifd, le);
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + 12 * k;
      if (t.getUint16(e, le) === 0x0112) return t.getUint16(e + 8, le);
    }
  } catch {} // out-of-range offsets in a broken EXIF: treat as no orientation
  return 0;
}

// Minimal big-endian EXIF APP1 holding only Orientation, so rotated phone
// photos still display upright after the original EXIF is dropped.
const orientationApp1 = (o: number) =>
  new Uint8Array([
    0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, // APP1, len 34, "Exif\0\0"
    0x4d, 0x4d, 0, 42, 0, 0, 0, 8, // "MM", 42, IFD0 at 8
    0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, // 1 entry: Orientation SHORT = o
    0, 0, 0, 0, // no next IFD
  ]);

const starts = (b: Uint8Array, i: number, s: string) => {
  for (let k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false;
  return true;
};

// JFIF header without its optional embedded thumbnail (which can show the uncropped picture).
function jfif(seg: Uint8Array): Uint8Array {
  const s = seg.slice(0, 18);
  s.set([0, 16], 2); // segment length
  s.set([0, 0], 16); // thumbnail 0x0
  return s;
}

function stripJpeg(b: Uint8Array): Uint8Array | null {
  const out: Uint8Array[] = [b.subarray(0, 2)]; // SOI
  let orient = 0;
  let scans = 0;
  let i = 2;
  while (i + 1 < b.length) {
    const m = b[i + 1];
    if (b[i] !== 0xff || m === 0xff) { i++; continue; } // stray or fill byte: go to the next marker
    if (m === 0xd9) { out.push(b.subarray(i, i + 2)); break; } // EOI: a motion photo's film comes after it
    if (i + 4 > b.length) break;
    let end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (end < i + 4 || end > b.length) break;
    if (m === 0xda) {
      // Scan data runs to the next real marker: FF00 is a stuffed byte, FFD0-D7 are restarts.
      // A progressive file has several scans with tables (or comments) between them.
      while (end < b.length && !(b[end] === 0xff && end + 1 < b.length && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
      scans++;
      out.push(b.subarray(i, end));
    } else if ((m >= 0xc0 && m <= 0xcf) || (m >= 0xdb && m <= 0xdf)) out.push(b.subarray(i, end)); // frame + tables
    else if (m === 0xe0 && end - i >= 18 && starts(b, i + 4, "JFIF\0")) out.push(jfif(b.subarray(i, end)));
    else if (m === 0xe1) orient ||= orientation(b.subarray(i + 4, end));
    else if (m === 0xe2 && starts(b, i + 4, "ICC_PROFILE\0")) out.push(b.subarray(i, end));
    else if (m === 0xee && starts(b, i + 4, "Adobe")) out.push(b.subarray(i, end)); // CMYK/RGB decode needs it
    i = end;
  }
  if (!scans) return null;
  if (orient > 1 && orient <= 8) out.splice(out[1]?.[1] === 0xe0 ? 2 : 1, 0, orientationApp1(orient)); // after JFIF APP0
  return cat(out);
}

const PNG_KEEP = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "bKGD", "pHYs", // image
  "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "cICP", "mDCV", "cLLI", // colour
  "acTL", "fcTL", "fdAT", // animation
]);
function stripPng(b: Uint8Array): Uint8Array | null {
  const out: Uint8Array[] = [b.subarray(0, 8)];
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  let pixels = false;
  let i = 8;
  while (i + 12 <= b.length) {
    const end = i + 12 + v.getUint32(i);
    if (end > b.length) break;
    const type = ascii(b, i + 4);
    if (PNG_KEEP.has(type)) out.push(b.subarray(i, end));
    if (type === "IDAT") pixels = true;
    if (type === "IEND") break;
    i = end;
  }
  return pixels ? cat(out) : null;
}

const WEBP_KEEP = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP"]);
// Chunks in b[i, stop). An ANMF frame holds its own chunks after a 16-byte header.
function webpChunks(b: Uint8Array, i: number, stop: number): { out: Uint8Array[]; pixels: boolean } {
  const out: Uint8Array[] = [];
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  let pixels = false;
  while (i + 8 <= stop) {
    const size = v.getUint32(i + 4, true);
    const end = i + 8 + size;
    if (end > stop) break;
    const type = ascii(b, i);
    const next = end + (size & 1);
    if (type === "ANMF" && size >= 16) {
      const inner = webpChunks(b, i + 24, end);
      const c = cat([b.subarray(i, i + 24), ...inner.out]);
      new DataView(c.buffer).setUint32(4, c.length - 8, true);
      out.push(c);
      pixels ||= inner.pixels;
    } else if (WEBP_KEEP.has(type)) {
      const c = b.slice(i, end);
      if (type === "VP8X") c[8] &= ~(0x08 | 0x04); // clear EXIF + XMP flags
      out.push(c);
      if (size & 1) out.push(new Uint8Array(1)); // pad byte, always 0
      if (type === "VP8 " || type === "VP8L") pixels = true;
    }
    i = next;
  }
  return { out, pixels };
}
function stripWebp(b: Uint8Array): Uint8Array | null {
  const stop = Math.min(b.length, 8 + new DataView(b.buffer, b.byteOffset, b.length).getUint32(4, true));
  const { out, pixels } = webpChunks(b, 12, stop);
  if (!pixels) return null;
  const r = cat([b.subarray(0, 12), ...out]);
  new DataView(r.buffer).setUint32(4, r.length - 8, true); // RIFF size
  return r;
}

// End of a GIF sub-block chain starting at i, or -1 when it runs past the file.
function gifBlocksEnd(b: Uint8Array, i: number): number {
  while (i < b.length) {
    if (b[i] === 0) return i + 1;
    i += 1 + b[i];
  }
  return -1;
}
const gifTable = (flags: number) => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
function stripGif(b: Uint8Array): Uint8Array | null {
  let i = 13 + gifTable(b[10]); // header, screen descriptor, global colours
  const out: Uint8Array[] = [b.subarray(0, i)];
  let frames = 0;
  while (i < b.length) {
    if (b[i] === 0x21) {
      const end = gifBlocksEnd(b, i + 2);
      if (end < 0) break;
      if (b[i + 1] === 0xf9) out.push(b.subarray(i, end)); // frame timing + transparency
      else if (b[i + 1] === 0xff && (starts(b, i + 3, "NETSCAPE2.0") || starts(b, i + 3, "ANIMEXTS1.0")) && b[i + 14] === 3)
        out.push(b.subarray(i, i + 18), new Uint8Array(1)); // loop count only
      i = end;
    } else if (b[i] === 0x2c) {
      const end = gifBlocksEnd(b, i + 11 + gifTable(b[i + 9])); // descriptor, local colours, LZW size
      if (end < 0) break;
      out.push(b.subarray(i, end));
      frames++;
      i = end;
    } else if (b[i] === 0) i++; // stray terminator, seen in the wild
    else break; // trailer (0x3B) or junk: the image is over
  }
  if (!frames) return null;
  out.push(new Uint8Array([0x3b]));
  return cat(out);
}

export function stripMeta(b: Uint8Array, ext: "jpg" | "png" | "webp" | "gif"): Uint8Array | null {
  if (ext === "jpg") return stripJpeg(b);
  if (ext === "png") return stripPng(b);
  if (ext === "webp") return stripWebp(b);
  return stripGif(b);
}
