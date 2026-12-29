'use strict';

// =============================================================================
// CLIENT APP — SIMAG INKA PORTAL (Vanilla JS, Zero External Dependencies)
// =============================================================================
const HAS_GAS_RUNTIME = typeof google !== 'undefined' && !!(google.script && google.script.run);
const BOOT = (() => {
  if (window.__BOOT__ && typeof window.__BOOT__ === 'object') return window.__BOOT__;
  const params = new URLSearchParams(window.location.search || '');
  const verify = (params.get('verify') || '').trim();
  const mentor = (params.get('mentor') || '').trim();
  const modeParam = (params.get('mode') || '').trim().toLowerCase();
  const code = (params.get('code') || '').trim().toUpperCase();
  let initialMode = 'research';
  if (verify) initialMode = 'verify';
  else if (mentor) initialMode = 'mentor';
  else if (['research', 'status', 'internship', 'login'].includes(modeParam)) initialMode = modeParam;
  return {
    brand: window.SIMAG_BRAND || {
      brandName: 'SIMAG INKA',
      companyName: 'PT Industri Kereta Api (Persero)',
      companyShort: 'PT INKA (Persero)',
      portalSubtitle: 'Portal Penelitian & Pendaftaran',
      maxPdfBytes: 5 * 1024 * 1024,
      maxPdfMb: 5
    },
    initialMode,
    verifyToken: verify,
    mentorToken: mentor,
    initialCode: code,
    divisions: [],
    webAppUrl: '',
    logoUri: window.SIMAG_LOGO_URI || ''
  };
})();
const BRAND = BOOT.brand || {
  brandName: 'SIMAG INKA',
  companyName: 'PT Industri Kereta Api (Persero)',
  companyShort: 'PT INKA (Persero)',
  portalSubtitle: 'Portal Penelitian & Pendaftaran',
  maxPdfBytes: 5 * 1024 * 1024,
  maxPdfMb: 5
};

const $ = id => document.getElementById(id);
const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

let sessionToken = '';
try { sessionToken = sessionStorage.getItem('simag-portal-session') || ''; } catch (_) {}
let dashboardState = null;
let currentPubTab = 'research';
let currentWsTab = 'research';
let lastCheckedCreds = null;
let lastCheckedApp = null;
let lastReceiptAsset = null;
let smAutoFilterApplied = false;
let pendingCount = 0;
let toastTimer = null;
const blobUrls = [];

// =============================================================================
// GENERATOR QR CODE SVG LOKAL (ISO/IEC 18004, Byte Mode, ECC Level M, v1–v12)
// =============================================================================
const QR_SPEC_M = [
  null,
  [1, 26, 10, 1, 16, 0, 0, []],
  [2, 44, 16, 1, 28, 0, 0, [6, 18]],
  [3, 70, 26, 1, 44, 0, 0, [6, 22]],
  [4, 100, 18, 2, 32, 0, 0, [6, 26]],
  [5, 134, 24, 2, 43, 0, 0, [6, 30]],
  [6, 172, 16, 4, 27, 0, 0, [6, 34]],
  [7, 196, 18, 4, 31, 0, 0, [6, 22, 38]],
  [8, 242, 22, 2, 38, 2, 39, [6, 24, 42]],
  [9, 292, 22, 3, 36, 2, 37, [6, 26, 46]],
  [10, 346, 26, 4, 43, 1, 44, [6, 28, 50]],
  [11, 404, 30, 1, 50, 4, 51, [6, 30, 54]],
  [12, 466, 22, 6, 36, 2, 37, [6, 32, 58]]
];
const QR_EXP = new Uint8Array(512);
const QR_LOG = new Uint8Array(256);
(function () {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_EXP[i] = x;
    QR_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) QR_EXP[i] = QR_EXP[i - 255];
})();
function qrMul(a, b) { return (!a || !b) ? 0 : QR_EXP[QR_LOG[a] + QR_LOG[b]]; }
function qrPolyMul(p, q) {
  const r = new Uint8Array(p.length + q.length - 1);
  for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) r[i + j] ^= qrMul(p[i], q[j]);
  return r;
}
function qrRsEncode(data, ecLen) {
  let gen = new Uint8Array([1]);
  for (let i = 0; i < ecLen; i++) gen = qrPolyMul(gen, new Uint8Array([1, QR_EXP[i]]));
  const buf = new Uint8Array(data.length + ecLen);
  buf.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const c = buf[i];
    if (c) for (let j = 0; j < gen.length; j++) buf[i + j] ^= qrMul(gen[j], c);
  }
  return Array.from(buf.slice(data.length));
}
function qrMatrixClient(text) {
  const enc = unescape(encodeURIComponent(String(text || '')));
  const bytes = [];
  for (let i = 0; i < enc.length; i++) bytes.push(enc.charCodeAt(i));
  let spec = null;
  for (let v = 1; v < QR_SPEC_M.length; v++) {
    const s = QR_SPEC_M[v];
    const cw = s[3] * s[4] + s[5] * s[6];
    const cb = v <= 9 ? 8 : 16;
    if (4 + cb + bytes.length * 8 <= cw * 8) { spec = s; break; }
  }
  if (!spec) return null;
  const [ver, , ecLen, g1B, g1D, g2B, g2D, align] = spec;
  const size = ver * 4 + 17;
  const totalData = g1B * g1D + g2B * g2D;
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(4, 4); push(bytes.length, ver <= 9 ? 8 : 16);
  bytes.forEach(b => push(b, 8));
  push(0, Math.min(4, totalData * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const cw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; cw.push(b);
  }
  for (let i = 0; cw.length < totalData; i++) cw.push(i % 2 ? 0x11 : 0xec);
  const dB = [], eB = []; let off = 0;
  for (let b = 0; b < g1B; b++) { const bl = cw.slice(off, off + g1D); off += g1D; dB.push(bl); eB.push(qrRsEncode(bl, ecLen)); }
  for (let b = 0; b < g2B; b++) { const bl = cw.slice(off, off + g2D); off += g2D; dB.push(bl); eB.push(qrRsEncode(bl, ecLen)); }
  const out = [];
  for (let i = 0; i < Math.max(g1D, g2D); i++) dB.forEach(bl => { if (i < bl.length) out.push(bl[i]); });
  for (let i = 0; i < ecLen; i++) eB.forEach(bl => out.push(bl[i]));
  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const res = Array.from({ length: size }, () => new Uint8Array(size));
  const setM = (r, c, v, f) => { if (r < 0 || c < 0 || r >= size || c >= size) return; grid[r][c] = v ? 1 : 0; if (f) res[r][c] = 1; };
  const finder = (t, l) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const dark = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      setM(t + r, l + c, dark, true);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  align.forEach(r => align.forEach(c => {
    if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) return;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) setM(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1, true);
  }));
  for (let i = 8; i < size - 8; i++) { setM(6, i, i % 2 === 0, true); setM(i, 6, i % 2 === 0, true); }
  setM(size - 8, 8, 1, true);
  for (let i = 0; i < 9; i++) if (i !== 6) { res[8][i] = 1; res[i][8] = 1; }
  for (let i = 0; i < 8; i++) { res[8][size - 1 - i] = 1; res[size - 1 - i][8] = 1; }
  if (ver >= 7) {
    let d = ver << 12; for (let i = 17; i >= 12; i--) if ((d >>> i) & 1) d ^= 0x1f25 << (i - 12);
    const vb = (ver << 12) | d;
    for (let i = 0; i < 18; i++) { const bit = (vb >>> i) & 1; setM(size - 11 + (i % 3), Math.floor(i / 3), bit, true); setM(Math.floor(i / 3), size - 11 + (i % 3), bit, true); }
  }
  const dbits = []; out.forEach(b => { for (let i = 7; i >= 0; i--) dbits.push((b >>> i) & 1); });
  let bi = 0, up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (let lr = 0; lr < 2; lr++) { const c = right - lr; if (!res[r][c]) grid[r][c] = bi < dbits.length ? dbits[bi++] : 0; }
    }
    up = !up;
  }
  const bchFmt = d5 => { let d = d5 << 10; for (let i = 14; i >= 10; i--) if ((d >>> i) & 1) d ^= 0x537 << (i - 10); return ((d5 << 10) | d) ^ 0x5412; };
  const maskF = (m, r, c) => [
    (r + c) % 2 === 0, r % 2 === 0, c % 3 === 0, (r + c) % 3 === 0,
    (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, ((r * c) % 2) + ((r * c) % 3) === 0,
    (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ][m];
  const scoreMat = mat => {
    let sc = 0;
    for (let r = 0; r < size; r++) { let run = 1; for (let c = 1; c < size; c++) { if (mat[r][c] === mat[r][c - 1]) run++; else { if (run >= 5) sc += run - 2; run = 1; } } if (run >= 5) sc += run - 2; }
    for (let c = 0; c < size; c++) { let run = 1; for (let r = 1; r < size; r++) { if (mat[r][c] === mat[r - 1][c]) run++; else { if (run >= 5) sc += run - 2; run = 1; } } if (run >= 5) sc += run - 2; }
    let dark = 0; for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mat[r][c]) dark++;
    return sc + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
  };
  let best = null, bestSc = Infinity;
  for (let m = 0; m < 8; m++) {
    const cand = grid.map(row => new Int8Array(row));
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!res[r][c] && maskF(m, r, c)) cand[r][c] ^= 1;
    const fmt = bchFmt(m);
    for (let i = 0; i < 6; i++) cand[i][8] = (fmt >>> i) & 1;
    cand[7][8] = (fmt >>> 6) & 1; cand[8][8] = (fmt >>> 7) & 1; cand[8][7] = (fmt >>> 8) & 1;
    for (let i = 9; i < 15; i++) cand[8][14 - i] = (fmt >>> i) & 1;
    for (let i = 0; i < 8; i++) cand[8][size - 1 - i] = (fmt >>> i) & 1;
    for (let i = 8; i < 15; i++) cand[size - 15 + i][8] = (fmt >>> i) & 1;
    const sc = scoreMat(cand);
    if (sc < bestSc) { bestSc = sc; best = cand; }
  }
  return { size, matrix: best };
}
function qrSvgClient(text, px, quiet) {
  px = px || 132; quiet = quiet == null ? 3 : quiet;
  const qr = qrMatrixClient(text);
  if (!qr) return '';
  const total = qr.size + quiet * 2;
  let d = '';
  for (let r = 0; r < qr.size; r++) for (let c = 0; c < qr.size; c++) if (qr.matrix[r][c]) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR Code Verifikasi TTD Resmi"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${d}" fill="#0f172a"/></svg>`;
}

// =============================================================================
// GENERATOR KARTU BUKTI PENGAJUAN (PNG via HTML5 Canvas, Auto-Download)
// =============================================================================
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const words = String(text || '-').replace(/\s+/g, ' ').trim().split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (maxLines && lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) {
    let last = line;
    if (maxLines && lines.length === maxLines - 1) {
      while (ctx.measureText(last).width > maxWidth && last.length > 3) last = last.slice(0, -2) + '…';
    }
    lines.push(last);
  }
  return lines.length ? lines : ['-'];
}
function loadImageSafe(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function generateReceiptCardPng(info) {
  const W = 1080, H = 1380;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Latar lembut
  ctx.fillStyle = '#eaf1fa';
  ctx.fillRect(0, 0, W, H);

  // Kartu utama
  const pad = 48;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 32);
  ctx.strokeStyle = '#cbd9ec';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header navy gradient
  ctx.save();
  roundRectPath(ctx, pad, pad, W - pad * 2, 236, 32);
  ctx.clip();
  const grad = ctx.createLinearGradient(pad, pad, W - pad, pad + 240);
  grad.addColorStop(0, '#0c2340');
  grad.addColorStop(0.6, '#133a6b');
  grad.addColorStop(1, '#1555d1');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, W - pad * 2, 240);
  ctx.fillStyle = '#0c2340';
  ctx.restore();
  // Tutup sudut bawah header agar rata
  const gradFlat = ctx.createLinearGradient(pad, pad, W - pad, pad + 236);
  gradFlat.addColorStop(0, '#0c2340');
  gradFlat.addColorStop(0.6, '#133a6b');
  gradFlat.addColorStop(1, '#1555d1');
  ctx.fillStyle = gradFlat;
  ctx.fillRect(pad, pad + 180, W - pad * 2, 56);

  const logo = await loadImageSafe(BOOT.logoUri);
  let textStartX = pad + 54;
  if (logo) {
    const lh = 52;
    const lw = Math.round((logo.width / Math.max(1, logo.height)) * lh);
    roundRectPath(ctx, pad + 52, pad + 56, lw + 34, lh + 28, 16);
    ctx.fillStyle = '#0c335b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.drawImage(logo, pad + 69, pad + 70, lw, lh);
    textStartX = pad + 52 + lw + 58;
  }

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(BRAND.companyShort || 'PT INKA (Persero)').toUpperCase(), textStartX, pad + 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText(BRAND.brandName || 'SIMAG INKA', textStartX, pad + 134);
  ctx.fillStyle = '#dbeafe';
  ctx.font = '500 21px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Kartu Bukti Pengajuan Penelitian', pad + 54, pad + 206);

  // Badge status
  const badgeY = pad + 276;
  roundRectPath(ctx, pad + 54, badgeY, 310, 48, 24);
  ctx.fillStyle = '#e1f8ec';
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#065f46';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PENGAJUAN DITERIMA', pad + 88, badgeY + 31);

  // Kotak Kode Pengajuan besar
  const codeBoxY = badgeY + 76;
  const boxW = W - (pad + 54) * 2;
  roundRectPath(ctx, pad + 54, codeBoxY, boxW, 178, 22);
  ctx.fillStyle = '#edf4ff';
  ctx.fill();
  ctx.setLineDash([12, 8]);
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1555d1';
  ctx.font = '700 21px "Segoe UI", Arial, sans-serif';
  ctx.fillText('KODE PENGAJUAN UNIK (SIMPAN UNTUK CEK STATUS)', W / 2, codeBoxY + 46);
  ctx.fillStyle = '#0c335b';
  ctx.font = '800 66px Consolas, "Courier New", monospace';
  ctx.fillText(String(info.code || '-'), W / 2, codeBoxY + 122);
  ctx.fillStyle = '#475569';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Waktu Submit: ' + String(info.createdAtWib || '-'), W / 2, codeBoxY + 156);
  ctx.textAlign = 'left';

  // Detail Pengajuan
  let curY = codeBoxY + 224;
  const drawField = (label, value, maxLines) => {
    ctx.fillStyle = '#64748b';
    ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText(label.toUpperCase(), pad + 54, curY);
    curY += 32;
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
    const lines = wrapCanvasText(ctx, value, boxW, maxLines || 2);
    lines.forEach(ln => {
      ctx.fillText(ln, pad + 54, curY);
      curY += 32;
    });
    curY += 16;
  };

  drawField('Nama Mahasiswa & NIM', `${info.fullName || '-'}${info.nim ? ' (' + info.nim + ')' : ''}`, 1);
  drawField('Email Terdaftar', info.email || '-', 1);
  drawField('Universitas / Perguruan Tinggi', info.university || '-', 2);
  drawField('Judul Penelitian', info.researchTitle || '-', 2);

  // Garis pemisah QR
  const qrBlockY = Math.max(curY + 10, H - pad - 310);
  ctx.strokeStyle = '#d6e3f5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 54, qrBlockY - 18);
  ctx.lineTo(W - pad - 54, qrBlockY - 18);
  ctx.stroke();

  const qrTarget = info.statusUrl || (currentBaseUrl() + '?mode=status&code=' + encodeURIComponent(info.code || ''));
  const qr = qrMatrixClient(qrTarget);
  const qrFrame = 216;
  const qrX = pad + 54;
  const qrY = qrBlockY + 8;
  roundRectPath(ctx, qrX, qrY, qrFrame, qrFrame, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (qr) {
    const qQuiet = 3;
    const totalMods = qr.size + qQuiet * 2;
    const cell = (qrFrame - 24) / totalMods;
    const startX = qrX + 12;
    const startY = qrY + 12;
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.matrix[r][c]) {
          ctx.fillRect(startX + (c + qQuiet) * cell, startY + (r + qQuiet) * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }

  const instrX = qrX + qrFrame + 34;
  const instrW = W - pad - 54 - instrX;
  ctx.fillStyle = '#0c335b';
  ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Cara Cek Status & Unduh Surat', instrX, qrY + 38);
  ctx.fillStyle = '#334155';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  const steps = [
    '1. Pindai QR Code di samping atau buka menu Cek Status.',
    '2. Masukkan Kode Pengajuan & Email terdaftar Anda.',
    '3. Simpan gambar ini sebagai bukti pengajuan resmi.'
  ];
  let sy = qrY + 78;
  steps.forEach(st => {
    const lines = wrapCanvasText(ctx, st, instrW, 2);
    lines.forEach(ln => { ctx.fillText(ln, instrX, sy); sy += 27; });
    sy += 10;
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '500 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${BRAND.brandName} — ${BRAND.companyName} • Seluruh waktu dalam WIB`, W / 2, H - pad - 30);

  const fileName = `Bukti_Pengajuan_${String(info.code || 'SIMAG').replace(/[^A-Z0-9-]/gi, '_')}.png`;
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  return { dataUrl, blob, fileName };
}

