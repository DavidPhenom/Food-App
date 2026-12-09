/* Minimal QR Code encoder (byte mode, error correction level M, versions 1 to 10). No dependencies.
   Used to show the two-step login setup code. Returns a square matrix of booleans (true = dark). */
const EXP = new Array(512), LOG = new Array(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const polyMul = (p, q) => { const r = new Array(p.length + q.length - 1).fill(0); p.forEach((a, i) => q.forEach((b, j) => { r[i + j] ^= mul(a, b); })); return r; };
const gen = n => { let g = [1]; for (let i = 0; i < n; i++) g = polyMul(g, [1, EXP[i]]); return g; };
const rs = (data, n) => { const g = gen(n), r = new Array(n).fill(0); data.forEach(d => { const f = d ^ r[0]; r.shift(); r.push(0); if (f) g.slice(1).forEach((c, i) => { r[i] ^= mul(c, f); }); }); return r; };
/* level M: [total codewords, ec per block, blocks in group 1, data per block g1, blocks in group 2, data per block g2] */
const M = [null, [26, 10, 1, 16, 0, 0], [44, 16, 1, 28, 0, 0], [70, 26, 1, 44, 0, 0], [100, 18, 2, 32, 0, 0], [134, 24, 2, 43, 0, 0], [172, 16, 4, 27, 0, 0], [196, 18, 4, 31, 0, 0], [242, 22, 2, 38, 2, 39], [292, 22, 3, 36, 2, 37], [346, 26, 4, 43, 1, 44]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const bch = (v, g, d) => { let x = v << d; const gl = Math.floor(Math.log2(g)); for (let i = Math.floor(Math.log2(x || 1)); i >= gl; i--) if (x & (1 << i)) x ^= g << (i - gl); return x; };
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1; for (; v <= 10; v++) { const d = M[v][2] * M[v][3] + M[v][4] * M[v][5], cc = v < 10 ? 8 : 16; if (4 + cc + bytes.length * 8 <= d * 8) break; }
  if (v > 10) throw new Error('Text is too long for this code.');
  const [, ecn, b1, d1, b2, d2] = M[v], dataLen = b1 * d1 + b2 * d2, cc = v < 10 ? 8 : 16, bits = [];
  const put = (n, len) => { for (let i = len - 1; i >= 0; i--) bits.push((n >> i) & 1); };
  put(4, 4); put(bytes.length, cc); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, dataLen * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0; cw.length < dataLen; p ^= 1) cw.push(p ? 0x11 : 0xec);
  const blocks = []; let o = 0; for (let i = 0; i < b1 + b2; i++) { const n = i < b1 ? d1 : d2; blocks.push(cw.slice(o, o + n)); o += n; }
  const ecs = blocks.map(b => rs(b, ecn)), out = [];
  for (let i = 0; i < Math.max(d1, d2); i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
  for (let i = 0; i < ecn; i++) ecs.forEach(e => out.push(e[i]));
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => new Array(n).fill(null)), fn = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r, c, d) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = d; fn[r][c] = true; } };
  const finder = (r, c) => { for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) set(r + y, c + x, y >= 0 && y <= 6 && x >= 0 && x <= 6 && (y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4))); };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const al = ALIGN[v]; al.forEach(r => al.forEach(c => { if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (c === 6 && r === al[al.length - 1])) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(r + y, c + x, Math.max(Math.abs(y), Math.abs(x)) !== 1); }));
  set(n - 8, 8, true);
  const fmt = mask => { const d = bch((0 << 3 | mask), 0x537, 10), f = ((0 << 3 | mask) << 10 | d) ^ 0x5412; const bit = i => ((f >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(i, 8, bit(i)); set(7, 8, bit(6)); set(8, 8, bit(7)); set(8, 7, bit(8)); for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i)); for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i)); set(n - 8, 8, true); };
  fmt(0);
  if (v >= 7) { const d = bch(v, 0x1f25, 12), f = v << 12 | d; for (let i = 0; i < 18; i++) { const b = ((f >> i) & 1) === 1, a = Math.floor(i / 3), c = i % 3 + n - 11; set(a, c, b); set(c, a, b); } }
  const dbits = []; out.forEach(b => put2(dbits, b)); function put2(a, b) { for (let i = 7; i >= 0; i--) a.push((b >> i) & 1); }
  const MASKS = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
  const build = mask => { const g = m.map(row => row.slice()); let i = 0, up = true; for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let k = 0; k < n; k++) { const r = up ? n - 1 - k : k; for (let x = 0; x < 2; x++) { const cc = c - x; if (fn[r][cc]) continue; let bit = i < dbits.length ? dbits[i] === 1 : false; i++; if (MASKS[mask](r, cc)) bit = !bit; g[r][cc] = bit; } } up = !up; } return g; };
  const penalty = g => { let p = 0; for (let r = 0; r < n; r++) for (const line of [g[r], g.map(x => x[r])]) { let run = 1; for (let i = 1; i < n; i++) { if (line[i] === line[i - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } } for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) if (g[r][c] === g[r][c + 1] && g[r][c] === g[r + 1][c] && g[r][c] === g[r + 1][c + 1]) p += 3; const dark = g.flat().filter(Boolean).length; p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; return p; };
  let best = null, bm = 0, bp = Infinity; for (let k = 0; k < 8; k++) { fmt(k); const g = build(k); /* format bits of this mask */ for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (fn[r][c]) g[r][c] = m[r][c]; const p = penalty(g); if (p < bp) { bp = p; best = g; bm = k; } }
  fmt(bm); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (fn[r][c]) best[r][c] = m[r][c];
  return best.map(row => row.map(Boolean));
}
