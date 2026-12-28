/*!
 * 0xKit — pure tool logic (no DOM). Works in the browser as `window.Kit`
 * and in Node via `require('./kit.js')` for tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Kit = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const ok = (value) => ({ ok: true, value });
  const err = (error) => ({ ok: false, error: String((error && error.message) || error) });

  /* ------------------------------------------------------------------ */
  /* Bytes / Base64 helpers                                              */
  /* ------------------------------------------------------------------ */

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }

  function normalizeBase64(text, urlSafe) {
    let s = String(text).replace(/\s+/g, '');
    if (urlSafe || s.includes('-') || s.includes('_')) {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
    }
    s = s.replace(/=+$/, '');
    if (!/^[A-Za-z0-9+/]*$/.test(s)) return null;
    const pad = s.length % 4;
    if (pad === 1) return null;
    return s + (pad ? '='.repeat(4 - pad) : '');
  }

  function encodeBase64(text, opts) {
    try {
      const urlSafe = !!(opts && opts.urlSafe);
      let out = bytesToBase64(encoder.encode(String(text)));
      if (urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return ok(out);
    } catch (e) {
      return err(e);
    }
  }

  function decodeBase64(text, opts) {
    try {
      const urlSafe = !!(opts && opts.urlSafe);
      const normalized = normalizeBase64(text, urlSafe);
      if (!normalized) return err('Invalid Base64 input');
      return ok(decoder.decode(base64ToBytes(normalized)));
    } catch (e) {
      return err('Invalid Base64 input');
    }
  }

  /* ------------------------------------------------------------------ */
  /* JSON                                                                */
  /* ------------------------------------------------------------------ */

  function sortValue(value) {
    if (Array.isArray(value)) return value.map(sortValue);
    if (value && typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value).sort()) out[key] = sortValue(value[key]);
      return out;
    }
    return value;
  }

  function formatJson(text, opts) {
    const indent = (opts && opts.indent !== undefined) ? opts.indent : 2;
    const sortKeys = !!(opts && opts.sortKeys);
    try {
      let parsed = JSON.parse(String(text));
      if (sortKeys) parsed = sortValue(parsed);
      return ok(JSON.stringify(parsed, null, indent));
    } catch (e) {
      return err(e);
    }
  }

  function minifyJson(text, opts) {
    try {
      let parsed = JSON.parse(String(text));
      if (opts && opts.sortKeys) parsed = sortValue(parsed);
      return ok(JSON.stringify(parsed));
    } catch (e) {
      return err(e);
    }
  }

  /* ------------------------------------------------------------------ */
  /* URL                                                                 */
  /* ------------------------------------------------------------------ */

  function encodeUrl(text, component) {
    try {
      const s = String(text);
      return ok(component === false ? encodeURI(s) : encodeURIComponent(s));
    } catch (e) {
      return err(e);
    }
  }

  function decodeUrl(text, component) {
    try {
      const s = String(text);
      return ok(component === false ? decodeURI(s) : decodeURIComponent(s));
    } catch (e) {
      return err('Invalid percent-encoding');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Hashing (WebCrypto)                                                 */
  /* ------------------------------------------------------------------ */

  function toHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashText(text, algorithm) {
    try {
      const algo = algorithm || 'SHA-256';
      const digest = await globalThis.crypto.subtle.digest(algo, encoder.encode(String(text)));
      return ok(toHex(new Uint8Array(digest)));
    } catch (e) {
      return err(e);
    }
  }

  async function hashAll(text) {
    const algos = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
    const out = {};
    for (const algo of algos) {
      const res = await hashText(text, algo);
      if (!res.ok) return res;
      out[algo.toLowerCase()] = res.value;
    }
    return ok(out);
  }

  /* ------------------------------------------------------------------ */
  /* JWT                                                                 */
  /* ------------------------------------------------------------------ */

  function base64UrlToUtf8(part) {
    const normalized = normalizeBase64(part, true);
    if (!normalized) throw new Error('Invalid base64url segment');
    return decoder.decode(base64ToBytes(normalized));
  }

  function decodeJwt(token, now) {
    const current = now === undefined ? Date.now() : now;
    if (typeof token !== 'string') return err('Token must be a string');
    const parts = token.trim().split('.');
    if (parts.length !== 3) return err('A JWT has three dot-separated parts');
    try {
      const header = JSON.parse(base64UrlToUtf8(parts[0]));
      const payload = JSON.parse(base64UrlToUtf8(parts[1]));
      const claims = {};
      for (const [key, label] of [['exp', 'Expires'], ['iat', 'Issued'], ['nbf', 'Not before']]) {
        if (typeof payload[key] === 'number') {
          const date = new Date(payload[key] * 1000);
          claims[key] = { label, raw: payload[key], iso: date.toISOString(), local: date.toString() };
        }
      }
      const expired = typeof payload.exp === 'number' ? current >= payload.exp * 1000 : null;
      const notYetValid = typeof payload.nbf === 'number' ? current < payload.nbf * 1000 : null;
      return ok({ header, payload, signature: parts[2], claims, expired, notYetValid });
    } catch (e) {
      return err('Invalid JWT: ' + e.message);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Random helpers                                                      */
  /* ------------------------------------------------------------------ */

  function randomBytes(n) {
    const buf = new Uint8Array(n);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }

  function randomInt(max) {
    if (!Number.isInteger(max) || max <= 0) return 0;
    const limit = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    let value;
    do {
      globalThis.crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }

  function uuidv4() {
    if (typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
    const b = randomBytes(16);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0'));
    return [h.slice(0, 4).join(''), h.slice(4, 6).join(''), h.slice(6, 8).join(''), h.slice(8, 10).join(''), h.slice(10).join('')].join('-');
  }

  function generateUuids(count, uppercase) {
    const n = Math.min(1000, Math.max(1, Math.floor(Number(count) || 1)));
    const out = [];
    for (let i = 0; i < n; i++) {
      const id = uuidv4();
      out.push(uppercase ? id.toUpperCase() : id);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Passwords                                                           */
  /* ------------------------------------------------------------------ */

  const CHARSETS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.?/~',
  };
  const AMBIGUOUS = new Set('Il1O0o|`\'"');

  function passwordAlphabet(opts) {
    const o = opts || {};
    let pool = '';
    for (const key of ['lower', 'upper', 'digits', 'symbols']) {
      if (o[key] !== false) pool += CHARSETS[key];
    }
    if (o.excludeAmbiguous) pool = Array.from(pool).filter((c) => !AMBIGUOUS.has(c)).join('');
    return pool;
  }

  function entropyBits(length, poolSize) {
    if (!length || !poolSize || poolSize < 2) return 0;
    return Math.round(length * Math.log2(poolSize) * 10) / 10;
  }

  function passwordStrength(bits) {
    if (bits < 40) return { label: 'Weak', level: 1 };
    if (bits < 70) return { label: 'Fair', level: 2 };
    if (bits < 110) return { label: 'Strong', level: 3 };
    return { label: 'Elite', level: 4 };
  }

  function generatePassword(opts) {
    const o = Object.assign({ length: 20, lower: true, upper: true, digits: true, symbols: true, excludeAmbiguous: false }, opts || {});
    const length = Math.max(1, Math.min(256, Math.floor(Number(o.length) || 20)));
    const sets = [];
    for (const key of ['lower', 'upper', 'digits', 'symbols']) {
      if (o[key] !== false) {
        let set = CHARSETS[key];
        if (o.excludeAmbiguous) set = Array.from(set).filter((c) => !AMBIGUOUS.has(c)).join('');
        if (set) sets.push(set);
      }
    }
    if (!sets.length) return err('Select at least one character set');
    const pool = sets.join('');
    const chars = [];
    if (length >= sets.length) {
      for (const set of sets) chars.push(set[randomInt(set.length)]);
    }
    while (chars.length < length) chars.push(pool[randomInt(pool.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return ok(chars.join(''));
  }

  /* ------------------------------------------------------------------ */
  /* Timestamps                                                          */
  /* ------------------------------------------------------------------ */

  function relativeTime(targetMs, nowMs) {
    const now = nowMs === undefined ? Date.now() : nowMs;
    const diff = targetMs - now;
    const abs = Math.abs(diff);
    if (abs < 1000) return 'just now';
    const units = [
      ['year', 31557600000], ['month', 2629800000], ['week', 604800000],
      ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000],
    ];
    for (const [name, size] of units) {
      if (abs >= size) {
        const value = Math.round(abs / size);
        const plural = value === 1 ? name : name + 's';
        return diff < 0 ? `${value} ${plural} ago` : `in ${value} ${plural}`;
      }
    }
    return 'just now';
  }

  function convertTimestamp(input, nowMs) {
    const raw = String(input === undefined || input === null ? '' : input).trim();
    if (!raw) return err('Enter a Unix timestamp or a date string');
    let ms;
    if (/^-?\d+(\.\d+)?$/.test(raw)) {
      const n = Number(raw);
      ms = Math.abs(n) >= 1e11 ? n : n * 1000;
    } else {
      const parsed = Date.parse(raw);
      if (Number.isNaN(parsed)) return err('Could not parse date: ' + raw);
      ms = parsed;
    }
    if (!Number.isFinite(ms)) return err('Timestamp out of range');
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) return err('Invalid date');
    return ok({
      unixSeconds: Math.floor(ms / 1000),
      unixMillis: Math.round(ms),
      iso: date.toISOString(),
      utc: date.toUTCString(),
      local: date.toString(),
      relative: relativeTime(ms, nowMs),
    });
  }

  /* ------------------------------------------------------------------ */
  /* Regex                                                               */
  /* ------------------------------------------------------------------ */

  function runRegex(pattern, flags, text, maxMatches) {
    const limit = Math.max(1, Math.min(5000, maxMatches || 500));
    try {
      const re = new RegExp(pattern, flags || '');
      const source = String(text === undefined || text === null ? '' : text);
      const matches = [];
      const shape = (m) => ({
        index: m.index,
        match: m[0],
        groups: m.slice(1).map((g) => (g === undefined ? null : g)),
        named: m.groups ? { ...m.groups } : null,
      });
      if (!re.global && !re.sticky) {
        const m = re.exec(source);
        if (m) matches.push(shape(m));
        return { ok: true, value: { matches, count: matches.length, truncated: false } };
      }
      let m;
      let truncated = false;
      while ((m = re.exec(source)) !== null) {
        if (matches.length >= limit) { truncated = true; break; }
        matches.push(shape(m));
        if (m[0] === '') {
          const codePoint = source.codePointAt(re.lastIndex);
          re.lastIndex += (re.unicode || re.unicodeSets) && codePoint > 0xffff ? 2 : 1;
        }
      }
      return { ok: true, value: { matches, count: matches.length, truncated } };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function regexWorkerSource() {
    // The worker gets the bundled matcher as code and every user value as message data.
    // A blob URL also works when the app is opened directly from disk.
    return `
      ${runRegex.toString()}
      self.onmessage = ({ data: { pattern, flags, text } }) => {
        const result = runRegex(pattern, flags, text);
        const highlight = result.ok && !flags.includes('g')
          ? runRegex(pattern, flags + 'g', text).value?.matches
          : result.value?.matches;
        self.postMessage({ result, highlight });
      };
    `;
  }

  /* ------------------------------------------------------------------ */
  /* Case conversion                                                     */
  /* ------------------------------------------------------------------ */

  function splitWords(text) {
    return String(text)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .replace(/[^A-Za-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function convertCase(text, mode) {
    const source = String(text === undefined || text === null ? '' : text);
    const words = splitWords(source);
    if (!words.length) return '';
    const lower = words.map((w) => w.toLowerCase());
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    switch (mode) {
      case 'upper': return source.toUpperCase();
      case 'lower': return source.toLowerCase();
      case 'title': return lower.map(cap).join(' ');
      case 'sentence': { const t = source.toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); }
      case 'camel': return lower[0] + lower.slice(1).map(cap).join('');
      case 'pascal': return lower.map(cap).join('');
      case 'snake': return lower.join('_');
      case 'kebab': return lower.join('-');
      case 'constant': return lower.join('_').toUpperCase();
      case 'dot': return lower.join('.');
      default: return source;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Line diff (LCS)                                                     */
  /* ------------------------------------------------------------------ */

  function diffLines(a, b) {
    const left = String(a === undefined || a === null ? '' : a).split('\n');
    const right = String(b === undefined || b === null ? '' : b).split('\n');
    const n = left.length;
    const m = right.length;
    if (n * m > 4000000) return err('Text too large to diff (too many lines)');
    const width = m + 1;
    const dp = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * width + j] = left[i] === right[j]
          ? dp[(i + 1) * width + j + 1] + 1
          : Math.max(dp[(i + 1) * width + j], dp[i * width + j + 1]);
      }
    }
    const ops = [];
    let i = 0;
    let j = 0;
    const stats = { added: 0, removed: 0, unchanged: 0 };
    while (i < n && j < m) {
      if (left[i] === right[j]) { ops.push({ type: 'equal', line: left[i] }); stats.unchanged++; i++; j++; }
      else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) { ops.push({ type: 'del', line: left[i] }); stats.removed++; i++; }
      else { ops.push({ type: 'add', line: right[j] }); stats.added++; j++; }
    }
    while (i < n) { ops.push({ type: 'del', line: left[i++] }); stats.removed++; }
    while (j < m) { ops.push({ type: 'add', line: right[j++] }); stats.added++; }
    return ok({ ops, stats });
  }

  /* ------------------------------------------------------------------ */
  /* Base conversion (BigInt)                                            */
  /* ------------------------------------------------------------------ */

  const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

  function convertBase(value, fromBase, toBase, opts) {
    const fb = Number(fromBase);
    const tb = Number(toBase);
    if (!Number.isInteger(fb) || fb < 2 || fb > 36) return err('Input base must be between 2 and 36');
    if (!Number.isInteger(tb) || tb < 2 || tb > 36) return err('Output base must be between 2 and 36');
    let s = String(value === undefined || value === null ? '' : value).trim().toLowerCase();
    if (!s) return err('Enter a number');
    let negative = false;
    if (s[0] === '-') { negative = true; s = s.slice(1); }
    else if (s[0] === '+') s = s.slice(1);
    if (fb === 16) s = s.replace(/^0x/, '');
    if (fb === 2) s = s.replace(/^0b/, '');
    if (fb === 8) s = s.replace(/^0o/, '');
    s = s.replace(/[_\s]/g, '');
    if (!s) return err('Enter a number');
    let n = 0n;
    const base = BigInt(fb);
    for (const ch of s) {
      const d = DIGITS.indexOf(ch);
      if (d < 0 || d >= fb) return err(`Invalid digit "${ch}" for base ${fb}`);
      n = n * base + BigInt(d);
    }
    let out = '';
    if (n === 0n) out = '0';
    const outBase = BigInt(tb);
    while (n > 0n) {
      out = DIGITS[Number(n % outBase)] + out;
      n /= outBase;
    }
    if (negative && out !== '0') out = '-' + out;
    if (opts && opts.uppercase) out = out.toUpperCase();
    return ok(out);
  }

  /* ------------------------------------------------------------------ */
  /* Colors                                                              */
  /* ------------------------------------------------------------------ */

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let rgb;
    if (h < 60) rgb = [c, x, 0];
    else if (h < 120) rgb = [x, c, 0];
    else if (h < 180) rgb = [0, c, x];
    else if (h < 240) rgb = [0, x, c];
    else if (h < 300) rgb = [x, 0, c];
    else rgb = [c, 0, x];
    return rgb.map((v) => Math.round((v + m) * 255));
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }

  function parseColor(input) {
    if (typeof input !== 'string') return err('Enter a color');
    const s = input.trim().toLowerCase();
    let m;
    if ((m = /^#?([0-9a-f]{3})$/.exec(s))) {
      const [r, g, b] = m[1].split('').map((c) => parseInt(c + c, 16));
      return ok({ r, g, b });
    }
    if ((m = /^#?([0-9a-f]{6})$/.exec(s))) {
      const r = parseInt(m[1].slice(0, 2), 16);
      const g = parseInt(m[1].slice(2, 4), 16);
      const b = parseInt(m[1].slice(4, 6), 16);
      return ok({ r, g, b });
    }
    if ((m = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/.exec(s))) {
      const rgb = m.slice(1, 4).map(Number);
      if (rgb.some((v) => v > 255)) return err('RGB channels must be 0-255');
      return ok({ r: rgb[0], g: rgb[1], b: rgb[2] });
    }
    if ((m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/.exec(s))) {
      const [r, g, b] = hslToRgb(Number(m[1]), Number(m[2]), Number(m[3]));
      return ok({ r, g, b });
    }
    return err('Unsupported color - try #c2401f, rgb(194, 64, 31) or hsl(12, 72%, 44%)');
  }

  function relativeLuminance(rgb) {
    const lin = [rgb.r, rgb.g, rgb.b].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function contrastRatio(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  function wcag(ratio) {
    if (ratio >= 7) return { aa: true, aaa: true, label: 'AAA' };
    if (ratio >= 4.5) return { aa: true, aaa: false, label: 'AA' };
    if (ratio >= 3) return { aa: false, aaa: false, label: 'AA Large' };
    return { aa: false, aaa: false, label: 'Fail' };
  }

  function colorInfo(input) {
    const parsed = parseColor(input);
    if (!parsed.ok) return parsed;
    const { r, g, b } = parsed.value;
    const to2 = (v) => v.toString(16).padStart(2, '0');
    const [h, s, l] = rgbToHsl(r, g, b);
    const onBlack = contrastRatio({ r, g, b }, { r: 0, g: 0, b: 0 });
    const onWhite = contrastRatio({ r, g, b }, { r: 255, g: 255, b: 255 });
    return ok({
      r, g, b,
      hex: '#' + to2(r) + to2(g) + to2(b),
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: `hsl(${h}, ${s}%, ${l}%)`,
      luminance: relativeLuminance({ r, g, b }),
      onBlack: { ratio: Math.round(onBlack * 100) / 100, wcag: wcag(onBlack) },
      onWhite: { ratio: Math.round(onWhite * 100) / 100, wcag: wcag(onWhite) },
    });
  }

  /* ------------------------------------------------------------------ */
  /* Text stats                                                          */
  /* ------------------------------------------------------------------ */

  function textStats(text) {
    const s = String(text === undefined || text === null ? '' : text);
    const chars = Array.from(s).length;
    const charsNoSpaces = Array.from(s.replace(/\s/g, '')).length;
    const words = (s.trim().match(/\S+/g) || []).length;
    const lines = s === '' ? 0 : s.split(/\r\n|\r|\n/).length;
    const trimmed = s.trim();
    let sentences = 0;
    if (trimmed) {
      const sentenceMatches = trimmed.match(/[^.!?]+[.!?]+/g) || [];
      sentences = sentenceMatches.length;
      const rest = trimmed.replace(/[^.!?]+[.!?]+/g, '').trim();
      if (rest) sentences += 1;
      if (sentences === 0) sentences = 1;
    }
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).length : 0;
    return {
      chars,
      charsNoSpaces,
      words,
      lines,
      sentences,
      paragraphs,
      readingMinutes: words / 230,
      speakingMinutes: words / 130,
      bytes: encoder.encode(s).length,
    };
  }

  return {
    encodeBase64, decodeBase64,
    formatJson, minifyJson, sortValue,
    encodeUrl, decodeUrl,
    hashText, hashAll,
    decodeJwt,
    uuidv4, generateUuids,
    passwordAlphabet, entropyBits, passwordStrength, generatePassword,
    relativeTime, convertTimestamp,
    runRegex,
    regexWorkerSource,
    splitWords, convertCase,
    diffLines,
    convertBase,
    parseColor, hslToRgb, rgbToHsl, relativeLuminance, contrastRatio, colorInfo,
    textStats,
  };
});