// =============================================================================
// VALIDASI UNIVERSITAS (SINKRON DENGAN BACKEND Research.js)
// =============================================================================
const BANNED_UNIV_EXACT = new Set([
  'ITS','UGM','UI','ITB','IPB','UNAIR','UB','UNDIP','UNS','UNPAD','UPI','UNY',
  'UM','UNESA','UNEJ','UNSOED','UNHAS','USU','UNAND','UNSRI','UNRAM','UNUD',
  'UNMUL','UNLAM','ULM','UNTAN','UNP','UNM','UPN','UPNVJT','UPNVJ','UPNVY',
  'UIN','IAIN','STAIN','POLINEMA','PENS','PPNS','POLBAN','POLINES','POLIJE',
  'POLBENG','POLMED','POLSRI','POLNEP','POLTEK','BINUS','TEL-U',
  'UBAYA','UNPAR','UNISBA','UMM','UMS','UMY','UAD','UII','USM',
  'UDINUS','UPH','UNTAR','UNIKOM','ITK','ITERA','ITPLN','STIE','STMIK','STKIP',
  'STIKES','STT','UNIV','INST','UNIPA','UNJ','UMJ','UHAMKA','UNISSULA','UKDW',
  'UKM','UKP','UNIKA','UNMER','UNISMA','UNMUS','UNIB','UNJA','UNRI','UNIMA',
  'UNSRAT','UNTAD'
]);
const BANNED_UNIV_EXACT_ONLY = new Set(['POLITEKNIK','TELKOM','UNIVERSITAS','INSTITUT','AKADEMI']);
const BANNED_UNIV_TOKENS = new Set([
  'UNIV','UNIV.','INST','INST.','POLTEK','POLTEK.','STMIK','STIE','STKIP',
  'STIKES','STIT','STT','AMIK','AKPER','AKBID','SEK.','TGG.','TEK.','NEGR','NEG.'
]);
const ALLOWED_UNIV_PREFIXES = ['UNIVERSITAS ','INSTITUT ','POLITEKNIK ','SEKOLAH TINGGI ','AKADEMI '];

function validateUniversityMessage(raw) {
  const input = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!input) return 'Nama universitas wajib diisi.';
  if (input !== input.toUpperCase()) return 'Gunakan HURUF KAPITAL seluruhnya.';
  if (input.length < 10) return 'Jangan disingkat. Tulis nama resmi lengkap (contoh: INSTITUT TEKNOLOGI SEPULUH NOPEMBER).';
  if (BANNED_UNIV_EXACT.has(input) || BANNED_UNIV_EXACT_ONLY.has(input)) return `Singkatan "${input}" tidak diperbolehkan. Tulis nama resmi lengkap.`;
  const tokens = input.split(' ');
  for (const t of tokens) {
    if (BANNED_UNIV_TOKENS.has(t) || BANNED_UNIV_EXACT.has(t)) return `Jangan menggunakan singkatan "${t}". Tulis nama resmi lengkap.`;
    if (/^[A-Z]{1,4}\.$/.test(t)) return `Jangan menggunakan singkatan bertitik "${t}". Tulis nama lengkap.`;
  }
  const hasPrefix = ALLOWED_UNIV_PREFIXES.some(p => input.startsWith(p));
  if (!hasPrefix) {
    const validIntl = tokens.length >= 2 && tokens.every(t => /^[A-Z][A-Z&-]{2,}$/.test(t)) && input.length >= 16;
    if (!validIntl) return 'Awali dengan nama lengkap: UNIVERSITAS, INSTITUT, POLITEKNIK, SEKOLAH TINGGI, atau AKADEMI.';
  }
  if (tokens.length < 2) return 'Nama universitas harus terdiri dari nama resmi lengkap.';
  return '';
}

function bindUppercaseUniversity(input) {
  if (!input) return;
  input.addEventListener('input', () => {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const up = input.value.toUpperCase();
    if (input.value !== up) {
      input.value = up;
      try { input.setSelectionRange(start, end); } catch (_) {}
    }
    input.setCustomValidity(validateUniversityMessage(input.value));
    syncAria(input);
  });
  input.addEventListener('blur', () => {
    input.value = input.value.replace(/\s+/g, ' ').trim().toUpperCase();
    input.setCustomValidity(validateUniversityMessage(input.value));
    syncAria(input, true);
  });
}

// =============================================================================
// SVG ICONS (Tanpa Emoji)
// =============================================================================
const ICONS = {
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  alert: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
  pdf: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  wa: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  phone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  shield: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>',
  xCircle: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
};

// =============================================================================
// OVERLAYS, TOAST, RPC & ARIA VALIDATION SYNC
// =============================================================================
function showPopoverSafe(el) {
  if (!el) return;
  el.hidden = false;
  if (typeof el.showPopover === 'function') {
    try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch (_) {}
  }
}
function hidePopoverSafe(el) {
  if (!el) return;
  el.hidden = true;
  if (typeof el.hidePopover === 'function') {
    try { if (el.matches(':popover-open')) el.hidePopover(); } catch (_) {}
  }
}
function setBusy(active, title, hint) {
  if ($('busy-title')) $('busy-title').textContent = title || 'Memproses permintaan…';
  if ($('busy-hint')) $('busy-hint').textContent = hint || 'Mohon tunggu sebentar';
  if (active) showPopoverSafe($('busy'));
  else hidePopoverSafe($('busy'));
}
function notify(message, type) {
  const toast = $('toast');
  if (!toast) return;
  const host = $('modal')?.open ? $('modal') : $('toast-region');
  if (host && toast.parentElement !== host) {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch (_) {}
    host.appendChild(toast);
  }
  const kind = ['success', 'error', 'info'].includes(type) ? type : 'success';
  toast.dataset.type = kind;
  $('toast-icon').innerHTML = kind === 'error' ? ICONS.alert : kind === 'info' ? ICONS.info : ICONS.check;
  $('toast-title').textContent = kind === 'error' ? 'Gagal' : kind === 'info' ? 'Informasi' : 'Berhasil';
  $('toast-message').textContent = String(message || '');
  showPopoverSafe(toast);
  announce(message);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hidePopoverSafe(toast), kind === 'error' ? 7500 : 5000);
}
function announce(msg) {
  const el = $('sr-announce');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => { el.textContent = String(msg || ''); }, 50);
}
function showAlert(el, message) {
  if (!el) return;
  if (!message) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `${ICONS.alert}<div class="alert-body"><strong>Perhatian</strong>${esc(message)}</div>`;
}
function currentBaseUrl() {
  if (BOOT.webAppUrl && /^https?:\/\//i.test(BOOT.webAppUrl)) return BOOT.webAppUrl;
  try {
    return window.location.origin + window.location.pathname;
  } catch (_) {
    return '';
  }
}

const rpc = (action, data, busyLabel) => new Promise((resolve, reject) => {
  const showLoader = busyLabel !== '';
  if (showLoader) {
    pendingCount++;
    setBusy(true, busyLabel || 'Memproses permintaan…');
  }
  const done = () => {
    if (showLoader) {
      pendingCount = Math.max(0, pendingCount - 1);
      if (!pendingCount) setBusy(false);
    }
  };
  const payload = Object.assign({ baseUrl: currentBaseUrl() }, data || {});

  // Transport 1: Native Google Apps Script HTML Service
  if (HAS_GAS_RUNTIME) {
    google.script.run
      .withSuccessHandler(res => { done(); resolve(res); })
      .withFailureHandler(err => {
        done();
        reject(new Error((err && err.message) ? err.message : 'Permintaan gagal diproses.'));
      })
      .api(action, sessionToken, payload);
    return;
  }

  // Transport 2: Fetch JSON API ke GAS doPost (GitHub Pages / Cloudflare Pages)
  const apiUrl = String(window.SIMAG_API_URL || '').trim();
  if (!apiUrl) {
    done();
    reject(new Error('Alamat backend API (SIMAG_API_URL) belum dikonfigurasi pada config.js.'));
    return;
  }
  fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token: sessionToken, data: payload }),
    redirect: 'follow'
  })
    .then(async response => {
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch (_) {
        throw new Error('Respons server tidak valid (HTTP ' + response.status + '). Pastikan Web App GAS sudah di-deploy versi terbaru.');
      }
      if (!json || !json.ok) {
        throw new Error((json && json.error) ? json.error : 'Permintaan gagal diproses.');
      }
      return json.data;
    })
    .then(res => { done(); resolve(res); })
    .catch(err => {
      done();
      reject(new Error((err && err.message) ? err.message : 'Gagal terhubung ke server API.'));
    });
});

// Sync aria-invalid & data-error with :user-invalid (Modern Web Guidance)
const flaggedFields = new WeakSet();
function linkError(el, shown) {
  const errId = el.dataset && el.dataset.error;
  if (!errId) return;
  const errEl = $(errId);
  if (errEl && el.validationMessage && shown) errEl.textContent = el.validationMessage;
  const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errId);
  if (shown) ids.push(errId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}
function syncAria(el, announceFlag) {
  if (!el || !el.matches || !el.matches('input, select, textarea')) return;
  let invalid = false;
  try { invalid = el.matches(':user-invalid') || el.classList.contains('user-invalid-fallback'); } catch (_) { invalid = el.classList.contains('user-invalid-fallback'); }
  if (invalid) {
    el.setAttribute('aria-invalid', 'true');
    linkError(el, true);
    flaggedFields.add(el);
    if (announceFlag && el.dataset.error) {
      const msg = $(el.dataset.error)?.textContent || '';
      if (msg) announce(msg);
    }
  } else if (flaggedFields.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    linkError(el, false);
    flaggedFields.delete(el);
  }
}
function initFormAriaSync() {
  document.querySelectorAll('input, select, textarea').forEach(el => {
    if (!el.hasAttribute('aria-invalid')) el.setAttribute('aria-invalid', 'false');
  });
  document.addEventListener('blur', e => syncAria(e.target, true), true);
  document.addEventListener('change', e => syncAria(e.target, true), true);
  document.addEventListener('input', e => {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('aria-invalid')) syncAria(e.target);
  });
  document.addEventListener('invalid', e => {
    if (e.target && e.target.classList) e.target.classList.add('user-invalid-fallback');
    syncAria(e.target);
  }, true);
  document.addEventListener('reset', e => {
    setTimeout(() => {
      if (!e.target || !e.target.elements) return;
      [...e.target.elements].forEach(el => {
        if (el.setCustomValidity) el.setCustomValidity('');
        el.classList && el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        syncAria(el);
      });
    });
  }, true);
}

// Fallback light-dismiss for <dialog closedby="any"> (Safari)
if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e, dlg) => {
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.querySelectorAll('dialog[closedby="any"]').forEach(dlg => {
    let downOut = false;
    dlg.addEventListener('pointerdown', e => { downOut = isOutside(e, dlg); });
    dlg.addEventListener('pointerup', e => { if (downOut && isOutside(e, dlg)) dlg.close(); });
  });
}

// =============================================================================
// PDF VALIDATION & BASE64 HELPER
// =============================================================================
function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}
async function validatePdfFile(file) {
  if (!file) return { ok: false, error: 'Pilih file PDF terlebih dahulu.' };
  const nameOk = /\.pdf$/i.test(file.name || '');
  const mimeOk = !file.type || file.type === 'application/pdf';
  if (!nameOk && !mimeOk) return { ok: false, error: 'Hanya file berformat PDF yang diperbolehkan.' };
  if (file.size > BRAND.maxPdfBytes) return { ok: false, error: `Ukuran file terlalu besar (${formatBytes(file.size)}). Maksimal ${BRAND.maxPdfMb} MB.` };
  if (file.size < 16) return { ok: false, error: 'File PDF kosong atau rusak.' };
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const sig = String.fromCharCode(...head);
  if (sig !== '%PDF-') return { ok: false, error: 'Isi file bukan dokumen PDF asli yang valid.' };
  return { ok: true, size: file.size, name: file.name };
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
    reader.readAsDataURL(file);
  });
}
function bindPdfInput(inputId, metaId, required) {
  const input = $(inputId);
  const meta = $(metaId);
  if (!input || !meta) return;
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) {
      meta.hidden = true;
      meta.textContent = '';
      input.setCustomValidity(required ? 'File PDF wajib diunggah.' : '');
      syncAria(input);
      return;
    }
    const check = await validatePdfFile(file);
    meta.hidden = false;
    if (check.ok) {
      meta.className = 'file-meta';
      meta.innerHTML = `${ICONS.check}<span>${esc(check.name)} (${formatBytes(check.size)})</span>`;
      input.setCustomValidity('');
    } else {
      meta.className = 'file-meta invalid';
      meta.innerHTML = `${ICONS.alert}<span>${esc(check.error)}</span>`;
      input.setCustomValidity(check.error);
    }
    syncAria(input, true);
  });
}
function openPdfFromBase64(fileName, base64, download) {
  const bin = atob(String(base64 || ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  blobUrls.push(url);
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'dokumen.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    const win = window.open(url, '_blank', 'noopener');
    if (!win) {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'dokumen.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      notify('Browser memblokir popup; file otomatis diunduh.', 'info');
    }
  }
}
function copyText(text, successMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => notify(successMsg || 'Teks disalin ke clipboard.'),
      () => fallbackCopy(text, successMsg)
    );
  } else fallbackCopy(text, successMsg);
}
function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); notify(successMsg || 'Disalin.'); }
  catch (_) { notify('Salin manual teks yang tersedia.', 'info'); }
  ta.remove();
}

// =============================================================================
// STATUS BADGE & TIMELINE HELPERS
// =============================================================================
function statusBadgeClass(status) {
  if (status === 'completed') return 'good';
  if (status === 'approved_sm') return 'good';
  if (status === 'waiting_sm') return 'purple';
  if (status === 'waiting_mentor') return 'info';
  if (status === 'revision_required') return 'warn';
  if (status === 'rejected') return 'bad';
  return 'info';
}
function renderTimelineHtml(timeline) {
  if (!Array.isArray(timeline) || !timeline.length) return '<p class="muted small">Belum ada riwayat.</p>';
  return `<ol class="timeline">${timeline.slice().reverse().map(item => {
    const cls = item.step === 'rejected' ? 'bad' : item.step === 'revision_required' ? 'warn' : ['completed', 'approved_sm'].includes(item.step) ? 'done' : '';
    return `<li class="${cls}">
      <div class="timeline-head"><strong>${esc(item.label || item.step)}</strong><span class="timeline-time">${esc(item.atWib || '')}</span></div>
      <div class="timeline-note">${item.actor ? `<strong>${esc(item.actor)}:</strong> ` : ''}${esc(item.note || '')}</div>
    </li>`;
  }).join('')}</ol>`;
}
function renderSignatureCardsHtml(app) {
  const m = app.mentorSignature;
  const s = app.smSignature;
  const mQr = m && m.verifyToken ? qrSvgClient(m.verifyUrl || ('VERIFY:' + m.verifyToken), 132, 3) : '';
  const sQr = s && s.verifyToken ? qrSvgClient(s.verifyUrl || ('VERIFY:' + s.verifyToken), 132, 3) : '';
  return `<div class="sig-grid">
    <div class="sig-card">
      <div class="eyebrow">TTD Mentor Divisi</div>
      ${m ? `<div class="qr-slot">${mQr}</div>
        <strong>${esc(m.signerName)}</strong>
        <div class="small muted">${esc(m.signerTitle || '')}</div>
        <div class="small subtle">${esc(m.signedAtWib || '')}</div>
        <span class="badge good">Terverifikasi</span>`
      : `<div class="sig-placeholder">Menunggu persetujuan Mentor</div>
        <div class="small muted">${esc(app.mentorName || 'Belum ditugaskan')}</div>`}
    </div>
    <div class="sig-card">
      <div class="eyebrow">TTD SM HCBP</div>
      ${s ? `<div class="qr-slot">${sQr}</div>
        <strong>${esc(s.signerName)}</strong>
        <div class="small muted">${esc(s.signerTitle || '')}</div>
        <div class="small subtle">${esc(s.signedAtWib || '')}</div>
        <span class="badge good">Terverifikasi</span>`
      : `<div class="sig-placeholder">${m ? 'Menunggu pengesahan SM HCBP' : 'Terbuka setelah Mentor TTD'}</div>
        <div class="small muted">Dashboard Akun SM HCBP</div>`}
    </div>
  </div>`;
}

// =============================================================================
// SHELL ROUTING
// =============================================================================
function showShell(shellId) {
  ['public-shell', 'mentor-shell', 'verify-shell', 'login-shell', 'workspace-shell'].forEach(id => {
    const el = $(id);
    if (el) el.hidden = id !== shellId;
  });
}
function applyBranding() {
  document.title = `${BRAND.portalSubtitle} | ${BRAND.brandName}`;
  document.querySelectorAll('.js-brand-name').forEach(el => { el.textContent = BRAND.brandName; });
  document.querySelectorAll('.js-company-name').forEach(el => { el.textContent = BRAND.companyName; });
  document.querySelectorAll('.js-portal-subtitle').forEach(el => { el.textContent = BRAND.portalSubtitle; });
  document.querySelectorAll('.js-max-pdf-mb').forEach(el => { el.textContent = String(BRAND.maxPdfMb || 5); });
  if (BOOT.logoUri) {
    document.querySelectorAll('.js-brand-logo').forEach(img => { img.src = BOOT.logoUri; });
  }
}
function switchPubTab(tab) {
  currentPubTab = tab;
  document.querySelectorAll('[data-pub-tab]').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.pubTab === tab ? 'true' : 'false');
  });
  $('pub-tab-research').hidden = tab !== 'research';
  $('pub-tab-status').hidden = tab !== 'status';
  $('pub-tab-internship').hidden = tab !== 'internship';
  if (tab === 'internship') loadPhase2Overview();
}
async function loadPhase2Overview() {
  try {
    const res = await rpc('phase2Status', {}, 'Memuat info Fase 2…');
    if (res && res.activePackage && $('phase2-preview-pkg')) {
      $('phase2-preview-pkg').textContent = `Paket ${res.activePackage} aktif minggu ini (${res.weekStartWib} – ${res.weekEndWib})`;
    }
  } catch (_) {}
}

// =============================================================================
// 1. PUBLIC SUBMIT RESEARCH FORM
// =============================================================================
function bindResearchForm() {
  bindUppercaseUniversity($('rf-university'));
  bindPdfInput('rf-proposal', 'rf-proposal-meta', true);
  bindPdfInput('rf-letter', 'rf-letter-meta', true);

  const checkDates = () => {
    const s = $('rf-startDate').value;
    const e = $('rf-endDate').value;
    $('rf-endDate').setCustomValidity((s && e && e < s) ? 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' : '');
    syncAria($('rf-endDate'));
  };
  $('rf-startDate').addEventListener('change', checkDates);
  $('rf-endDate').addEventListener('change', checkDates);

  $('research-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const form = ev.currentTarget;
    showAlert($('submit-global-error'), '');

    $('rf-university').value = $('rf-university').value.replace(/\s+/g, ' ').trim().toUpperCase();
    $('rf-university').setCustomValidity(validateUniversityMessage($('rf-university').value));
    checkDates();

    const pFile = $('rf-proposal').files && $('rf-proposal').files[0];
    const lFile = $('rf-letter').files && $('rf-letter').files[0];
    const pCheck = await validatePdfFile(pFile);
    $('rf-proposal').setCustomValidity(pCheck.ok ? '' : pCheck.error);
    const lCheck = await validatePdfFile(lFile);
    $('rf-letter').setCustomValidity(lCheck.ok ? '' : lCheck.error);

    if (!form.checkValidity()) {
      [...form.elements].forEach(el => {
        if (el.checkValidity && !el.checkValidity()) {
          el.classList.add('user-invalid-fallback');
          syncAria(el);
        }
      });
      const firstBad = form.querySelector(':invalid');
      if (firstBad) firstBad.focus();
      showAlert($('submit-global-error'), 'Mohon periksa kembali kolom yang ditandai merah sebelum mengirim pengajuan.');
      return;
    }

    try {
      const [proposalBase64, letterBase64] = await Promise.all([fileToBase64(pFile), fileToBase64(lFile)]);
      const res = await rpc('submitResearchPublic', {
        fullName: $('rf-fullName').value.trim(),
        nim: $('rf-nim').value.trim(),
        email: $('rf-email').value.trim(),
        phone: $('rf-phone').value.trim(),
        university: $('rf-university').value.trim(),
        major: $('rf-major').value.trim(),
        researchTitle: $('rf-researchTitle').value.trim(),
        requiredData: $('rf-requiredData').value.trim(),
        startDate: $('rf-startDate').value,
        endDate: $('rf-endDate').value,
        proposalBase64,
        letterBase64
      }, 'Mengunggah berkas & menyimpan pengajuan…');

      $('research-form-card').hidden = true;
      $('research-success-card').hidden = false;
      $('success-code').textContent = res.code;
      $('success-meta').textContent = `${res.fullName} — ${res.university} • ${res.createdAtWib}`;
      lastCheckedCreds = { code: res.code, email: res.email };
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Render Kartu Bukti Pengajuan (PNG) & unduh otomatis ke perangkat user
      try {
        lastReceiptAsset = await generateReceiptCardPng(res);
        if ($('receipt-preview-img')) {
          $('receipt-preview-img').src = lastReceiptAsset.dataUrl;
          $('receipt-preview-wrap').hidden = false;
        }
        if (lastReceiptAsset.blob) {
          triggerBlobDownload(lastReceiptAsset.blob, lastReceiptAsset.fileName);
          const canFileShare = !!(navigator.canShare && typeof File !== 'undefined' && navigator.canShare({
            files: [new File([lastReceiptAsset.blob], lastReceiptAsset.fileName, { type: 'image/png' })]
          }));
          if ($('btn-share-receipt')) $('btn-share-receipt').hidden = !canFileShare;
        }
        notify('Pengajuan terkirim & Kartu Bukti (PNG) otomatis diunduh.');
      } catch (_) {
        notify('Pengajuan berhasil dikirim! Simpan Kode Pengajuan Anda.');
      }
    } catch (err) {
      showAlert($('submit-global-error'), err.message);
      notify(err.message, 'error');
    }
  });

  $('btn-download-receipt').addEventListener('click', () => {
    if (lastReceiptAsset && lastReceiptAsset.blob) {
      triggerBlobDownload(lastReceiptAsset.blob, lastReceiptAsset.fileName);
      notify('Kartu Bukti (PNG) diunduh ulang.');
    }
  });
  $('btn-share-receipt').addEventListener('click', async () => {
    if (!lastReceiptAsset || !lastReceiptAsset.blob || !navigator.share) return;
    try {
      const file = new File([lastReceiptAsset.blob], lastReceiptAsset.fileName, { type: 'image/png' });
      await navigator.share({ files: [file], title: `Bukti Pengajuan ${$('success-code').textContent}` });
    } catch (_) {}
  });
  $('btn-copy-code').addEventListener('click', () => copyText($('success-code').textContent, 'Kode Pengajuan disalin.'));
  $('btn-track-submitted').addEventListener('click', () => {
    switchPubTab('status');
    if (lastCheckedCreds) {
      $('st-code').value = lastCheckedCreds.code;
      $('st-email').value = lastCheckedCreds.email;
      lookupStatus(lastCheckedCreds.code, lastCheckedCreds.email);
    }
  });
  $('btn-new-submission').addEventListener('click', () => {
    $('research-form').reset();
    $('rf-proposal-meta').hidden = true;
    $('rf-letter-meta').hidden = true;
    $('receipt-preview-wrap').hidden = true;
    lastReceiptAsset = null;
    $('research-success-card').hidden = true;
    $('research-form-card').hidden = false;
  });
}

// =============================================================================
// 2. PUBLIC CHECK STATUS, REVISION & DOWNLOAD
// =============================================================================
function bindStatusForm() {
  $('st-code').addEventListener('input', () => {
    $('st-code').value = $('st-code').value.toUpperCase();
  });
  $('status-form').addEventListener('submit', ev => {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (!form.checkValidity()) {
      [...form.elements].forEach(el => { if (el.checkValidity && !el.checkValidity()) { el.classList.add('user-invalid-fallback'); syncAria(el); } });
      form.querySelector(':invalid')?.focus();
      return;
    }
    lookupStatus($('st-code').value.trim().toUpperCase(), $('st-email').value.trim().toLowerCase());
  });
}

async function lookupStatus(code, email) {
  showAlert($('status-error'), '');
  try {
    const res = await rpc('checkResearchStatus', { code, email }, 'Mencari data pengajuan…');
    lastCheckedCreds = { code, email };
    lastCheckedApp = res.application;
    renderStatusResult(res.application);
  } catch (err) {
    $('status-result').hidden = true;
    showAlert($('status-error'), err.message);
  }
}

function renderStatusResult(app) {
  const host = $('status-result');
  host.hidden = false;

  let bannerHtml = '';
  if (app.status === 'revision_required') {
    bannerHtml = `<div class="alert alert-warn">${ICONS.alert}<div class="alert-body"><strong>Perlu Revisi dari HCBP</strong>${esc(app.hcbpNote || 'Silakan perbaiki data atau unggah ulang berkas di bawah ini.')}</div></div>`;
  } else if (app.status === 'rejected') {
    bannerHtml = `<div class="alert alert-error">${ICONS.alert}<div class="alert-body"><strong>Pengajuan Ditolak${app.rejectedBy ? ' oleh ' + esc(app.rejectedBy) : ''}</strong>${esc(app.rejectionReason || '-')}</div></div>`;
  } else if (app.status === 'completed') {
    bannerHtml = `<div class="alert alert-success">${ICONS.check}<div class="alert-body"><strong>Pengajuan Disetujui Final!</strong>${app.replyLetterNumber ? `Nomor Surat: <strong>${esc(app.replyLetterNumber)}</strong>. ` : ''}${esc(app.finalNote || 'Dokumen resmi Anda siap diunduh di bawah ini.')}</div></div>`;
  }

  let downloadsHtml = '';
  if (app.status === 'completed') {
    downloadsHtml = `<div class="panel success-top stack-sm">
      <h3>Unduh Dokumen Resmi</h3>
      <div class="action-row">
        ${app.hasReplyLetter ? `<button type="button" data-pub-dl="reply_letter">${ICONS.download}Unduh Surat Balasan Resmi (PDF)</button>` : ''}
        ${app.hasApprovalSheet ? `<button type="button" class="${app.hasReplyLetter ? 'secondary' : ''}" data-pub-dl="approval_sheet">${ICONS.download}Unduh Lembar Persetujuan Ber-QR (PDF)</button>` : ''}
      </div>
    </div>`;
  }

  let revisionHtml = '';
  if (app.status === 'revision_required') {
    revisionHtml = `<div class="panel warn-top stack">
      <div>
        <span class="eyebrow">Revisi di Kode yang Sama</span>
        <h3>Perbaiki Data / Unggah Ulang Berkas</h3>
        <p class="small muted">Kosongkan unggahan PDF jika berkas lama tidak perlu diganti.</p>
      </div>
      <div id="rev-error" class="alert alert-error" role="alert" hidden></div>
      <form id="revision-form" class="stack" novalidate>
        <div class="grid2">
          <div class="field"><label for="rv-fullName">Nama Lengkap</label><input id="rv-fullName" type="text" required value="${esc(app.fullName)}"></div>
          <div class="field"><label for="rv-nim">NIM</label><input id="rv-nim" type="text" required value="${esc(app.nim)}"></div>
        </div>
        <div class="grid2">
          <div class="field"><label for="rv-phone">No. Telepon / WhatsApp</label><input id="rv-phone" type="tel" required value="${esc(app.phoneDisplay)}"></div>
          <div class="field"><label for="rv-major">Jurusan / Program Studi</label><input id="rv-major" type="text" required value="${esc(app.major)}"></div>
        </div>
        <div class="field">
          <label for="rv-university">Universitas (HURUF KAPITAL &amp; Tanpa Singkatan)</label>
          <input id="rv-university" class="input-uppercase" type="text" required value="${esc(app.university)}">
        </div>
        <div class="field"><label for="rv-researchTitle">Judul Penelitian</label><input id="rv-researchTitle" type="text" required value="${esc(app.researchTitle)}"></div>
        <div class="field"><label for="rv-requiredData">Data yang Dibutuhkan</label><textarea id="rv-requiredData" required>${esc(app.requiredData)}</textarea></div>
        <div class="grid2">
          <div class="field"><label for="rv-startDate">Tanggal Mulai</label><input id="rv-startDate" type="date" required value="${esc(app.startDate)}"></div>
          <div class="field"><label for="rv-endDate">Tanggal Selesai</label><input id="rv-endDate" type="date" required value="${esc(app.endDate)}"></div>
        </div>
        <div class="grid2">
          <div class="field file-box">
            <label for="rv-proposal">Ganti Proposal PDF (Opsional)</label>
            <input id="rv-proposal" type="file" accept="application/pdf,.pdf">
            <div id="rv-proposal-meta" class="file-meta" hidden></div>
          </div>
          <div class="field file-box">
            <label for="rv-letter">Ganti Surat Permohonan PDF (Opsional)</label>
            <input id="rv-letter" type="file" accept="application/pdf,.pdf">
            <div id="rv-letter-meta" class="file-meta" hidden></div>
          </div>
        </div>
        <div class="field"><label for="rv-note">Catatan Perbaikan</label><input id="rv-note" type="text" placeholder="Contoh: Proposal sudah direvisi sesuai arahan HCBP"></div>
        <button type="submit" id="btn-submit-rev">${ICONS.check}Kirim Revisi Pengajuan</button>
      </form>
    </div>`;
  }

  host.innerHTML = `
    <div class="panel stack">
      <div class="between">
        <div>
          <span class="eyebrow mono">${esc(app.code)}</span>
          <h2>${esc(app.fullName)}</h2>
          <p class="small muted">${esc(app.university)} • ${esc(app.major)}</p>
        </div>
        <span class="badge ${statusBadgeClass(app.status)}">${esc(app.statusLabel)}</span>
      </div>
      ${bannerHtml}
      <div class="kv-grid">
        <div class="kv-item"><div class="k">NIM</div><div class="v">${esc(app.nim)}</div></div>
        <div class="kv-item"><div class="k">Periode Pelaksanaan</div><div class="v">${esc(app.startDateLabel)} – ${esc(app.endDateLabel)}</div></div>
        <div class="kv-item"><div class="k">Divisi Penempatan</div><div class="v">${esc(app.division || 'Menunggu penugasan HCBP')}</div></div>
        <div class="kv-item"><div class="k">Mentor Divisi</div><div class="v">${esc(app.mentorName ? `${app.mentorName} (${app.mentorTitle})` : 'Menunggu penugasan HCBP')}</div></div>
      </div>
      <div class="kv-item"><div class="k">Judul Penelitian</div><div class="v">${esc(app.researchTitle)}</div></div>
      <div class="action-row">
        <button type="button" class="secondary btn-sm" id="btn-status-save-card">${ICONS.download}Simpan Kartu Kode (PNG)</button>
      </div>
    </div>
    ${downloadsHtml}
    ${revisionHtml}
    ${(app.mentorSignature || app.smSignature) ? `<div class="panel stack-sm"><h3>Status Tanda Tangan QR Code</h3>${renderSignatureCardsHtml(app)}</div>` : ''}
    <div class="panel stack-sm">
      <h3>Timeline Proses (WIB)</h3>
      ${renderTimelineHtml(app.timeline)}
    </div>
  `;

  const saveCardBtn = $('btn-status-save-card');
  if (saveCardBtn) {
    saveCardBtn.addEventListener('click', async () => {
      try {
        const asset = await generateReceiptCardPng({
          code: app.code,
          fullName: app.fullName,
          nim: app.nim,
          email: app.email,
          university: app.university,
          researchTitle: app.researchTitle,
          createdAtWib: app.createdAtWib,
          statusUrl: currentBaseUrl() + '?mode=status&code=' + encodeURIComponent(app.code)
        });
        if (asset.blob) triggerBlobDownload(asset.blob, asset.fileName);
        notify('Kartu Bukti Kode (PNG) berhasil diunduh.');
      } catch (err) {
        notify('Gagal membuat gambar kartu kode.', 'error');
      }
    });
  }

  host.querySelectorAll('[data-pub-dl]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await rpc('downloadPublicFinalDoc', {
          code: lastCheckedCreds.code,
          email: lastCheckedCreds.email,
          kind: btn.dataset.pubDl
        }, 'Menyiapkan unduhan PDF…');
        openPdfFromBase64(res.fileName, res.base64, true);
        notify('Dokumen berhasil diunduh.');
      } catch (err) {
        notify(err.message, 'error');
      }
    });
  });

  if (app.status === 'revision_required') {
    bindUppercaseUniversity($('rv-university'));
    bindPdfInput('rv-proposal', 'rv-proposal-meta', false);
    bindPdfInput('rv-letter', 'rv-letter-meta', false);
    $('revision-form').addEventListener('submit', async ev => {
      ev.preventDefault();
      showAlert($('rev-error'), '');
      try {
        const uErr = validateUniversityMessage($('rv-university').value.toUpperCase());
        if (uErr) throw new Error(uErr);
        const pFile = $('rv-proposal').files[0];
        const lFile = $('rv-letter').files[0];
        let proposalBase64 = '', letterBase64 = '';
        if (pFile) {
          const chk = await validatePdfFile(pFile);
          if (!chk.ok) throw new Error('Proposal: ' + chk.error);
          proposalBase64 = await fileToBase64(pFile);
        }
        if (lFile) {
          const chk = await validatePdfFile(lFile);
          if (!chk.ok) throw new Error('Surat Permohonan: ' + chk.error);
          letterBase64 = await fileToBase64(lFile);
        }
        const res = await rpc('submitResearchRevision', {
          code: lastCheckedCreds.code,
          email: lastCheckedCreds.email,
          fullName: $('rv-fullName').value.trim(),
          nim: $('rv-nim').value.trim(),
          phone: $('rv-phone').value.trim(),
          university: $('rv-university').value.trim().toUpperCase(),
          major: $('rv-major').value.trim(),
          researchTitle: $('rv-researchTitle').value.trim(),
          requiredData: $('rv-requiredData').value.trim(),
          startDate: $('rv-startDate').value,
          endDate: $('rv-endDate').value,
          revisionNote: $('rv-note').value.trim(),
          proposalBase64,
          letterBase64
        }, 'Mengirim revisi pengajuan…');
        notify(res.message);
        renderStatusResult(res.application);
      } catch (err) {
        showAlert($('rev-error'), err.message);
      }
    });
  }
}

// =============================================================================
// 3. MENTOR UNIQUE LINK REVIEW & QR SIGN (?mentor=<token>)
// =============================================================================
async function initMentorView(mentorToken) {
  showShell('mentor-shell');
  const host = $('mentor-content');
  try {
    const res = await rpc('getMentorReviewPublic', { token: mentorToken }, 'Membuka berkas pengajuan…');
    renderMentorPage(mentorToken, res.application, res.canAct);
  } catch (err) {
    host.innerHTML = `<div class="panel danger-top stack">
      <div class="alert alert-error">${ICONS.alert}<div class="alert-body"><strong>Tautan Tidak Berlaku</strong>${esc(err.message)}</div></div>
    </div>`;
  }
}

function renderMentorPage(mentorToken, app, canAct) {
  const host = $('mentor-content');
  host.innerHTML = `<div class="stack">
    <div class="panel stack">
      <div class="between">
        <div>
          <span class="eyebrow mono">${esc(app.code)}</span>
          <h2>Peninjauan Pengajuan Penelitian</h2>
          <p class="small muted">Mentor ditugaskan: <strong>${esc(app.mentorName)}</strong> — ${esc(app.mentorTitle)} (${esc(app.division)})</p>
        </div>
        <span class="badge ${statusBadgeClass(app.status)}">${esc(app.statusLabel)}</span>
      </div>
      <div class="kv-grid">
        <div class="kv-item"><div class="k">Nama Mahasiswa</div><div class="v">${esc(app.fullName)}</div></div>
        <div class="kv-item"><div class="k">NIM</div><div class="v">${esc(app.nim)}</div></div>
        <div class="kv-item"><div class="k">Universitas</div><div class="v"><strong>${esc(app.university)}</strong></div></div>
        <div class="kv-item"><div class="k">Jurusan / Prodi</div><div class="v">${esc(app.major)}</div></div>
        <div class="kv-item"><div class="k">Periode</div><div class="v">${esc(app.startDateLabel)} – ${esc(app.endDateLabel)}</div></div>
        <div class="kv-item"><div class="k">Kontak Mahasiswa</div><div class="v"><a href="${esc(app.waUrl)}" target="_blank" rel="noopener">${esc(app.phoneDisplay)} (WA)</a></div></div>
      </div>
      <div class="kv-item"><div class="k">Judul Penelitian</div><div class="v"><strong>${esc(app.researchTitle)}</strong></div></div>
      <div class="kv-item"><div class="k">Data yang Dibutuhkan</div><div class="v">${esc(app.requiredData)}</div></div>
      <div class="action-row">
        <button type="button" class="secondary" data-m-doc="proposal">${ICONS.pdf}Lihat Proposal (PDF)</button>
        <button type="button" class="secondary" data-m-doc="request_letter">${ICONS.pdf}Lihat Surat Permohonan (PDF)</button>
      </div>
    </div>

    ${canAct ? `<div class="panel success-top stack">
      <h3>Keputusan Persetujuan Mentor</h3>
      <p class="small muted">Dengan menekan <strong>Setujui &amp; Bubuhkan TTD QR Code</strong>, sistem akan menerbitkan tanda tangan elektronik terverifikasi atas nama Anda dan meneruskan berkas ke SM HCBP.</p>
      <div id="mentor-err" class="alert alert-error" role="alert" hidden></div>
      <div class="field">
        <label for="mentor-note">Catatan / Alasan Penolakan (wajib jika menolak)</label>
        <textarea id="mentor-note" placeholder="Tambahkan catatan arahan atau alasan penolakan…"></textarea>
      </div>
      <div class="action-row">
        <button type="button" id="btn-mentor-approve" class="success">${ICONS.check}Setujui &amp; Bubuhkan TTD QR Code</button>
        <button type="button" id="btn-mentor-reject" class="danger">Tolak Pengajuan</button>
      </div>
    </div>` : `<div class="panel stack-sm">
      <h3>Status Persetujuan</h3>
      <p class="small muted">Tindakan Anda telah tercatat. Berikut status tanda tangan resmi dokumen ini.</p>
      ${renderSignatureCardsHtml(app)}
    </div>`}
  </div>`;

  host.querySelectorAll('[data-m-doc]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await rpc('downloadDocByMentorToken', { token: mentorToken, kind: btn.dataset.mDoc }, 'Membuka dokumen PDF…');
        openPdfFromBase64(res.fileName, res.base64, false);
      } catch (err) {
        notify(err.message, 'error');
      }
    });
  });

  if (canAct) {
    $('btn-mentor-approve').addEventListener('click', async () => {
      showAlert($('mentor-err'), '');
      try {
        const res = await rpc('submitMentorDecision', {
          token: mentorToken,
          decision: 'approve',
          note: $('mentor-note').value.trim()
        }, 'Membubuhkan TTD QR Code Mentor…');
        notify(res.message);
        renderMentorPage(mentorToken, res.application, false);
      } catch (err) {
        showAlert($('mentor-err'), err.message);
      }
    });
    $('btn-mentor-reject').addEventListener('click', async () => {
      showAlert($('mentor-err'), '');
      const reason = $('mentor-note').value.trim();
      if (!reason) {
        showAlert($('mentor-err'), 'Mohon isi alasan penolakan pada kolom catatan terlebih dahulu.');
        $('mentor-note').focus();
        return;
      }
      try {
        const res = await rpc('submitMentorDecision', {
          token: mentorToken,
          decision: 'reject',
          note: reason
        }, 'Menyimpan penolakan…');
        notify(res.message, 'info');
        renderMentorPage(mentorToken, res.application, false);
      } catch (err) {
        showAlert($('mentor-err'), err.message);
      }
    });
  }
}

// =============================================================================
// 4. PUBLIC QR VERIFICATION PAGE (?verify=<token>)
// =============================================================================
async function initVerifyView(verifyToken) {
  showShell('verify-shell');
  const host = $('verify-content');
  try {
    const res = await rpc('verifyQrSignature', { token: verifyToken }, 'Memverifikasi tanda tangan QR…');
    if (!res || !res.valid) {
      host.innerHTML = `<div class="verify-banner invalid">
        <div class="verify-seal">${ICONS.xCircle}</div>
        <h1>Dokumen Tidak Terdaftar</h1>
        <p class="muted">${esc((res && res.message) || 'Kode QR tidak ditemukan pada sistem resmi.')}</p>
      </div>`;
      return;
    }
    const s = res.signature;
    host.innerHTML = `<div class="stack">
      <div class="verify-banner">
        <div class="verify-seal">${ICONS.shield}</div>
        <span class="badge good" style="margin-bottom:8px">Dokumen Terverifikasi Resmi ${esc(BRAND.companyShort)}</span>
        <h1 style="margin:6px 0">${esc(s.signerName)}</h1>
        <p class="muted">${esc(s.signerTitle)} (${esc(s.roleLabel)})</p>
        <p class="small subtle">Disahkan pada <strong>${esc(s.signedAtWib)}</strong></p>
      </div>
      <div class="panel stack">
        <h3>Detail Pengajuan Penelitian</h3>
        <div class="kv-grid">
          <div class="kv-item"><div class="k">Kode Pengajuan</div><div class="v mono"><strong>${esc(s.code)}</strong></div></div>
          <div class="kv-item"><div class="k">Status Dokumen</div><div class="v">${esc(s.applicationStatusLabel)}</div></div>
          <div class="kv-item"><div class="k">Nama Mahasiswa</div><div class="v">${esc(s.studentName)} (${esc(s.nim)})</div></div>
          <div class="kv-item"><div class="k">Universitas</div><div class="v"><strong>${esc(s.university)}</strong></div></div>
          <div class="kv-item"><div class="k">Jurusan / Prodi</div><div class="v">${esc(s.major)}</div></div>
          <div class="kv-item"><div class="k">Divisi Penempatan</div><div class="v">${esc(s.division || '-')}</div></div>
          <div class="kv-item"><div class="k">Waktu Pelaksanaan</div><div class="v">${esc(s.startDateLabel)} – ${esc(s.endDateLabel)}</div></div>
          <div class="kv-item"><div class="k">Nomor Surat Balasan</div><div class="v">${esc(s.replyLetterNumber || 'Belum diterbitkan')}</div></div>
        </div>
        <div class="kv-item"><div class="k">Judul Penelitian</div><div class="v"><strong>${esc(s.researchTitle)}</strong></div></div>
        <div class="kv-item"><div class="k">ID Verifikasi / Sidik Jari Dokumen</div><div class="v mono small">${esc(s.verifyToken)} / ${esc(s.fingerprint)}</div></div>
      </div>
    </div>`;
  } catch (err) {
    host.innerHTML = `<div class="verify-banner invalid"><div class="verify-seal">${ICONS.xCircle}</div><h1>Gagal Memverifikasi</h1><p class="muted">${esc(err.message)}</p></div>`;
  }
}

// =============================================================================
// 5. INTERNAL LOGIN & DASHBOARD (ADMIN HCBP & SM HCBP)
// =============================================================================
function bindLoginForm() {
  document.querySelectorAll('[data-password-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.passwordToggle);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
  });

  $('login-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    showAlert($('login-error'), '');
    if (!ev.currentTarget.checkValidity()) {
      [...ev.currentTarget.elements].forEach(el => { if (el.checkValidity && !el.checkValidity()) { el.classList.add('user-invalid-fallback'); syncAria(el); } });
      ev.currentTarget.querySelector(':invalid')?.focus();
      return;
    }
    try {
      const res = await rpc('login', {
        email: $('li-email').value.trim().toLowerCase(),
        password: $('li-password').value
      }, 'Memverifikasi akun…');
      sessionToken = res.token;
      try { sessionStorage.setItem('simag-portal-session', sessionToken); } catch (_) {}
      $('li-password').value = '';
      dashboardState = res.dashboard;
      smAutoFilterApplied = false;
      renderWorkspace();
    } catch (err) {
      showAlert($('login-error'), err.message);
    }
  });
}

async function loadDashboard() {
  try {
    dashboardState = await rpc('dashboard', {}, 'Memuat dashboard…');
    renderWorkspace();
  } catch (err) {
    sessionToken = '';
    try { sessionStorage.removeItem('simag-portal-session'); } catch (_) {}
    showShell('login-shell');
    showAlert($('login-error'), err.message);
  }
}

function renderWorkspace() {
  if (!dashboardState) return;
  showShell('workspace-shell');
  const u = dashboardState.user;
  const isAdmin = u.role === 'admin';
  if (!isAdmin && !smAutoFilterApplied) {
    $('ws-status-filter').value = 'waiting_sm';
    smAutoFilterApplied = true;
  }
  $('ws-role-subtitle').textContent = isAdmin ? 'Admin HCBP' : 'Senior Manager HCBP';
  $('ws-user-badge').textContent = `${u.name} (${isAdmin ? 'Admin' : 'SM HCBP'})`;
  $('ws-heading').textContent = isAdmin ? 'Daftar Pengajuan Penelitian' : 'Antrean Pengesahan TTD SM HCBP';
  $('ws-subheading').textContent = isAdmin
    ? 'Seluruh waktu dalam WIB (Asia/Jakarta). Kuota email dijaga ketat.'
    : 'Default menampilkan pengajuan yang siap ditandatangani (setelah Mentor selesai TTD QR). Klik kartu lain untuk melihat riwayat.';
  $('btn-export-csv').hidden = !isAdmin;
  document.querySelectorAll('[data-admin-only]').forEach(el => { el.hidden = !isAdmin; });
  if (isAdmin && dashboardState.mailQuota != null) {
    $('ws-mail-quota').hidden = false;
    $('ws-mail-quota').textContent = `Sisa kuota email: ${dashboardState.mailQuota}`;
  } else {
    $('ws-mail-quota').hidden = true;
  }

  // Populate divisions filter
  const divSel = $('ws-division-filter');
  const prevDiv = divSel.value;
  divSel.innerHTML = '<option value="">Semua divisi</option>' +
    (dashboardState.divisions || []).map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
  divSel.value = prevDiv;

  if (!isAdmin && currentWsTab === 'settings') currentWsTab = 'research';
  switchWsTab(currentWsTab);
  renderKpis();
  renderResearchTable();
  if (isAdmin) renderSettingsTab();
}

function switchWsTab(tab) {
  currentWsTab = tab;
  document.querySelectorAll('[data-ws-tab]').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.wsTab === tab ? 'true' : 'false');
  });
  $('ws-tab-research').hidden = tab !== 'research';
  $('ws-tab-settings').hidden = tab !== 'settings';
}

function renderKpis() {
  const c = dashboardState.counts || {};
  const activeFilter = $('ws-status-filter').value;
  const items = [
    { key: '', label: 'Semua', val: c.total || 0, cls: '' },
    { key: 'submitted', label: 'Review HCBP', val: c.submitted || 0, cls: '' },
    { key: 'revision_required', label: 'Revisi', val: c.revision_required || 0, cls: 'warn' },
    { key: 'waiting_mentor', label: 'TTD Mentor', val: c.waiting_mentor || 0, cls: '' },
    { key: 'waiting_sm', label: 'TTD SM HCBP', val: c.waiting_sm || 0, cls: 'purple' },
    { key: 'approved_sm', label: 'Siap Terbit', val: c.approved_sm || 0, cls: 'good' },
    { key: 'completed', label: 'Selesai', val: c.completed || 0, cls: 'good' },
    { key: 'rejected', label: 'Ditolak', val: c.rejected || 0, cls: 'bad' }
  ];
  $('ws-kpi-grid').innerHTML = items.map(it =>
    `<button type="button" class="kpi-card ${it.cls}" data-kpi-status="${esc(it.key)}" aria-pressed="${activeFilter === it.key ? 'true' : 'false'}">
      <span class="kpi-label">${esc(it.label)}</span>
      <span class="kpi-val">${it.val}</span>
    </button>`
  ).join('');
  $('ws-kpi-grid').querySelectorAll('[data-kpi-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      $('ws-status-filter').value = btn.dataset.kpiStatus;
      renderKpis();
      renderResearchTable();
    });
  });
}

function filteredApps() {
  const q = $('ws-search').value.trim().toLowerCase();
  const st = $('ws-status-filter').value;
  const dv = $('ws-division-filter').value;
  return (dashboardState.applications || []).filter(a => {
    if (st && a.status !== st) return false;
    if (dv && a.division !== dv) return false;
    if (q) {
      const hay = [a.code, a.fullName, a.nim, a.email, a.university, a.major, a.researchTitle, a.mentorName, a.division].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderResearchTable() {
  const list = filteredApps();
  const host = $('ws-table-container');
  if (!list.length) {
    host.innerHTML = `<div class="empty-state"><strong>Belum ada data pengajuan yang sesuai filter.</strong><p class="small muted">Coba ubah kata kunci pencarian atau reset filter status.</p></div>`;
    return;
  }
  host.innerHTML = `<div class="table-wrap" tabindex="0" role="region" aria-label="Tabel pengajuan penelitian">
    <table>
      <thead>
        <tr>
          <th>Kode</th>
          <th>Mahasiswa &amp; Universitas</th>
          <th>Judul Penelitian</th>
          <th>Divisi &amp; Mentor</th>
          <th>Status</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
        ${list.map(a => `<tr>
          <td data-label="Kode"><span class="mono cell-title">${esc(a.code)}</span><div class="cell-sub">${esc(a.createdAtWib)}</div></td>
          <td data-label="Mahasiswa">
            <div class="cell-title">${esc(a.fullName)} (${esc(a.nim)})</div>
            <div class="cell-sub">${esc(a.university)} • ${esc(a.major)}</div>
            <div class="inline" style="gap:8px;margin-top:4px">
              <a class="small" href="${esc(a.waUrl)}" target="_blank" rel="noopener">WA ${esc(a.phoneDisplay)}</a>
              <a class="small" href="${esc(a.telUrl)}">Telp</a>
            </div>
          </td>
          <td data-label="Judul Penelitian">${esc(a.researchTitle)}<div class="cell-sub">${esc(a.startDateLabel)} – ${esc(a.endDateLabel)}</div></td>
          <td data-label="Divisi &amp; Mentor">${a.division ? `<strong>${esc(a.division)}</strong><div class="cell-sub">${esc(a.mentorName)}</div>` : '<span class="muted small">Belum ditentukan</span>'}</td>
          <td data-label="Status"><span class="badge ${statusBadgeClass(a.status)}">${esc(a.statusLabel)}</span></td>
          <td data-label="Aksi" class="td-actions">
            <button type="button" class="btn-sm" data-open-app="${esc(a.id)}">${
              dashboardState.user.role === 'sm_hcbp' && a.status === 'waiting_sm' ? 'Tinjau &amp; TTD QR' :
              dashboardState.user.role === 'admin' && a.status === 'submitted' ? 'Review' :
              dashboardState.user.role === 'admin' && a.status === 'approved_sm' ? 'Terbitkan Surat' : 'Detail'
            }</button>
          </td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
  host.querySelectorAll('[data-open-app]').forEach(btn => {
    btn.addEventListener('click', () => openApplicationDrawer(btn.dataset.openApp));
  });
}

function openApplicationDrawer(appId) {
  const app = (dashboardState.applications || []).find(a => a.id === appId);
  if (!app) return;
  const user = dashboardState.user;
  const isAdmin = user.role === 'admin';
  const isSm = user.role === 'sm_hcbp';

  $('modal-title').textContent = `${app.fullName}`;
  $('modal-subtitle').textContent = `${app.code} • ${app.university}`;
  const badge = $('modal-badge');
  badge.hidden = false;
  badge.className = `badge ${statusBadgeClass(app.status)}`;
  badge.textContent = app.statusLabel;

  const divOptions = (dashboardState.divisions || []).map(d => `<option value="${esc(d)}" ${d === app.division ? 'selected' : ''}>${esc(d)}</option>`).join('');

  let actionPanelHtml = '';
  if (isAdmin && app.status === 'submitted') {
    actionPanelHtml = `<div class="dialog-section">
      <h3>Review Awal Admin HCBP</h3>
      <div id="dlg-err" class="alert alert-error" role="alert" hidden></div>
      <div class="grid2">
        <div class="field">
          <label for="rv-div">Divisi Tujuan</label>
          <select id="rv-div"><option value="">Pilih Divisi…</option>${divOptions}</select>
        </div>
        <div class="field"><label for="rv-mname">Nama Mentor</label><input id="rv-mname" type="text" placeholder="Nama lengkap mentor" value="${esc(app.mentorName)}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="rv-mtitle">Jabatan Mentor</label><input id="rv-mtitle" type="text" placeholder="Contoh: Assistant Manager Engineering" value="${esc(app.mentorTitle)}"></div>
        <div class="field"><label for="rv-mphone">No. WA Mentor (Opsional)</label><input id="rv-mphone" type="tel" placeholder="08xxxxxxxxxx" value="${esc(app.mentorPhoneDisplay)}"></div>
      </div>
      <div class="field"><label for="rv-memail">Email Mentor (Opsional)</label><input id="rv-memail" type="email" placeholder="mentor@inka.co.id" value="${esc(app.mentorEmail)}"></div>
      <div class="field"><label for="rv-hnote">Catatan / Instruksi Revisi / Alasan Penolakan</label><textarea id="rv-hnote" placeholder="Wajib diisi jika meminta revisi atau menolak pengajuan."></textarea></div>
      <div class="action-row">
        <button type="button" id="btn-hcbp-acc" class="success">${ICONS.check}ACC Awal &amp; Terbitkan Link Mentor</button>
        <button type="button" id="btn-hcbp-rev" class="secondary">Minta Revisi (Kirim Email)</button>
        <button type="button" id="btn-hcbp-rej" class="danger">Tolak Pengajuan</button>
      </div>
    </div>`;
  } else if (isAdmin && app.status === 'waiting_mentor') {
    actionPanelHtml = `<div class="dialog-section">
      <h3>Link Unik Persetujuan Mentor</h3>
      <p class="small muted">Salin atau kirim tautan berikut ke <strong>${esc(app.mentorName)}</strong> (${esc(app.division)}) untuk meninjau berkas &amp; membubuhkan TTD QR Code.</p>
      <div class="copy-row">
        <input id="mentor-link-box" type="text" readonly value="${esc(app.mentorReviewUrl || '')}">
        <button type="button" id="btn-copy-mlink" class="secondary">${ICONS.copy}Salin Link</button>
        ${app.mentorWaUrl ? `<a class="btn success" href="${esc(app.mentorWaUrl)}" target="_blank" rel="noopener">${ICONS.wa}Kirim WA</a>` : ''}
      </div>
      <details style="margin-top:6px">
        <summary class="small" style="cursor:pointer;color:var(--primary);font-weight:600">Ganti Mentor / Buat Ulang Link (link lama akan hangus)</summary>
        <div class="stack-sm" style="margin-top:10px">
          <div id="dlg-err" class="alert alert-error" role="alert" hidden></div>
          <div class="grid2">
            <div class="field"><label for="rm-div">Divisi</label><select id="rm-div">${divOptions}</select></div>
            <div class="field"><label for="rm-name">Nama Mentor Baru</label><input id="rm-name" type="text" value="${esc(app.mentorName)}"></div>
          </div>
          <div class="grid2">
            <div class="field"><label for="rm-title">Jabatan Mentor</label><input id="rm-title" type="text" value="${esc(app.mentorTitle)}"></div>
            <div class="field"><label for="rm-phone">No. WA Mentor</label><input id="rm-phone" type="tel" value="${esc(app.mentorPhoneDisplay)}"></div>
          </div>
          <button type="button" id="btn-reassign-mentor" class="secondary">Perbarui Mentor &amp; Rotasi Link</button>
        </div>
      </details>
    </div>`;
  } else if (app.status === 'waiting_sm') {
    if (isSm) {
      actionPanelHtml = `<div class="dialog-section">
        <h3>Pengesahan &amp; TTD QR Code SM HCBP</h3>
        <p class="small muted">Mentor telah selesai menandatangani. Setelah Anda menyetujui, sistem otomatis menerbitkan <strong>PDF Lembar Persetujuan Penelitian Resmi</strong> ber-Kop ${esc(BRAND.companyShort)} dengan 2 QR Code.</p>
        <div id="dlg-err" class="alert alert-error" role="alert" hidden></div>
        <div class="field"><label for="sm-note">Catatan / Alasan Penolakan (wajib jika menolak)</label><textarea id="sm-note" placeholder="Catatan pengesahan atau alasan penolakan…"></textarea></div>
        <div class="action-row">
          <button type="button" id="btn-sm-approve" class="success">${ICONS.check}Setujui &amp; Bubuhkan TTD QR Code</button>
          <button type="button" id="btn-sm-reject" class="danger">Tolak Pengajuan</button>
        </div>
      </div>`;
    } else {
      const smNameLabel = (dashboardState.settings && dashboardState.settings.smName) || 'ANDY HERMAWAN';
      actionPanelHtml = `<div class="alert">${ICONS.info}<div class="alert-body"><strong>Menunggu TTD Mandiri SM HCBP</strong>Pengajuan ini sudah masuk ke antrean Dashboard akun mandiri <strong>SM HCBP (${esc(smNameLabel)})</strong> untuk ditinjau &amp; disahkan dengan TTD QR Code.</div></div>`;
    }
  } else if (isAdmin && app.status === 'approved_sm') {
    actionPanelHtml = `<div class="dialog-section">
      <h3>Penerbitan Surat Balasan Final (Hybrid)</h3>
      <p class="small muted">Lembar Persetujuan Ber-QR Code telah dibuat otomatis. Anda dapat mengisi Nomor Surat Balasan (akan otomatis diperbarui pada PDF Ber-QR) dan opsional mengunggah PDF Surat Balasan Resmi.</p>
      <div id="dlg-err" class="alert alert-error" role="alert" hidden></div>
      <div class="field"><label for="pub-lnum">Nomor Surat Balasan (Opsional)</label><input id="pub-lnum" type="text" placeholder="Contoh: B.012/INKA/HCBP/XII/2026" value="${esc(app.replyLetterNumber)}"></div>
      <div class="field file-box">
        <label for="pub-reply-pdf">Unggah PDF Surat Balasan Resmi (Opsional)</label>
        <input id="pub-reply-pdf" type="file" accept="application/pdf,.pdf">
        <div id="pub-reply-meta" class="file-meta" hidden></div>
      </div>
      <div class="field"><label for="pub-note">Catatan untuk Mahasiswa (Opsional)</label><textarea id="pub-note" placeholder="Contoh: Silakan melapor ke Pos Keamanan Utama membawa KTM dan surat balasan ini."></textarea></div>
      <button type="button" id="btn-publish-final" class="success">${ICONS.check}Terbitkan Surat Final &amp; Kirim Email ke Mahasiswa</button>
    </div>`;
  }

  if (isSm && app.status !== 'waiting_sm') {
    const nextWaiting = (dashboardState.applications || []).filter(a => a.status === 'waiting_sm' && a.id !== app.id);
    if (nextWaiting.length) {
      actionPanelHtml += `<div class="dialog-section">
        <div class="between">
          <div>
            <strong>Masih ada ${nextWaiting.length} pengajuan menunggu TTD Anda</strong>
            <div class="small muted">Lanjutkan langsung tanpa menutup panel.</div>
          </div>
          <button type="button" id="btn-sm-next-queue">Buka Antrean Berikutnya (${nextWaiting.length})</button>
        </div>
      </div>`;
    }
  }

  $('modal-body').innerHTML = `
    <div class="dialog-section">
      <div class="between">
        <h3>Identitas &amp; Kontak Mahasiswa</h3>
        <div class="action-row">
          <a class="btn secondary btn-sm" href="${esc(app.waUrl)}" target="_blank" rel="noopener">${ICONS.wa}WhatsApp</a>
          <a class="btn secondary btn-sm" href="${esc(app.telUrl)}">${ICONS.phone}Telepon</a>
        </div>
      </div>
      <div class="kv-grid">
        <div class="kv-item"><div class="k">NIM</div><div class="v">${esc(app.nim)}</div></div>
        <div class="kv-item"><div class="k">Email</div><div class="v">${esc(app.email)}</div></div>
        <div class="kv-item"><div class="k">Universitas</div><div class="v"><strong>${esc(app.university)}</strong></div></div>
        <div class="kv-item"><div class="k">Jurusan / Prodi</div><div class="v">${esc(app.major)}</div></div>
        <div class="kv-item"><div class="k">Pelaksanaan</div><div class="v">${esc(app.startDateLabel)} – ${esc(app.endDateLabel)}</div></div>
        <div class="kv-item"><div class="k">No. Telepon / WA</div><div class="v">${esc(app.phoneDisplay)}</div></div>
      </div>
      <div class="kv-item"><div class="k">Judul Penelitian</div><div class="v"><strong>${esc(app.researchTitle)}</strong></div></div>
      <div class="kv-item"><div class="k">Data yang Dibutuhkan</div><div class="v">${esc(app.requiredData)}</div></div>
      <div class="action-row">
        ${app.hasProposal ? `<button type="button" class="secondary btn-sm" data-int-dl="proposal">${ICONS.pdf}Proposal PDF</button>` : ''}
        ${app.hasRequestLetter ? `<button type="button" class="secondary btn-sm" data-int-dl="request_letter">${ICONS.pdf}Surat Permohonan PDF</button>` : ''}
        ${app.hasApprovalSheet ? `<button type="button" class="secondary btn-sm" data-int-dl="approval_sheet">${ICONS.pdf}Lembar Persetujuan QR</button>` : ''}
        ${app.hasReplyLetter ? `<button type="button" class="secondary btn-sm" data-int-dl="reply_letter">${ICONS.pdf}Surat Balasan Resmi</button>` : ''}
      </div>
    </div>

    ${actionPanelHtml}

    <div class="dialog-section">
      <h3>Tanda Tangan Elektronik QR Code</h3>
      ${renderSignatureCardsHtml(app)}
    </div>

    <div class="dialog-section">
      <h3>Riwayat Timeline (WIB)</h3>
      ${renderTimelineHtml(app.timeline)}
    </div>
  `;

  $('modal-body').querySelectorAll('[data-int-dl]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await rpc('downloadInternalDoc', { id: app.id, kind: btn.dataset.intDl }, 'Membuka dokumen PDF…');
        openPdfFromBase64(res.fileName, res.base64, false);
      } catch (err) {
        notify(err.message, 'error');
      }
    });
  });

  if (isAdmin && app.status === 'submitted') {
    $('btn-hcbp-acc').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const res = await rpc('reviewByHcbp', {
          id: app.id, revision: app.revision, decision: 'approve_initial',
          division: $('rv-div').value, mentorName: $('rv-mname').value.trim(),
          mentorTitle: $('rv-mtitle').value.trim(), mentorPhone: $('rv-mphone').value.trim(),
          mentorEmail: $('rv-memail').value.trim(), note: $('rv-hnote').value.trim()
        }, 'Menerbitkan link persetujuan Mentor…');
        notify(res.message);
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
    $('btn-hcbp-rev').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const res = await rpc('reviewByHcbp', {
          id: app.id, revision: app.revision, decision: 'revision', note: $('rv-hnote').value.trim()
        }, 'Menyimpan permintaan revisi…');
        notify(res.message);
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
    $('btn-hcbp-rej').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const res = await rpc('reviewByHcbp', {
          id: app.id, revision: app.revision, decision: 'reject', note: $('rv-hnote').value.trim()
        }, 'Menolak pengajuan…');
        notify(res.message, 'info');
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
  }

  if (isAdmin && app.status === 'waiting_mentor') {
    $('btn-copy-mlink').addEventListener('click', () => copyText($('mentor-link-box').value, 'Link persetujuan Mentor disalin.'));
    $('btn-reassign-mentor').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const res = await rpc('reassignMentor', {
          id: app.id, revision: app.revision, division: $('rm-div').value,
          mentorName: $('rm-name').value.trim(), mentorTitle: $('rm-title').value.trim(),
          mentorPhone: $('rm-phone').value.trim()
        }, 'Merotasi tautan Mentor…');
        notify(res.message);
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
  }

  const nextQueueBtn = $('btn-sm-next-queue');
  if (nextQueueBtn) {
    nextQueueBtn.addEventListener('click', () => {
      const nextItem = (dashboardState.applications || []).find(a => a.status === 'waiting_sm' && a.id !== app.id);
      if (nextItem) openApplicationDrawer(nextItem.id);
    });
  }

  if (isSm && app.status === 'waiting_sm') {
    $('btn-sm-approve').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const res = await rpc('submitSmDecision', {
          id: app.id, revision: app.revision, decision: 'approve', note: $('sm-note').value.trim()
        }, 'Membubuhkan TTD QR SM HCBP & membuat PDF resmi…');
        notify(res.message);
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
    $('btn-sm-reject').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const res = await rpc('submitSmDecision', {
          id: app.id, revision: app.revision, decision: 'reject', note: $('sm-note').value.trim()
        }, 'Menolak pengajuan…');
        notify(res.message, 'info');
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
  }

  if (isAdmin && app.status === 'approved_sm') {
    bindPdfInput('pub-reply-pdf', 'pub-reply-meta', false);
    $('btn-publish-final').addEventListener('click', async () => {
      showAlert($('dlg-err'), '');
      try {
        const f = $('pub-reply-pdf').files[0];
        let replyLetterBase64 = '';
        if (f) {
          const chk = await validatePdfFile(f);
          if (!chk.ok) throw new Error(chk.error);
          replyLetterBase64 = await fileToBase64(f);
        }
        const res = await rpc('publishFinalReply', {
          id: app.id, revision: app.revision,
          replyLetterNumber: $('pub-lnum').value.trim(),
          finalNote: $('pub-note').value.trim(),
          replyLetterBase64
        }, 'Menerbitkan surat final & mengirim email…');
        notify(res.message);
        await refreshAfterMutation(app.id);
      } catch (err) { showAlert($('dlg-err'), err.message); }
    });
  }

  if (!$('modal').open) $('modal').showModal();
}

async function refreshAfterMutation(reopenAppId) {
  dashboardState = await rpc('dashboard', {}, 'Memperbarui data…');
  renderWorkspace();
  if (reopenAppId) openApplicationDrawer(reopenAppId);
}

// =============================================================================
// 6. ADMIN SETTINGS & ACCOUNTS TAB
// =============================================================================
function renderSettingsTab() {
  const host = $('ws-tab-settings');
  const s = dashboardState.settings || {};
  const p2 = dashboardState.phase2 || {};
  const accounts = dashboardState.accounts || [];

  const hasSmAccount = accounts.some(acc => acc.role === 'sm_hcbp' && acc.active);
  const prefillSmName = !hasSmAccount ? (s.smName || 'ANDY HERMAWAN') : '';
  const prefillSmTitle = !hasSmAccount ? (s.smTitle || 'Senior Manager Human Capital Business Partner') : '';

  host.innerHTML = `
    <div class="panel stack">
      <div class="between">
        <div>
          <span class="eyebrow">Manajemen Akses Internal</span>
          <h2>Akun Admin HCBP &amp; SM HCBP</h2>
        </div>
      </div>
      ${!hasSmAccount ? `<div class="alert alert-warn">${ICONS.alert}<div class="alert-body"><strong>Akun Mandiri SM HCBP Belum Aktif</strong>Silakan buat akun login untuk <strong>${esc(prefillSmName)}</strong> di form bawah ini (tinggal isi Email &amp; Password minimal 12 karakter) agar SM HCBP bisa menandatangani antrean pengajuan secara mandiri.</div></div>` : ''}
      <div class="table-wrap" tabindex="0" role="region" aria-label="Daftar akun internal">
        <table>
          <thead><tr><th>Nama &amp; Jabatan</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${accounts.map(acc => `<tr>
              <td data-label="Nama"><div class="cell-title">${esc(acc.name)}</div><div class="cell-sub">${esc(acc.title || '-')}</div></td>
              <td data-label="Email">${esc(acc.email)}</td>
              <td data-label="Peran"><span class="badge ${acc.role === 'sm_hcbp' ? 'purple' : 'info'}">${acc.role === 'sm_hcbp' ? 'SM HCBP' : 'Admin HCBP'}</span></td>
              <td data-label="Status"><span class="badge ${acc.active ? 'good' : 'bad'}">${acc.active ? 'Aktif' : 'Nonaktif'}</span></td>
              <td data-label="Aksi" class="td-actions">
                ${acc.isOwner ? '<span class="small muted">Pemilik</span>' : `<button type="button" class="secondary btn-sm" data-toggle-acc="${esc(acc.email)}">${acc.active ? 'Nonaktifkan' : 'Aktifkan'}</button>`}
              </td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <form id="account-form" class="stack" style="border-top:1px solid var(--border);padding-top:14px">
        <h3>Tambah / Perbarui Akun Internal</h3>
        <div class="grid2">
          <div class="field"><label for="acc-email">Email</label><input id="acc-email" type="email" required placeholder="andy.hermawan@inka.co.id"></div>
          <div class="field"><label for="acc-name">Nama Lengkap</label><input id="acc-name" type="text" required value="${esc(prefillSmName)}"></div>
        </div>
        <div class="grid3">
          <div class="field"><label for="acc-role">Peran</label><select id="acc-role"><option value="sm_hcbp">SM HCBP</option><option value="admin">Admin HCBP</option></select></div>
          <div class="field"><label for="acc-title">Jabatan</label><input id="acc-title" type="text" placeholder="Senior Manager Human Capital Business Partner" value="${esc(prefillSmTitle)}"></div>
          <div class="field"><label for="acc-pass">Password (min. 12 karakter)</label><input id="acc-pass" type="password" minlength="12" placeholder="Wajib untuk akun baru"></div>
        </div>
        <div><button type="submit">Simpan Akun</button></div>
      </form>
    </div>

    <div class="panel stack">
      <div>
        <span class="eyebrow">Konfigurasi Portal &amp; Fase 2</span>
        <h2>Daftar Divisi &amp; Pengaturan Assessment</h2>
      </div>
      <div class="alert">${ICONS.info}<div class="alert-body"><strong>Status Rotasi Mingguan Fase 2 (WIB)</strong>Paket aktif minggu ini: <strong>Paket ${esc(p2.activePackage || 'A')}</strong> (${esc(p2.rotationSource === 'manual_override' ? 'Override Manual' : 'Rotasi Otomatis Senin 00:00 WIB')}) • ${esc(p2.weekStartWib || '')} s/d ${esc(p2.weekEndWib || '')}</div></div>
      <form id="settings-form" class="stack">
        <div class="form-section-title" style="border-bottom:0;padding-bottom:0">Identitas Default Pejabat SM HCBP</div>
        <div class="grid2">
          <div class="field"><label for="set-sm-name">Nama Lengkap SM HCBP</label><input id="set-sm-name" type="text" placeholder="ANDY HERMAWAN" value="${esc(s.smName || 'ANDY HERMAWAN')}"></div>
          <div class="field"><label for="set-sm-title">Jabatan SM HCBP</label><input id="set-sm-title" type="text" placeholder="Senior Manager Human Capital Business Partner" value="${esc(s.smTitle || 'Senior Manager Human Capital Business Partner')}"></div>
        </div>
        <div class="field">
          <label for="set-frontend-url">URL Frontend Resmi (GitHub Pages / Domain Kantor)</label>
          <span class="hint">Jika diisi (wajib <code>https://</code>), semua QR Code PDF, link Mentor, dan tombol email akan memakai alamat pendek ini.</span>
          <input id="set-frontend-url" type="url" placeholder="https://username.github.io/simag-portal/" value="${esc(s.frontendUrl || '')}">
        </div>
        <div class="field">
          <label for="set-divisions">Daftar Divisi ${esc(BRAND.companyShort)} (1 divisi per baris)</label>
          <textarea id="set-divisions" style="min-height:140px">${esc((s.divisions || []).join('\n'))}</textarea>
        </div>
        <div class="grid3">
          <div class="field">
            <label for="set-p2-override">Override Paket Assessment (Fase 2)</label>
            <select id="set-p2-override">
              <option value="" ${!s.phase2ManualPackage ? 'selected' : ''}>Otomatis Mingguan (A / B)</option>
              <option value="A" ${s.phase2ManualPackage === 'A' ? 'selected' : ''}>Paksa Paket A</option>
              <option value="B" ${s.phase2ManualPackage === 'B' ? 'selected' : ''}>Paksa Paket B</option>
            </select>
          </div>
          <div class="field"><label for="set-p2-grade">Passing Grade Fase 2</label><input id="set-p2-grade" type="number" min="0" max="100" value="${esc(s.phase2PassingGrade ?? 70)}"></div>
          <div class="field"><label for="set-p2-dur">Durasi Ujian (Menit)</label><input id="set-p2-dur" type="number" min="5" max="180" value="${esc(s.phase2DurationMinutes ?? 30)}"></div>
        </div>
        <div><button type="submit">Simpan Pengaturan</button></div>
      </form>
    </div>
  `;

  host.querySelectorAll('[data-toggle-acc]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await rpc('toggleInternalAccount', { email: btn.dataset.toggleAcc }, 'Mengubah status akun…');
        notify(res.message);
        dashboardState = await rpc('dashboard', {}, 'Memperbarui data…');
        renderWorkspace();
      } catch (err) { notify(err.message, 'error'); }
    });
  });

  $('account-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    try {
      const res = await rpc('saveInternalAccount', {
        email: $('acc-email').value.trim(),
        name: $('acc-name').value.trim(),
        role: $('acc-role').value,
        title: $('acc-title').value.trim(),
        password: $('acc-pass').value
      }, 'Menyimpan akun internal…');
      notify(res.message);
      dashboardState = await rpc('dashboard', {}, 'Memperbarui data…');
      renderWorkspace();
    } catch (err) { notify(err.message, 'error'); }
  });

  $('settings-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    try {
      const res = await rpc('saveSettings', {
        smName: $('set-sm-name').value.trim(),
        smTitle: $('set-sm-title').value.trim(),
        frontendUrl: $('set-frontend-url').value.trim(),
        divisionsText: $('set-divisions').value,
        phase2ManualPackage: $('set-p2-override').value,
        phase2PassingGrade: Number($('set-p2-grade').value),
        phase2DurationMinutes: Number($('set-p2-dur').value)
      }, 'Menyimpan pengaturan portal…');
      notify(res.message);
      dashboardState = await rpc('dashboard', {}, 'Memperbarui data…');
      renderWorkspace();
    } catch (err) { notify(err.message, 'error'); }
  });
}

function openChangePasswordDialog() {
  $('modal-title').textContent = 'Ubah Password Akun';
  $('modal-subtitle').textContent = dashboardState.user.email;
  $('modal-badge').hidden = true;
  $('modal-body').innerHTML = `<form id="cp-form" class="dialog-section stack">
    <div id="cp-err" class="alert alert-error" role="alert" hidden></div>
    <div class="field"><label for="cp-cur">Password Saat Ini</label><input id="cp-cur" type="password" required minlength="12" autocomplete="current-password"></div>
    <div class="field"><label for="cp-new">Password Baru (min. 12 karakter)</label><input id="cp-new" type="password" required minlength="12" autocomplete="new-password"></div>
    <div class="field"><label for="cp-cfm">Konfirmasi Password Baru</label><input id="cp-cfm" type="password" required minlength="12" autocomplete="new-password"></div>
    <button type="submit">Simpan Password Baru</button>
  </form>`;
  $('cp-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    showAlert($('cp-err'), '');
    try {
      const res = await rpc('changeOwnPassword', {
        currentPassword: $('cp-cur').value,
        newPassword: $('cp-new').value,
        confirmPassword: $('cp-cfm').value
      }, 'Memperbarui password…');
      $('modal').close();
      sessionToken = '';
      try { sessionStorage.removeItem('simag-portal-session'); } catch (_) {}
      showShell('login-shell');
      notify(res.message);
    } catch (err) { showAlert($('cp-err'), err.message); }
  });
  $('modal').showModal();
}

// =============================================================================
// BOOTSTRAP
// =============================================================================
function bindGlobalEvents() {
  $('toast-close').addEventListener('click', () => hidePopoverSafe($('toast')));
  $('close-modal').addEventListener('click', () => $('modal').close());
  document.querySelectorAll('[data-pub-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchPubTab(btn.dataset.pubTab));
  });
  $('btn-go-login').addEventListener('click', () => {
    if (sessionToken) loadDashboard();
    else showShell('login-shell');
  });
  $('btn-back-public').addEventListener('click', () => showShell('public-shell'));
  $('btn-verify-home').addEventListener('click', () => {
    showShell('public-shell');
    switchPubTab('research');
  });
  document.querySelectorAll('[data-ws-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchWsTab(btn.dataset.wsTab));
  });
  $('btn-ws-refresh').addEventListener('click', loadDashboard);
  $('btn-ws-password').addEventListener('click', openChangePasswordDialog);
  $('btn-ws-logout').addEventListener('click', async () => {
    try { await rpc('logout', {}, 'Keluar…'); } catch (_) {}
    sessionToken = '';
    dashboardState = null;
    smAutoFilterApplied = false;
    try { sessionStorage.removeItem('simag-portal-session'); } catch (_) {}
    showShell('public-shell');
    notify('Anda telah keluar dari akun internal.', 'info');
  });
  $('ws-search').addEventListener('input', renderResearchTable);
  $('ws-status-filter').addEventListener('change', () => { renderKpis(); renderResearchTable(); });
  $('ws-division-filter').addEventListener('change', renderResearchTable);
  $('btn-ws-reset-filter').addEventListener('click', () => {
    $('ws-search').value = '';
    $('ws-status-filter').value = '';
    $('ws-division-filter').value = '';
    renderKpis();
    renderResearchTable();
  });
  $('btn-export-csv').addEventListener('click', async () => {
    try {
      const res = await rpc('exportResearchCsv', {}, 'Menyiapkan file CSV…');
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Rekap CSV berhasil diunduh.');
    } catch (err) { notify(err.message, 'error'); }
  });
}

(function init() {
  applyBranding();
  initFormAriaSync();
  bindGlobalEvents();
  bindResearchForm();
  bindStatusForm();
  bindLoginForm();

  if (!HAS_GAS_RUNTIME && window.SIMAG_API_URL) {
    rpc('getBoot', {}, '').then(remote => {
      if (remote && remote.brand) {
        Object.assign(BRAND, remote.brand);
        applyBranding();
      }
      if (remote && Array.isArray(remote.divisions)) BOOT.divisions = remote.divisions;
    }).catch(() => {});
  }

  if (BOOT.initialMode === 'verify' && BOOT.verifyToken) {
    initVerifyView(BOOT.verifyToken);
  } else if (BOOT.initialMode === 'mentor' && BOOT.mentorToken) {
    initMentorView(BOOT.mentorToken);
  } else if (BOOT.initialMode === 'login') {
    if (sessionToken) loadDashboard();
    else showShell('login-shell');
  } else {
    showShell('public-shell');
    if (BOOT.initialMode === 'status') {
      switchPubTab('status');
      if (BOOT.initialCode) $('st-code').value = BOOT.initialCode;
    } else if (BOOT.initialMode === 'internship') {
      switchPubTab('internship');
    } else {
      switchPubTab('research');
    }
  }
})();
