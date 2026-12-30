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

// Fase 2 State
let phase2Info = BOOT.phase2 || null;
let selectedInternLevel = 'smk';
let activeExam = null;
let examSubtest = 1; // 1 | 2 | 3
let examTimerHandle = null;
let examSubmitting = false;
let draftSaveInFlight = false;
let draftSaveQueued = false;

const ATTEMPT_STORAGE_KEY = 'simag-portal-active-attempt';
const DEFAULT_INTERN_DIVISIONS = [
  'Sekretaris Perusahaan', 'Satuan Pengawasan Intern', 'Keuangan, Akuntansi, & TJSL',
  'Human Capital & General Affairs (HCGA)', 'Manajemen Risiko & Kepatuhan', 'Hukum',
  'Teknologi', 'Riset & Pengembangan', 'Subsidiary & Business Strategy (SBS)',
  'Pemasaran', 'Perencanaan & Pengendalian Operasi (PPO)', 'Pabrik Banyuwangi',
  'Produksi', 'Pengelolaan Kualitas & Dukungan Produk (PKDP)', 'Logistik'
];
const EULER_ABCDE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260" role="img" aria-label="Diagram himpunan A, B, C, D, dan E">
  <rect x="0" y="0" width="420" height="260" fill="#ffffff"/>
  <rect x="24" y="18" width="212" height="162" fill="none" stroke="#0f172a" stroke-width="2.2"/>
  <rect x="24" y="98" width="76" height="82" fill="none" stroke="#0f172a" stroke-width="2.2"/>
  <rect x="172" y="78" width="224" height="164" fill="none" stroke="#0f172a" stroke-width="2.2"/>
  <rect x="308" y="160" width="88" height="82" fill="none" stroke="#0f172a" stroke-width="2.2"/>
  <g font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#0f172a" text-anchor="middle">
    <text x="130" y="54">A</text>
    <text x="62" y="146">E</text>
    <text x="204" y="114">C</text>
    <text x="294" y="114">B</text>
    <text x="352" y="208">D</text>
  </g>
</svg>`;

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

  const isIntern = info.kind === 'internship' || String(info.code || '').toUpperCase().startsWith('MAG-');
  const levelLabel = info.levelLabel || (info.level === 'smk' ? 'SMK / PSG' : 'Mahasiswa / PKL');

  const cardBrand = String(BRAND.brandName || 'SIMAG').replace(/\s+INKA\s*$/i, '').trim() || 'SIMAG';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px "Segoe UI", Arial, sans-serif';
  ctx.fillText(cardBrand, textStartX, pad + 111);
  ctx.fillStyle = '#dbeafe';
  ctx.font = '500 21px "Segoe UI", Arial, sans-serif';
  ctx.fillText(isIntern ? `Kartu Bukti Pendaftaran Magang (${levelLabel})` : 'Kartu Bukti Pengajuan Penelitian', pad + 54, pad + 206);

  // Badge status
  const badgeY = pad + 276;
  const badgeText = isIntern
    ? (info.assessmentDone ? 'ASESMEN SELESAI' : 'PENDAFTARAN DITERIMA')
    : 'PENGAJUAN DITERIMA';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  const badgeW = Math.ceil(ctx.measureText(badgeText).width) + 60;
  roundRectPath(ctx, pad + 54, badgeY, badgeW, 48, 24);
  ctx.fillStyle = '#e1f8ec';
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#065f46';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, pad + 54 + badgeW / 2, badgeY + 31);
  ctx.textAlign = 'left';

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
  ctx.fillText(isIntern ? 'KODE PENDAFTARAN MAGANG (SIMPAN UNTUK CEK STATUS)' : 'KODE PENGAJUAN UNIK (SIMPAN UNTUK CEK STATUS)', W / 2, codeBoxY + 46);
  ctx.fillStyle = '#0c335b';
  ctx.font = '800 66px Consolas, "Courier New", monospace';
  ctx.fillText(String(info.code || '-'), W / 2, codeBoxY + 122);
  ctx.fillStyle = '#475569';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText((isIntern ? (info.assessmentDone ? 'Selesai Asesmen: ' : 'Waktu Daftar: ') : 'Waktu Submit: ') + String(info.createdAtWib || '-'), W / 2, codeBoxY + 156);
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

  if (isIntern) {
    const idLabel = info.level === 'smk' ? 'NIS' : 'NIM';
    const idVal = info.level === 'smk' ? (info.nis || info.idNumber || '') : (info.nim || info.idNumber || '');
    drawField(`Nama Peserta & ${idLabel}`, `${info.fullName || '-'}${idVal ? ' (' + idVal + ')' : ''}`, 1);
    drawField('Email Terdaftar', info.email || '-', 1);
    drawField(info.level === 'smk' ? 'Asal Sekolah' : 'Perguruan Tinggi', info.institution || info.university || '-', 2);
    drawField('Divisi Harapan & Lokasi', `${info.preferredDivision || '-'} • ${info.placement || '-'}`, 2);
  } else {
    drawField('Nama Mahasiswa & NIM', `${info.fullName || '-'}${info.nim ? ' (' + info.nim + ')' : ''}`, 1);
    drawField('Email Terdaftar', info.email || '-', 1);
    drawField('Universitas / Perguruan Tinggi', info.university || '-', 2);
    drawField('Judul Penelitian', info.researchTitle || '-', 2);
  }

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
  ctx.fillText(isIntern ? 'Cara Cek Status Seleksi Magang' : 'Cara Cek Status & Unduh Surat', instrX, qrY + 38);
  ctx.fillStyle = '#334155';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  const steps = isIntern ? [
    '1. Pindai QR Code di samping atau buka menu Cek Status.',
    '2. Masukkan Kode Pendaftaran & Email terdaftar Anda.',
    '3. Pengumuman seleksi 2 minggu setelah penutupan.'
  ] : [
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

  const safePrefix = isIntern ? 'Bukti_Magang_' : 'Bukti_Pengajuan_';
  const fileName = `${safePrefix}${String(info.code || 'SIMAG').replace(/[^A-Z0-9-]/gi, '_')}.png`;
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  return { dataUrl, blob, fileName };
}

function buildInternshipReceiptInfo(app, extra) {
  const a = app || {};
  const x = extra || {};
  return {
    kind: 'internship',
    code: x.code || a.code || '',
    level: x.level || a.level || 'mahasiswa',
    levelLabel: a.levelLabel || ((x.level || a.level) === 'smk' ? 'SMK / PSG' : 'Mahasiswa / PKL'),
    fullName: a.fullName || '',
    nis: a.nis || '',
    nim: a.nim || '',
    email: a.email || '',
    institution: a.institution || '',
    preferredDivision: a.preferredDivision || '',
    placement: a.placement || '',
    assessmentDone: !!x.assessmentDone,
    createdAtWib: x.submittedAtWib || a.createdAtWib || '',
    statusUrl: x.statusUrl || (currentBaseUrl() + '?mode=status&code=' + encodeURIComponent(x.code || a.code || ''))
  };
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
const UI_STATE_STORAGE_KEY = 'simag-portal-ui-state';
function saveUiState(shell) {
  if (!['public-shell', 'login-shell', 'workspace-shell'].includes(shell)) return;
  try {
    sessionStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify({
      shell,
      pubTab: currentPubTab,
      wsTab: currentWsTab
    }));
  } catch (_) {}
}
function getUiState() {
  try {
    const raw = sessionStorage.getItem(UI_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) { return null; }
}
function closeWsMenu() {
  const panel = $('ws-menu-panel');
  const trigger = $('btn-ws-menu');
  if (panel) panel.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}
function showShell(shellId) {
  closeWsMenu();
  if (shellId !== 'assessment-shell') stopExamTimer();
  ['public-shell', 'mentor-shell', 'verify-shell', 'assessment-shell', 'login-shell', 'workspace-shell'].forEach(id => {
    const el = $(id);
    if (el) el.hidden = id !== shellId;
  });
  saveUiState(shellId);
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
  if (!$('public-shell').hidden) saveUiState('public-shell');
  if (tab === 'internship') loadPhase2Overview();
}
async function loadPhase2Overview() {
  renderInternshipTab();
  try {
    const res = await rpc('phase2Status', {}, '');
    if (res && typeof res === 'object') {
      phase2Info = res;
      if (!selectedInternLevel) selectedInternLevel = res.smkOpen ? 'smk' : 'mahasiswa';
      renderInternshipTab();
    }
  } catch (_) {}
}

function isValidAttemptToken(tok) {
  return /^[a-f0-9]{64}$/i.test(String(tok || ''));
}
function mergeExamAnswers(serverDraft, localDraft) {
  return {
    subtes1: Object.assign({}, serverDraft?.subtes1 || {}, localDraft?.subtes1 || {}),
    disc: Object.assign({}, serverDraft?.disc || {}, localDraft?.disc || {}),
    subtes3: Object.assign({}, serverDraft?.subtes3 || {}, localDraft?.subtes3 || {})
  };
}
function getStoredAttempt() {
  try {
    const raw = localStorage.getItem(ATTEMPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !isValidAttemptToken(parsed.token)) {
      localStorage.removeItem(ATTEMPT_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch (_) { return null; }
}
function saveStoredAttempt(token, code, answers, subtest) {
  if (!isValidAttemptToken(token)) return;
  try {
    localStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify({
      token,
      code: String(code || ''),
      subtest: [1, 2, 3].includes(Number(subtest)) ? Number(subtest) : 1,
      answers: answers && typeof answers === 'object' ? answers : { subtes1: {}, disc: {}, subtes3: {} },
      savedAt: Date.now()
    }));
  } catch (_) {}
}
function updateStoredExamLocal() {
  if (!activeExam || !isValidAttemptToken(activeExam.token)) return;
  saveStoredAttempt(activeExam.token, activeExam.code, activeExam.answers, examSubtest);
}
function clearStoredAttempt() {
  try { localStorage.removeItem(ATTEMPT_STORAGE_KEY); } catch (_) {}
}

function renderInternshipTab() {
  const host = $('pub-tab-internship');
  if (!host) return;
  const info = phase2Info || {
    smkOpen: false,
    mahasiswaOpen: false,
    closedMessage: 'Pendaftaran magang saat ini belum dibuka. Hubungi 081133352769 (Prakerin INKA).',
    durationMinutes: 90,
    divisions: DEFAULT_INTERN_DIVISIONS,
    periods: ['Week 1 Januari', 'Week 1 April', 'Week 1 Juli', 'Week 1 Oktober'],
    placements: ['Pabrik Madiun', 'Pabrik Banyuwangi']
  };
  const divs = Array.isArray(info.divisions) && info.divisions.length ? info.divisions : DEFAULT_INTERN_DIVISIONS;
  const periods = Array.isArray(info.periods) && info.periods.length ? info.periods : ['Week 1 Januari', 'Week 1 April', 'Week 1 Juli', 'Week 1 Oktober'];
  const placements = Array.isArray(info.placements) && info.placements.length ? info.placements : ['Pabrik Madiun', 'Pabrik Banyuwangi'];
  const storedAttempt = getStoredAttempt();
  const isSmk = selectedInternLevel === 'smk';
  const isOpen = isSmk ? !!info.smkOpen : !!info.mahasiswaOpen;

  const resumeBanner = storedAttempt ? `<div class="panel warn-top stack-sm">
    <div class="between">
      <div>
        <span class="eyebrow">Sesi Asesmen Tersimpan</span>
        <h3 style="margin:2px 0">Lanjutkan Asesmen (${esc(storedAttempt.code || 'MAG')})</h3>
        <p class="small muted">Anda memiliki sesi asesmen yang belum diselesaikan di perangkat ini.</p>
      </div>
      <div class="action-row">
        <button type="button" id="btn-resume-attempt">Lanjutkan Asesmen</button>
        <button type="button" id="btn-clear-attempt" class="secondary btn-sm">Hapus</button>
      </div>
    </div>
  </div>` : '';

  const levelCards = `<div class="panel stack-sm">
    <span class="eyebrow">Fase 2 — Pendaftaran Magang &amp; Asesmen Otomatis</span>
    <h2 style="margin:0">Pilih Jenjang Pendidikan</h2>
    <p class="small muted">Setelah formulir dikirim, halaman <strong>Asesmen Online (3 Subtes — ${esc(info.durationMinutes || 90)} menit)</strong> akan langsung terbuka otomatis pada sesi ini.</p>
    <div class="level-grid">
      <button type="button" class="level-card" data-intern-level="smk" aria-pressed="${isSmk ? 'true' : 'false'}">
        <div class="between" style="width:100%">
          <strong>Siswa SMK (PSG / Prakerin)</strong>
          <span class="badge ${info.smkOpen ? 'good' : 'warn'}">${info.smkOpen ? 'Buka' : 'Tutup'}</span>
        </div>
        <span class="level-desc">13 data wajib + 1 berkas PDF (Surat Pengantar Sekolah).</span>
      </button>
      <button type="button" class="level-card" data-intern-level="mahasiswa" aria-pressed="${!isSmk ? 'true' : 'false'}">
        <div class="between" style="width:100%">
          <strong>Mahasiswa (PKL / Magang Mandiri)</strong>
          <span class="badge ${info.mahasiswaOpen ? 'good' : 'warn'}">${info.mahasiswaOpen ? 'Buka' : 'Tutup'}</span>
        </div>
        <span class="level-desc">15 data wajib + 4 berkas PDF (Pengantar, Transkrip, KTM, Proposal).</span>
      </button>
    </div>
  </div>`;

  let bodyHtml = '';
  if (!isOpen) {
    bodyHtml = `<div class="closed-card">
      <div class="between">
        <h3 style="margin:0;color:var(--navy)">Pendaftaran ${isSmk ? 'SMK / PSG' : 'Mahasiswa / PKL'} Sedang Ditutup</h3>
        <span class="badge warn">Belum Menerima Respon</span>
      </div>
      <p class="closed-message">${esc(info.closedMessage || 'Pendaftaran magang saat ini belum dibuka.')}</p>
      <div class="action-row">
        <a class="secondary btn btn-sm" href="https://wa.me/6281133352769" target="_blank" rel="noopener">Hubungi WhatsApp Prakerin INKA (081133352769)</a>
      </div>
    </div>`;
  } else {
    const divOpts = divs.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
    const periodOpts = periods.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
    const placeOpts = placements.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');

    const specificFields = isSmk ? `
      <div class="form-section-title"><span class="step-num">1</span> Data Sekolah &amp; Siswa SMK</div>
      <div class="grid2">
        <div class="field"><label for="if-email">E-mail Aktif<span class="req">*</span></label><input id="if-email" type="email" required maxlength="255" autocomplete="email"></div>
        <div class="field"><label for="if-school">Nama Sekolah<span class="req">*</span></label><input id="if-school" class="input-uppercase" type="text" required minlength="4" maxlength="160" placeholder="CONTOH: SMK NEGERI 1 MADIUN"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="if-picName">Nama PIC / Guru Pembimbing<span class="req">*</span></label><input id="if-picName" type="text" required minlength="3" maxlength="140"></div>
        <div class="field"><label for="if-picPhone">Nomor WhatsApp PIC / Guru<span class="req">*</span></label><input id="if-picPhone" type="tel" inputmode="tel" required placeholder="08xxxxxxxxxx" maxlength="25"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="if-fullName">Nama Siswa<span class="req">*</span></label><span class="hint">Hanya untuk 1 nama. Jika kelompok, tiap anggota wajib mendaftar sendiri.</span><input id="if-fullName" type="text" required minlength="3" maxlength="140"></div>
        <div class="field"><label for="if-nis">Nomor Induk Siswa (NIS)<span class="req">*</span></label><input id="if-nis" type="text" required minlength="3" maxlength="50"></div>
      </div>
      <div class="grid3">
        <div class="field"><label for="if-phone">Nomor WhatsApp Siswa<span class="req">*</span></label><input id="if-phone" type="tel" inputmode="tel" required placeholder="08xxxxxxxxxx" maxlength="25"></div>
        <div class="field"><label for="if-major">Jurusan<span class="req">*</span></label><input id="if-major" type="text" required minlength="2" maxlength="140" placeholder="Contoh: Teknik Mesin"></div>
        <div class="field"><label for="if-gender">Jenis Kelamin Siswa<span class="req">*</span></label><select id="if-gender" required><option value="">Pilih…</option><option value="Laki-laki">Laki-laki</option><option value="Perempuan">Perempuan</option></select></div>
      </div>
    ` : `
      <div class="form-section-title"><span class="step-num">1</span> Data Mahasiswa &amp; Perguruan Tinggi</div>
      <div class="grid2">
        <div class="field"><label for="if-email">E-mail Aktif<span class="req">*</span></label><input id="if-email" type="email" required maxlength="255" autocomplete="email"></div>
        <div class="field"><label for="if-fullName">Nama Lengkap<span class="req">*</span></label><input id="if-fullName" type="text" required minlength="3" maxlength="140"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="if-phone">Nomor WhatsApp Peserta<span class="req">*</span></label><input id="if-phone" type="tel" inputmode="tel" required placeholder="08xxxxxxxxxx" maxlength="25"></div>
        <div class="field"><label for="if-advisorPhone">Nomor WhatsApp Pembimbing Dosen<span class="req">*</span></label><input id="if-advisorPhone" type="tel" inputmode="tel" required placeholder="08xxxxxxxxxx" maxlength="25"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="if-nim">NIM<span class="req">*</span></label><input id="if-nim" type="text" required minlength="3" maxlength="50"></div>
        <div class="field"><label for="if-ipk">Indeks Predikat Kumulatif (IPK)<span class="req">*</span></label><input id="if-ipk" type="text" inputmode="decimal" required placeholder="Contoh: 3.65" maxlength="8"></div>
      </div>
      <div class="field">
        <label for="if-university">Instansi Pendidikan (Perguruan Tinggi)<span class="req">*</span></label>
        <span class="hint">WAJIB HURUF KAPITAL &amp; TIDAK BOLEH DISINGKAT. Contoh: <strong>INSTITUT TEKNOLOGI SEPULUH NOPEMBER</strong>.</span>
        <input id="if-university" class="input-uppercase" type="text" required minlength="10" maxlength="160" placeholder="CONTOH: UNIVERSITAS GADJAH MADA">
      </div>
      <div class="field"><label for="if-major">Prodi / Jurusan (Konsentrasi)<span class="req">*</span></label><input id="if-major" type="text" required minlength="3" maxlength="140"></div>
    `;

    const fileFields = isSmk ? `
      <div class="field file-box">
        <label for="if-cover">Scan Surat Pengantar Sekolah (PDF)<span class="req">*</span></label>
        <span class="hint">Format PDF asli, maksimal ${esc(BRAND.maxPdfMb || 5)} MB.</span>
        <input id="if-cover" type="file" accept="application/pdf,.pdf" required>
        <div id="if-cover-meta" class="file-meta" hidden></div>
      </div>
    ` : `
      <div class="grid2">
        <div class="field file-box">
          <label for="if-cover">Scan Surat Pengantar Kampus (PDF)<span class="req">*</span></label>
          <span class="hint">PDF asli, maks ${esc(BRAND.maxPdfMb || 5)} MB.</span>
          <input id="if-cover" type="file" accept="application/pdf,.pdf" required>
          <div id="if-cover-meta" class="file-meta" hidden></div>
        </div>
        <div class="field file-box">
          <label for="if-transcript">Scan Transkrip Nilai (PDF)<span class="req">*</span></label>
          <span class="hint">PDF asli, maks ${esc(BRAND.maxPdfMb || 5)} MB.</span>
          <input id="if-transcript" type="file" accept="application/pdf,.pdf" required>
          <div id="if-transcript-meta" class="file-meta" hidden></div>
        </div>
        <div class="field file-box">
          <label for="if-ktm">Scan KTM (PDF)<span class="req">*</span></label>
          <span class="hint">PDF asli, maks ${esc(BRAND.maxPdfMb || 5)} MB.</span>
          <input id="if-ktm" type="file" accept="application/pdf,.pdf" required>
          <div id="if-ktm-meta" class="file-meta" hidden></div>
        </div>
        <div class="field file-box">
          <label for="if-proposal">Scan Proposal Pengajuan Magang (PDF)<span class="req">*</span></label>
          <span class="hint">PDF asli, maks ${esc(BRAND.maxPdfMb || 5)} MB.</span>
          <input id="if-proposal" type="file" accept="application/pdf,.pdf" required>
          <div id="if-proposal-meta" class="file-meta" hidden></div>
        </div>
      </div>
    `;

    bodyHtml = `<div class="panel stack">
      <div class="between">
        <div>
          <span class="eyebrow">Formulir ${isSmk ? 'SMK / PSG' : 'Mahasiswa / PKL'}</span>
          <h3 style="margin:2px 0">Lengkapi Biodata &amp; Berkas Pendaftaran</h3>
        </div>
        <span class="badge good">Pendaftaran Dibuka</span>
      </div>
      <div id="intern-global-error" class="alert alert-error" role="alert" hidden></div>
      <form id="internship-form" class="stack" novalidate>
        ${specificFields}
        <div class="form-section-title"><span class="step-num">2</span> Periode &amp; Preferensi Penempatan</div>
        <div class="grid2">
          <div class="field"><label for="if-division">Divisi Penempatan yang Diharapkan<span class="req">*</span></label><select id="if-division" required><option value="">Pilih Divisi…</option>${divOpts}</select></div>
          <div class="field"><label for="if-placement">Preferensi / Keinginan Penempatan<span class="req">*</span></label><span class="hint">Penempatan tetap sesuai kebutuhan PT INKA.</span><select id="if-placement" required><option value="">Pilih Lokasi…</option>${placeOpts}</select></div>
        </div>
        <div class="grid2">
          <div class="field"><label for="if-startPeriod">Periode Awal Magang<span class="req">*</span></label><select id="if-startPeriod" required><option value="">Pilih Periode…</option>${periodOpts}</select></div>
          <div class="field"><label for="if-endDate">Periode Akhir Magang<span class="req">*</span></label><span class="hint">Lebih diutamakan minimal 3 bulan.</span><input id="if-endDate" type="date" required></div>
        </div>
        <div class="form-section-title"><span class="step-num">3</span> Upload Berkas Pendaftaran (PDF)</div>
        ${fileFields}
        <div class="alert">${ICONS.info}<div class="alert-body"><strong>Persiapan Asesmen Online (${esc(info.durationMinutes || 90)} Menit)</strong>Begitu tombol kirim ditekan, sesi ujian 3 Subtes (PT INKA, Kepribadian DISC, dan TPA) akan langsung dimulai dan dikunci ke akun pendaftaran Anda. Pastikan koneksi internet stabil.</div></div>
        <div class="between">
          <span class="small muted">Seluruh kolom bertanda <span class="req">*</span> wajib diisi.</span>
          <button type="submit" id="btn-submit-internship">Daftar &amp; Mulai Asesmen Sekarang</button>
        </div>
      </form>
    </div>`;
  }

  host.innerHTML = resumeBanner + levelCards + bodyHtml;

  host.querySelectorAll('[data-intern-level]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedInternLevel = btn.dataset.internLevel;
      renderInternshipTab();
    });
  });

  if ($('btn-resume-attempt') && storedAttempt) {
    $('btn-resume-attempt').addEventListener('click', () => resumeAssessment(storedAttempt.token));
  }
  if ($('btn-clear-attempt')) {
    $('btn-clear-attempt').addEventListener('click', () => {
      clearStoredAttempt();
      renderInternshipTab();
    });
  }

  if (isOpen) bindInternshipForm(isSmk);
}

function bindInternshipForm(isSmk) {
  bindPdfInput('if-cover', 'if-cover-meta', true);
  if (!isSmk) {
    bindUppercaseUniversity($('if-university'));
    bindPdfInput('if-transcript', 'if-transcript-meta', true);
    bindPdfInput('if-ktm', 'if-ktm-meta', true);
    bindPdfInput('if-proposal', 'if-proposal-meta', true);
  } else if ($('if-school')) {
    $('if-school').addEventListener('input', () => {
      const pos = $('if-school').selectionStart;
      $('if-school').value = $('if-school').value.toUpperCase();
      try { $('if-school').setSelectionRange(pos, pos); } catch (_) {}
    });
  }

  $('internship-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const form = ev.currentTarget;
    showAlert($('intern-global-error'), '');

    if (!isSmk) {
      $('if-university').value = $('if-university').value.replace(/\s+/g, ' ').trim().toUpperCase();
      $('if-university').setCustomValidity(validateUniversityMessage($('if-university').value));
    }

    const coverFile = $('if-cover').files && $('if-cover').files[0];
    const cCheck = await validatePdfFile(coverFile);
    $('if-cover').setCustomValidity(cCheck.ok ? '' : cCheck.error);
    if (!cCheck.ok) { showAlert($('intern-global-error'), 'Surat Pengantar: ' + cCheck.error); return; }

    let transcriptFile = null, ktmFile = null, proposalFile = null;
    if (!isSmk) {
      transcriptFile = $('if-transcript').files && $('if-transcript').files[0];
      ktmFile = $('if-ktm').files && $('if-ktm').files[0];
      proposalFile = $('if-proposal').files && $('if-proposal').files[0];
      for (const [f, label] of [[transcriptFile, 'Transkrip Nilai'], [ktmFile, 'KTM'], [proposalFile, 'Proposal Magang']]) {
        const chk = await validatePdfFile(f);
        if (!chk.ok) { showAlert($('intern-global-error'), label + ': ' + chk.error); return; }
      }
    }

    if (!form.checkValidity()) {
      [...form.elements].forEach(el => { if (el.checkValidity && !el.checkValidity()) { el.classList.add('user-invalid-fallback'); syncAria(el); } });
      form.querySelector(':invalid')?.focus();
      showAlert($('intern-global-error'), 'Lengkapi seluruh data wajib terlebih dahulu.');
      return;
    }

    try {
      const payload = {
        level: isSmk ? 'smk' : 'mahasiswa',
        email: $('if-email').value.trim().toLowerCase(),
        fullName: $('if-fullName').value.trim(),
        phone: $('if-phone').value.trim(),
        major: $('if-major').value.trim(),
        preferredDivision: $('if-division').value,
        startPeriod: $('if-startPeriod').value,
        endDate: $('if-endDate').value,
        placement: $('if-placement').value,
        coverLetterBase64: await fileToBase64(coverFile)
      };
      if (isSmk) {
        payload.schoolName = $('if-school').value.trim().toUpperCase();
        payload.picName = $('if-picName').value.trim();
        payload.picPhone = $('if-picPhone').value.trim();
        payload.nis = $('if-nis').value.trim();
        payload.gender = $('if-gender').value;
      } else {
        payload.university = $('if-university').value.trim().toUpperCase();
        payload.advisorPhone = $('if-advisorPhone').value.trim();
        payload.nim = $('if-nim').value.trim();
        payload.ipk = $('if-ipk').value.trim();
        payload.transcriptBase64 = await fileToBase64(transcriptFile);
        payload.ktmBase64 = await fileToBase64(ktmFile);
        payload.proposalBase64 = await fileToBase64(proposalFile);
      }

      const res = await rpc('submitInternshipPublic', payload, 'Mengunggah berkas & menyiapkan asesmen…');
      if (res.skippedAssessment && res.result) {
        clearStoredAttempt();
        showShell('assessment-shell');
        $('exam-title').textContent = `Mode Testing QA — ${res.lockedLevel === 'smk' ? 'SMK / PSG' : 'D3/D4/S1 / PKL'}`;
        $('exam-meta').textContent = `${res.code} • Paket ${res.lockedPackage} (Asesmen Dilewati)`;
        renderAssessmentDoneScreen(res.result);
        notify('Mode Testing QA: Asesmen dilewati otomatis & Kartu Bukti (PNG) diunduh.');
        return;
      }
      saveStoredAttempt(res.attemptToken, res.code);
      // Auto-download Kartu Bukti Pendaftaran Magang (PNG) ke perangkat peserta
      generateReceiptCardPng(buildInternshipReceiptInfo(res.application, {
        code: res.code,
        level: res.lockedLevel,
        statusUrl: res.statusUrl,
        assessmentDone: false
      })).then(asset => {
        if (asset && asset.blob) triggerBlobDownload(asset.blob, asset.fileName);
        notify(`Kode pendaftaran ${res.code} & Kartu Bukti (PNG) otomatis diunduh.`);
      }).catch(() => {
        notify(`Pendaftaran diterima! Kode Anda: ${res.code}`);
      });
      startAssessmentSession(res);
    } catch (err) {
      showAlert($('intern-global-error'), err.message);
      notify(err.message, 'error');
    }
  });
}

// =============================================================================
// 1B. ASSESSMENT RUNNER (3 SUBTES, 90 MENIT, AUTO-SAVE & AUTO-SUBMIT)
// =============================================================================
function startAssessmentSession(payload, restoreSubtest) {
  if (payload && payload.skippedAssessment && payload.result) {
    clearStoredAttempt();
    showShell('assessment-shell');
    $('exam-title').textContent = `Mode Testing QA — ${payload.lockedLevel === 'smk' ? 'SMK / PSG' : 'D3/D4/S1 / PKL'}`;
    $('exam-meta').textContent = `${payload.code || ''} • Paket ${payload.lockedPackage || ''} (Asesmen Dilewati)`;
    renderAssessmentDoneScreen(payload.result);
    return;
  }
  const q = payload && payload.questions;
  const hasQuestions = !!(q && Array.isArray(q.subtes1) && Array.isArray(q.disc) && Array.isArray(q.subtes3) && (q.subtes1.length + q.disc.length + q.subtes3.length) > 0);
  if (!payload || !isValidAttemptToken(payload.attemptToken) || !hasQuestions) {
    clearStoredAttempt();
    showShell('public-shell');
    switchPubTab('internship');
    notify('Sesi asesmen tidak valid atau soal gagal dimuat. Silakan muat ulang halaman (Ctrl+Shift+R) atau cek status kode Anda.', 'error');
    return;
  }
  const stored = getStoredAttempt();
  const localForSame = (stored && stored.token === payload.attemptToken) ? stored : null;
  const serverOffset = (payload.serverNow || Date.now()) - Date.now();
  activeExam = {
    token: payload.attemptToken,
    code: payload.code,
    level: payload.lockedLevel,
    packageCode: payload.lockedPackage,
    expiresAt: Number(payload.expiresAt || Date.now() + 90 * 60000),
    serverOffset,
    questions: q,
    answers: mergeExamAnswers(payload.draftAnswers, localForSame ? localForSame.answers : null)
  };
  const desiredSub = Number(restoreSubtest || (localForSame && localForSame.subtest) || 1);
  examSubtest = [1, 2, 3].includes(desiredSub) ? desiredSub : 1;
  examSubmitting = false;
  updateStoredExamLocal();
  showShell('assessment-shell');
  $('exam-title').textContent = `Asesmen ${activeExam.level === 'smk' ? 'SMK / PSG' : 'D3/D4/S1 / PKL'} — ${BRAND.companyShort}`;
  $('exam-meta').textContent = `${activeExam.code} • Paket ${activeExam.packageCode}`;
  startExamTimer();
  renderAssessmentContent();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function resumeAssessment(token, silentFallback) {
  if (!isValidAttemptToken(token)) {
    clearStoredAttempt();
    if (!silentFallback) notify('Token sesi asesmen tidak valid.', 'error');
    showShell('public-shell');
    switchPubTab(silentFallback ? 'research' : 'internship');
    return;
  }
  const storedBefore = getStoredAttempt();
  const localForToken = (storedBefore && storedBefore.token === token) ? storedBefore : null;
  try {
    const res = await rpc('resumeAssessmentPublic', { attemptToken: token }, 'Memulihkan sesi asesmen…');
    if (res.alreadySubmitted) {
      clearStoredAttempt();
      showShell('assessment-shell');
      $('exam-title').textContent = `Asesmen ${(res.result && res.result.level) === 'smk' ? 'SMK / PSG' : 'D3/D4/S1 / PKL'} — ${BRAND.companyShort}`;
      $('exam-meta').textContent = `${(res.result && res.result.code) || ''} • Paket ${(res.result && res.result.lockedPackage) || '-'}`;
      renderAssessmentDoneScreen(res.result);
      return;
    }
    res.attemptToken = token;
    if (localForToken && localForToken.answers) {
      res.draftAnswers = mergeExamAnswers(res.draftAnswers, localForToken.answers);
    }
    startAssessmentSession(res, localForToken ? localForToken.subtest : 1);
    notify('Sesi asesmen dipulihkan.');
  } catch (err) {
    clearStoredAttempt();
    showShell('public-shell');
    switchPubTab(silentFallback ? 'research' : 'internship');
    notify(err.message, 'error');
  }
}

function stopExamTimer() {
  if (examTimerHandle) {
    clearInterval(examTimerHandle);
    examTimerHandle = null;
  }
}

function startExamTimer() {
  stopExamTimer();
  const tick = () => {
    if (!activeExam) return;
    const nowServer = Date.now() + (activeExam.serverOffset || 0);
    const remSec = Math.max(0, Math.floor((activeExam.expiresAt - nowServer) / 1000));
    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    const ss = String(remSec % 60).padStart(2, '0');
    const timerEl = $('exam-timer');
    if (timerEl) {
      timerEl.textContent = `${mm}:${ss}`;
      timerEl.className = 'exam-timer' + (remSec <= 300 ? ' urgent' : remSec <= 900 ? ' warn' : '');
    }
    if (remSec <= 0 && !examSubmitting) {
      submitAssessmentFinal(true);
    }
  };
  tick();
  examTimerHandle = setInterval(tick, 1000);
}

function examCounts() {
  if (!activeExam) return { s1: 0, disc: 0, s3: 0 };
  const s1 = Object.keys(activeExam.answers.subtes1 || {}).length;
  const s3 = Object.keys(activeExam.answers.subtes3 || {}).length;
  let disc = 0;
  Object.values(activeExam.answers.disc || {}).forEach(v => {
    if (v && v.m != null && v.l != null && v.m !== v.l) disc++;
  });
  return { s1, disc, s3 };
}

function updateStepperLabels() {
  const c = examCounts();
  const b1 = document.querySelector('[data-exam-tab="1"]');
  const b2 = document.querySelector('[data-exam-tab="2"]');
  const b3 = document.querySelector('[data-exam-tab="3"]');
  if (b1) b1.textContent = `1. PT INKA (${c.s1}/20)`;
  if (b2) b2.textContent = `2. DISC (${c.disc}/24)`;
  if (b3) b3.textContent = `3. TPA (${c.s3}/20)`;
}

function renderAssessmentContent() {
  const host = $('assessment-content');
  if (!host || !activeExam) return;
  const c = examCounts();
  const qBundle = activeExam.questions || { subtes1: [], disc: [], subtes3: [] };

  const stepper = `<nav class="subtest-stepper" aria-label="Navigasi subtes">
    <button type="button" data-exam-tab="1" aria-pressed="${examSubtest === 1 ? 'true' : 'false'}">1. PT INKA (${c.s1}/20)</button>
    <button type="button" data-exam-tab="2" aria-pressed="${examSubtest === 2 ? 'true' : 'false'}">2. DISC (${c.disc}/24)</button>
    <button type="button" data-exam-tab="3" aria-pressed="${examSubtest === 3 ? 'true' : 'false'}">3. TPA (${c.s3}/20)</button>
  </nav>`;

  let sectionHtml = '';
  if (examSubtest === 1) {
    sectionHtml = `<div class="stack">
      <div class="alert">${ICONS.info}<div class="alert-body"><strong>Subtes 1: Tes Pengetahuan PT. INKA (Persero)</strong>Pilih satu jawaban paling tepat untuk masing-masing dari 20 pertanyaan.</div></div>
      ${qBundle.subtes1.map(q => renderMcqCardHtml(q, 'subtes1')).join('')}
    </div>`;
  } else if (examSubtest === 2) {
    sectionHtml = `<div class="stack">
      <div class="alert">${ICONS.info}<div class="alert-body"><strong>Subtes 2: Tes Kepribadian &amp; Gaya Kerja (DISC)</strong>Pada tiap nomor, tekan <strong>M</strong> untuk pernyataan yang <strong>PALING menggambarkan</strong> diri Anda dan <strong>L</strong> untuk yang <strong>PALING TIDAK menggambarkan</strong> (harus di baris yang berbeda).</div></div>
      ${qBundle.disc.map(q => renderDiscCardHtml(q)).join('')}
    </div>`;
  } else {
    sectionHtml = `<div class="stack">
      <div class="alert">${ICONS.info}<div class="alert-body"><strong>Subtes 3: Tes Potensi Akademik (TPA)</strong>Pilih satu jawaban paling tepat untuk masing-masing dari 20 pertanyaan.</div></div>
      ${qBundle.subtes3.map(q => renderMcqCardHtml(q, 'subtes3')).join('')}
    </div>`;
  }

  const footerNav = `<div class="exam-footer-nav">
    <div class="action-row">
      ${examSubtest > 1 ? `<button type="button" class="secondary" id="btn-exam-prev">Subtes Sebelumnya</button>` : ''}
      <button type="button" class="secondary" id="btn-exam-save">Simpan Draft</button>
    </div>
    <div class="action-row">
      ${examSubtest < 3
        ? `<button type="button" id="btn-exam-next">Lanjut ke Subtes ${examSubtest + 1}</button>`
        : `<button type="button" class="success" id="btn-exam-submit">Kirim Jawaban Asesmen</button>`}
    </div>
  </div>`;

  host.innerHTML = stepper + sectionHtml + footerNav;

  host.querySelectorAll('[data-exam-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      examSubtest = Number(btn.dataset.examTab);
      updateStoredExamLocal();
      saveAssessmentDraft(true);
      renderAssessmentContent();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  host.querySelectorAll('input[data-mcq-group]').forEach(inp => {
    inp.addEventListener('change', () => {
      const grp = inp.dataset.mcqGroup;
      const qid = inp.dataset.qid;
      activeExam.answers[grp][qid] = Number(inp.value);
      updateStoredExamLocal();
      updateStepperLabels();
    });
  });

  host.querySelectorAll('[data-disc-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const qid = btn.dataset.qid;
      const kind = btn.dataset.kind; // 'm' | 'l'
      const idx = Number(btn.dataset.idx);
      const cur = Object.assign({}, activeExam.answers.disc[qid] || {});
      if (cur[kind] === idx) {
        delete cur[kind];
      } else {
        cur[kind] = idx;
        // Cegah M dan L berada di pernyataan yang sama
        const other = kind === 'm' ? 'l' : 'm';
        if (cur[other] === idx) delete cur[other];
      }
      if (cur.m == null && cur.l == null) delete activeExam.answers.disc[qid];
      else activeExam.answers.disc[qid] = cur;

      // Update UI tombol kartu DISC ini langsung tanpa re-render semua halaman
      const card = btn.closest('.disc-card');
      if (card) {
        card.querySelectorAll('[data-disc-btn]').forEach(b => {
          const k = b.dataset.kind;
          const i = Number(b.dataset.idx);
          b.setAttribute('aria-pressed', cur[k] === i ? 'true' : 'false');
        });
        card.classList.toggle('complete', cur.m != null && cur.l != null && cur.m !== cur.l);
      }
      updateStoredExamLocal();
      updateStepperLabels();
    });
  });

  if ($('btn-exam-prev')) $('btn-exam-prev').addEventListener('click', () => {
    examSubtest--;
    updateStoredExamLocal();
    saveAssessmentDraft(true);
    renderAssessmentContent();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  if ($('btn-exam-next')) $('btn-exam-next').addEventListener('click', () => {
    examSubtest++;
    updateStoredExamLocal();
    saveAssessmentDraft(true);
    renderAssessmentContent();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  if ($('btn-exam-save')) $('btn-exam-save').addEventListener('click', () => saveAssessmentDraft(false));
  if ($('btn-exam-submit')) $('btn-exam-submit').addEventListener('click', () => submitAssessmentFinal(false));
}

function renderMcqCardHtml(q, group) {
  const chosen = activeExam.answers[group][q.id];
  const diagramHtml = q.diagramKey === 'euler_abcde' ? `<div class="diagram-box">${EULER_ABCDE_SVG}</div>` : '';
  return `<div class="question-card">
    <div class="question-head">
      <span class="q-num">${q.no}</span>
      <div class="q-text">${esc(q.text)}</div>
    </div>
    ${diagramHtml}
    <div class="mcq-list">
      ${q.options.map((opt, idx) => `<label class="mcq-option">
        <input type="radio" name="${esc(q.id)}" value="${idx}" data-mcq-group="${group}" data-qid="${esc(q.id)}" ${chosen === idx ? 'checked' : ''}>
        <span>${esc(opt)}</span>
      </label>`).join('')}
    </div>
  </div>`;
}

function renderDiscCardHtml(q) {
  const cur = activeExam.answers.disc[q.id] || {};
  const isComplete = cur.m != null && cur.l != null && cur.m !== cur.l;
  return `<div class="disc-card ${isComplete ? 'complete' : ''}">
    <div class="between">
      <div class="inline"><span class="q-num">${q.no}</span><strong class="small">Pilih 1 (M) Paling &amp; 1 (L) Paling Tidak</strong></div>
    </div>
    ${q.options.map((opt, idx) => `<div class="disc-row">
      <span class="disc-stmt">${esc(opt)}</span>
      <div class="disc-btns">
        <button type="button" class="disc-toggle m-btn" data-disc-btn data-qid="${esc(q.id)}" data-kind="m" data-idx="${idx}" aria-pressed="${cur.m === idx ? 'true' : 'false'}" aria-label="Paling menggambarkan: ${esc(opt)}">M</button>
        <button type="button" class="disc-toggle l-btn" data-disc-btn data-qid="${esc(q.id)}" data-kind="l" data-idx="${idx}" aria-pressed="${cur.l === idx ? 'true' : 'false'}" aria-label="Paling tidak menggambarkan: ${esc(opt)}">L</button>
      </div>
    </div>`).join('')}
  </div>`;
}

async function saveAssessmentDraft(silent) {
  if (!activeExam || examSubmitting) return;
  updateStoredExamLocal();
  if (!isValidAttemptToken(activeExam.token)) {
    if (!silent) notify('Token sesi tidak valid. Silakan muat ulang halaman.', 'error');
    return;
  }
  if (draftSaveInFlight) {
    draftSaveQueued = true;
    return;
  }
  draftSaveInFlight = true;
  try {
    const res = await rpc('saveAssessmentDraftPublic', {
      attemptToken: activeExam.token,
      answers: activeExam.answers
    }, silent ? '' : 'Menyimpan draft…');
    if (res && res.alreadySubmitted) {
      resumeAssessment(activeExam.token);
      return;
    }
    if (res && res.expired) {
      submitAssessmentFinal(true);
      return;
    }
    if (res && res.saved && !silent) notify('Draft jawaban tersimpan ke server & perangkat ini.');
  } catch (err) {
    if (!silent) {
      notify('Gagal simpan ke server: ' + (err && err.message ? err.message : 'koneksi bermasalah') + ' (jawaban tetap aman di perangkat ini).', 'error');
    }
  } finally {
    draftSaveInFlight = false;
    if (draftSaveQueued && activeExam && !examSubmitting) {
      draftSaveQueued = false;
      saveAssessmentDraft(true);
    }
  }
}

async function submitAssessmentFinal(autoSubmitted) {
  if (!activeExam || examSubmitting) return;
  const c = examCounts();
  const totalAnswered = c.s1 + c.disc + c.s3;
  if (!autoSubmitted && totalAnswered < 64) {
    const ok = window.confirm(`Masih ada soal yang belum lengkap:\n• Subtes 1 (PT INKA): ${c.s1}/20\n• Subtes 2 (DISC): ${c.disc}/24\n• Subtes 3 (TPA): ${c.s3}/20\n\nTetap kirim jawaban sekarang?`);
    if (!ok) return;
  }
  examSubmitting = true;
  stopExamTimer();
  try {
    const res = await rpc('submitAssessmentPublic', {
      attemptToken: activeExam.token,
      answers: activeExam.answers,
      autoSubmitted: !!autoSubmitted
    }, autoSubmitted ? 'Waktu habis — mengirim jawaban…' : 'Mengirim & merekam jawaban…');
    clearStoredAttempt();
    activeExam = null;
    renderAssessmentDoneScreen(res);
    notify('Asesmen berhasil dikirim!');
  } catch (err) {
    examSubmitting = false;
    notify(err.message, 'error');
  }
}

function renderAssessmentDoneScreen(res) {
  const host = $('assessment-content');
  if (!host) return;
  $('exam-timer').textContent = 'SELESAI';
  $('exam-timer').className = 'exam-timer';
  host.innerHTML = `<div class="panel success-top stack">
    <div class="alert alert-success">${ICONS.check}<div class="alert-body"><strong>Asesmen Berhasil Diselesaikan!</strong>${esc(res.message || 'Jawaban Anda telah terekam.')}</div></div>
    <div class="code-showcase">
      <div class="eyebrow">Kode Pendaftaran Magang Anda</div>
      <div class="big-code">${esc(res.code)}</div>
      <p class="small muted">Selesai pada ${esc(res.submittedAtWib || '-')} • Paket ${esc(res.lockedPackage || '-')}</p>
      <div class="receipt-preview-wrap" id="done-receipt-wrap" hidden>
        <img id="done-receipt-img" class="receipt-preview" alt="Kartu Bukti Pendaftaran Magang berisi Kode Pendaftaran dan QR Cek Status">
      </div>
      <div class="action-row" style="justify-content:center;margin-top:14px">
        <button type="button" id="btn-done-download-receipt" class="success">${ICONS.download}Unduh Kartu Bukti (PNG)</button>
        <button type="button" id="btn-done-share-receipt" class="secondary" hidden>Simpan / Bagikan Gambar</button>
        <button type="button" id="btn-done-copy-code" class="secondary">Salin Kode</button>
        <button type="button" id="btn-done-home">Kembali ke Portal Utama</button>
      </div>
    </div>
    <p class="small muted" style="text-align:center">Ada pertanyaan? Hubungi WhatsApp Admin Prakerin INKA di <a href="https://wa.me/6281133352769" target="_blank" rel="noopener">081133352769</a>.</p>
  </div>`;

  let doneAsset = null;
  if ($('btn-done-copy-code')) $('btn-done-copy-code').addEventListener('click', () => copyText(res.code, 'Kode Pendaftaran disalin.'));
  if ($('btn-done-home')) $('btn-done-home').addEventListener('click', () => {
    showShell('public-shell');
    switchPubTab('status');
    $('st-code').value = res.code || '';
  });
  if ($('btn-done-download-receipt')) $('btn-done-download-receipt').addEventListener('click', () => {
    if (doneAsset && doneAsset.blob) {
      triggerBlobDownload(doneAsset.blob, doneAsset.fileName);
      notify('Kartu Bukti (PNG) diunduh ulang.');
    }
  });
  if ($('btn-done-share-receipt')) $('btn-done-share-receipt').addEventListener('click', async () => {
    if (!doneAsset || !doneAsset.blob || !navigator.share) return;
    try {
      const file = new File([doneAsset.blob], doneAsset.fileName, { type: 'image/png' });
      await navigator.share({ files: [file], title: `Bukti Pendaftaran Magang ${res.code}` });
    } catch (_) {}
  });

  generateReceiptCardPng(buildInternshipReceiptInfo(res.application, {
    code: res.code,
    level: res.level,
    statusUrl: res.statusUrl,
    submittedAtWib: res.submittedAtWib,
    assessmentDone: true
  })).then(asset => {
    doneAsset = asset;
    if ($('done-receipt-img')) {
      $('done-receipt-img').src = asset.dataUrl;
      $('done-receipt-wrap').hidden = false;
    }
    if (asset.blob) {
      if (!res.alreadySubmitted) {
        triggerBlobDownload(asset.blob, asset.fileName);
        notify('Kartu Bukti Pendaftaran (PNG) otomatis diunduh.');
      }
      const canFileShare = !!(navigator.canShare && typeof File !== 'undefined' && navigator.canShare({
        files: [new File([asset.blob], asset.fileName, { type: 'image/png' })]
      }));
      if ($('btn-done-share-receipt')) $('btn-done-share-receipt').hidden = !canFileShare;
    }
  }).catch(() => {});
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
    if (String(code || '').toUpperCase().startsWith('MAG-')) {
      const res = await rpc('checkInternshipStatus', { code, email }, 'Mencari status pendaftaran magang…');
      lastCheckedCreds = { code, email };
      renderInternshipStatusResult(res.application);
      return;
    }
    const res = await rpc('checkResearchStatus', { code, email }, 'Mencari data pengajuan…');
    lastCheckedCreds = { code, email };
    lastCheckedApp = res.application;
    renderStatusResult(res.application);
  } catch (err) {
    $('status-result').hidden = true;
    showAlert($('status-error'), err.message);
  }
}

function internshipBadgeClass(status) {
  if (status === 'accepted') return 'good';
  if (status === 'assessment_done') return 'info';
  if (status === 'waitlist') return 'warn';
  if (status === 'rejected') return 'bad';
  return 'purple';
}

function renderInternshipStatusResult(app) {
  const host = $('status-result');
  host.hidden = false;
  host.innerHTML = `<div class="panel stack">
    <div class="between">
      <div>
        <span class="eyebrow mono">${esc(app.code)} • ${esc(app.levelLabel)}</span>
        <h2>${esc(app.fullName)}</h2>
        <p class="small muted">${esc(app.institution)} • ${esc(app.major)}</p>
      </div>
      <span class="badge ${internshipBadgeClass(app.status)}">${esc(app.statusLabel)}</span>
    </div>
    ${app.hcbpNote ? `<div class="alert ${app.status === 'accepted' ? 'alert-success' : app.status === 'rejected' ? 'alert-error' : ''}">${ICONS.info}<div class="alert-body"><strong>Catatan HCBP</strong>${esc(app.hcbpNote)}</div></div>` : ''}
    <div class="kv-grid">
      <div class="kv-item"><div class="k">Divisi Harapan</div><div class="v">${esc(app.preferredDivision)}</div></div>
      <div class="kv-item"><div class="k">Periode Magang</div><div class="v">${esc(app.startPeriod)} s/d ${esc(app.endDateLabel)}</div></div>
      <div class="kv-item"><div class="k">Preferensi Lokasi</div><div class="v">${esc(app.placement)}</div></div>
      ${app.assignedDivision ? `<div class="kv-item"><div class="k">Penempatan Ditetapkan</div><div class="v"><strong>${esc(app.assignedDivision)} (${esc(app.assignedPlacement)})</strong></div></div>` : ''}
    </div>
    <div class="action-row">
      <button type="button" class="secondary btn-sm" id="btn-int-status-save-card">${ICONS.download}Simpan Kartu Kode (PNG)</button>
    </div>
  </div>
  <div class="panel stack-sm">
    <h3>Timeline Pendaftaran (WIB)</h3>
    ${renderTimelineHtml(app.timeline)}
  </div>`;
  const saveIntBtn = $('btn-int-status-save-card');
  if (saveIntBtn) {
    saveIntBtn.addEventListener('click', async () => {
      try {
        const asset = await generateReceiptCardPng(buildInternshipReceiptInfo(app, {
          assessmentDone: app.status !== 'assessment_pending'
        }));
        if (asset.blob) triggerBlobDownload(asset.blob, asset.fileName);
        notify('Kartu Bukti Pendaftaran (PNG) berhasil diunduh.');
      } catch (_) {
        notify('Gagal membuat gambar kartu kode.', 'error');
      }
    });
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
  if ($('ws-menu-name')) $('ws-menu-name').textContent = u.name;
  if ($('ws-menu-role')) $('ws-menu-role').textContent = `${isAdmin ? 'Admin HCBP' : 'SM HCBP'} • ${u.email || ''}`;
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

  if (!isAdmin && (currentWsTab === 'settings' || currentWsTab === 'internships')) currentWsTab = 'research';
  switchWsTab(currentWsTab);
  renderKpis();
  renderResearchTable();
  if (isAdmin) {
    renderInternshipKpis();
    renderInternshipsTable();
    renderSettingsTab();
  }
}

function switchWsTab(tab) {
  currentWsTab = tab;
  document.querySelectorAll('[data-ws-tab]').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.wsTab === tab ? 'true' : 'false');
  });
  $('ws-tab-research').hidden = tab !== 'research';
  if ($('ws-tab-internships')) $('ws-tab-internships').hidden = tab !== 'internships';
  $('ws-tab-settings').hidden = tab !== 'settings';

  const isAdmin = dashboardState && dashboardState.user && dashboardState.user.role === 'admin';
  if ($('ws-eyebrow')) {
    $('ws-eyebrow').textContent =
      tab === 'internships' ? 'Fase 2 — Pengelolaan Magang' :
      tab === 'settings' ? 'Konfigurasi Sistem' : 'Fase 1 — Pengelolaan Penelitian';
  }
  if ($('ws-heading')) {
    $('ws-heading').textContent =
      tab === 'internships' ? 'Pendaftaran Magang & Asesmen' :
      tab === 'settings' ? 'Akun Internal & Pengaturan' :
      (isAdmin ? 'Daftar Pengajuan Penelitian' : 'Antrean Pengesahan TTD SM HCBP');
  }
  if ($('btn-export-csv')) $('btn-export-csv').hidden = !(isAdmin && tab === 'research');
  if (!$('workspace-shell').hidden) saveUiState('workspace-shell');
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
// 5B. ADMIN INTERNSHIP APPLICATIONS & ASSESSMENT SCORES
// =============================================================================
function renderInternshipKpis() {
  const host = $('ws-int-kpi-grid');
  if (!host || !dashboardState) return;
  const c = dashboardState.internshipCounts || {};
  const activeSt = $('ws-int-status-filter').value;
  const items = [
    { key: '', label: 'Semua Pendaftar', val: c.total || 0, cls: '' },
    { key: 'assessment_pending', label: 'Sedang Asesmen', val: c.assessment_pending || 0, cls: 'purple' },
    { key: 'assessment_done', label: 'Siap Seleksi', val: c.assessment_done || 0, cls: '' },
    { key: 'accepted', label: 'Lolos Seleksi', val: c.accepted || 0, cls: 'good' },
    { key: 'waitlist', label: 'Cadangan', val: c.waitlist || 0, cls: 'warn' },
    { key: 'rejected', label: 'Tidak Lolos', val: c.rejected || 0, cls: 'bad' }
  ];
  host.innerHTML = items.map(it => `<button type="button" class="kpi-card ${it.cls}" data-int-kpi="${esc(it.key)}" aria-pressed="${activeSt === it.key ? 'true' : 'false'}">
    <span class="kpi-label">${esc(it.label)}</span>
    <span class="kpi-val">${it.val}</span>
  </button>`).join('');
  host.querySelectorAll('[data-int-kpi]').forEach(btn => {
    btn.addEventListener('click', () => {
      $('ws-int-status-filter').value = btn.dataset.intKpi;
      renderInternshipKpis();
      renderInternshipsTable();
    });
  });
}

function filteredInternships() {
  const q = ($('ws-int-search')?.value || '').trim().toLowerCase();
  const lvl = $('ws-int-level-filter')?.value || '';
  const st = $('ws-int-status-filter')?.value || '';
  return (dashboardState.internships || []).filter(a => {
    if (lvl && a.level !== lvl) return false;
    if (st && a.status !== st) return false;
    if (q) {
      const hay = [a.code, a.fullName, a.nis, a.nim, a.email, a.institution, a.major, a.preferredDivision, a.placement].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderInternshipsTable() {
  const host = $('ws-int-table-container');
  if (!host || !dashboardState) return;
  const list = filteredInternships();
  if (!list.length) {
    host.innerHTML = `<div class="empty-state"><strong>Belum ada pendaftar magang sesuai filter.</strong><p class="small muted">Aktifkan pendaftaran SMK/Mahasiswa di tab Akun &amp; Pengaturan.</p></div>`;
    return;
  }
  host.innerHTML = `<div class="table-wrap" tabindex="0" role="region" aria-label="Tabel pendaftar magang">
    <table>
      <thead>
        <tr>
          <th>Kode &amp; Jenjang</th>
          <th>Peserta &amp; Instansi</th>
          <th>Divisi &amp; Lokasi</th>
          <th>Skor Asesmen</th>
          <th>Profil DISC</th>
          <th>Status</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
        ${list.map(a => {
          const as = a.assessment;
          const scoreHtml = as && as.status === 'submitted'
            ? `<strong>${as.totalScore}/200</strong> (${as.percentage}%)<div class="cell-sub">S1: ${as.subtes1Score} • S3: ${as.subtes3Score} • Paket ${esc(as.lockedPackage)}</div>`
            : `<span class="muted small">${as ? 'Berjalan (Paket ' + esc(as.lockedPackage) + ')' : 'Belum mulai'}</span>`;
          const discHtml = as && as.disc
            ? `<span class="badge info">${esc(as.disc.profileCode)}</span><div class="cell-sub">${esc(as.disc.profileLabel)}</div>`
            : '<span class="muted small">-</span>';
          return `<tr>
            <td data-label="Kode"><span class="mono cell-title">${esc(a.code)}</span><div class="cell-sub">${esc(a.levelLabel)}</div></td>
            <td data-label="Peserta">
              <div class="cell-title">${esc(a.fullName)}</div>
              <div class="cell-sub">${esc(a.institution)} • ${esc(a.major)}</div>
              <a class="small" href="${esc(a.waUrl)}" target="_blank" rel="noopener">WA ${esc(a.phoneDisplay)}</a>
            </td>
            <td data-label="Divisi &amp; Lokasi">${esc(a.preferredDivision)}<div class="cell-sub">${esc(a.placement)} • ${esc(a.startPeriod)}</div></td>
            <td data-label="Skor Asesmen">${scoreHtml}</td>
            <td data-label="Profil DISC">${discHtml}</td>
            <td data-label="Status"><span class="badge ${internshipBadgeClass(a.status)}">${esc(a.statusLabel)}</span></td>
            <td data-label="Aksi" class="td-actions"><button type="button" class="btn-sm" data-open-int="${esc(a.id)}">Tinjau</button></td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>`;
  host.querySelectorAll('[data-open-int]').forEach(btn => {
    btn.addEventListener('click', () => openInternshipDrawer(btn.dataset.openInt));
  });
}

function openInternshipDrawer(appId) {
  const app = (dashboardState.internships || []).find(a => a.id === appId);
  if (!app) return;
  const as = app.assessment;
  const d = as && as.disc ? as.disc : null;
  const isSmk = app.level === 'smk';
  const divs = (phase2Info && phase2Info.divisions) || DEFAULT_INTERN_DIVISIONS;

  $('modal-title').textContent = app.fullName;
  $('modal-subtitle').textContent = `${app.code} • ${app.levelLabel} • ${app.institution}`;
  $('modal-badge').hidden = false;
  $('modal-badge').className = 'badge ' + internshipBadgeClass(app.status);
  $('modal-badge').textContent = app.statusLabel;

  let scoreSectionHtml = `<div class="dialog-section"><h3>Hasil Asesmen Online</h3><p class="muted small">Peserta belum menyelesaikan asesmen.</p></div>`;
  if (as && as.status === 'submitted') {
    const durMin = as.durationSecondsUsed ? (as.durationSecondsUsed / 60).toFixed(1) + ' menit' : '-';
    const maxAbs = Math.max(12, ...['D', 'I', 'S', 'C'].map(k => d ? Math.abs(d.change[k] || 0) : 0));
    const discBarsHtml = d ? `<div style="margin-top:8px">
      <div class="between" style="margin-bottom:8px">
        <div><strong>Profil DISC Dominan: ${esc(d.profileCode)} (${esc(d.profileLabel)})</strong><div class="small muted">${esc(d.summary || '')}</div></div>
        <span class="badge info">${d.answeredCount}/${d.totalCount} terjawab</span>
      </div>
      <div class="disc-bars">
        ${['D', 'I', 'S', 'C'].map(t => {
          const m = d.most[t] || 0;
          const l = d.least[t] || 0;
          const ch = d.change[t] || 0;
          const pct = Math.max(8, Math.min(100, Math.round(((ch + maxAbs) / (maxAbs * 2)) * 100)));
          return `<div class="disc-bar-row">
            <span class="disc-trait-pill t-${t}">${t}</span>
            <div class="disc-bar-track"><div class="disc-bar-fill t-${t}" style="width:${pct}%"></div></div>
            <span class="small mono" style="text-align:right">M:${m} L:${l} Δ${ch >= 0 ? '+' : ''}${ch}</span>
          </div>`;
        }).join('')}
      </div>
      <details class="disc-recap" id="int-disc-details"><summary>Lihat Rekap Mentah 24 Nomor M/L</summary>
        <div id="int-disc-raw-body" class="small muted">Klik untuk memuat rekap 24 nomor…</div>
      </details>
    </div>` : '';

    scoreSectionHtml = `<div class="dialog-section">
      <div class="between"><h3>Hasil Asesmen Online (Paket ${esc(as.lockedPackage)})</h3><span class="small muted">${durMin}</span></div>
      <div class="score-grid">
        <div class="score-tile"><div class="s-lbl">Subtes 1 (INKA)</div><div class="s-num">${as.subtes1Score}</div><div class="s-sub">${as.subtes1Correct}/20 benar</div></div>
        <div class="score-tile"><div class="s-lbl">Subtes 3 (TPA)</div><div class="s-num">${as.subtes3Score}</div><div class="s-sub">${as.subtes3Correct}/20 benar</div></div>
        <div class="score-tile"><div class="s-lbl">Total Skor</div><div class="s-num">${as.totalScore}/200</div><div class="s-sub">${as.percentage}%</div></div>
      </div>
      ${discBarsHtml}
    </div>`;
  }

  $('modal-body').innerHTML = `
    <div class="dialog-section">
      <div class="between">
        <h3>Biodata Peserta (${esc(app.levelLabel)})</h3>
        <div class="action-row">
          <a class="secondary btn btn-sm" href="${esc(app.waUrl)}" target="_blank" rel="noopener">WA Peserta</a>
          ${isSmk && app.picWaUrl ? `<a class="secondary btn btn-sm" href="${esc(app.picWaUrl)}" target="_blank" rel="noopener">WA Guru/PIC</a>` : ''}
          ${!isSmk && app.advisorWaUrl ? `<a class="secondary btn btn-sm" href="${esc(app.advisorWaUrl)}" target="_blank" rel="noopener">WA Dosen</a>` : ''}
        </div>
      </div>
      <div class="kv-grid">
        <div class="kv-item"><div class="k">${isSmk ? 'NIS' : 'NIM'}</div><div class="v">${esc(isSmk ? app.nis : app.nim)}</div></div>
        <div class="kv-item"><div class="k">Email</div><div class="v">${esc(app.email)}</div></div>
        <div class="kv-item"><div class="k">${isSmk ? 'Nama Sekolah' : 'Perguruan Tinggi'}</div><div class="v"><strong>${esc(app.institution)}</strong></div></div>
        <div class="kv-item"><div class="k">Jurusan / Prodi</div><div class="v">${esc(app.major)}</div></div>
        ${isSmk
          ? `<div class="kv-item"><div class="k">Jenis Kelamin</div><div class="v">${esc(app.gender || '-')}</div></div>
             <div class="kv-item"><div class="k">PIC / Guru</div><div class="v">${esc(app.picName || '-')} (${esc(app.picPhoneDisplay || '-')})</div></div>`
          : `<div class="kv-item"><div class="k">IPK</div><div class="v"><strong>${esc(app.ipk || '-')}</strong></div></div>
             <div class="kv-item"><div class="k">WA Dosen Pembimbing</div><div class="v">${esc(app.advisorPhoneDisplay || '-')}</div></div>`}
        <div class="kv-item"><div class="k">Divisi Harapan</div><div class="v">${esc(app.preferredDivision)}</div></div>
        <div class="kv-item"><div class="k">Periode Magang</div><div class="v">${esc(app.startPeriod)} s/d ${esc(app.endDateLabel)}</div></div>
        <div class="kv-item"><div class="k">Preferensi Lokasi</div><div class="v">${esc(app.placement)}</div></div>
      </div>
      <div class="action-row">
        ${app.files?.cover_letter ? `<button type="button" class="secondary btn-sm" data-int-file="cover_letter">${ICONS.pdf}Surat Pengantar</button>` : ''}
        ${app.files?.transcript ? `<button type="button" class="secondary btn-sm" data-int-file="transcript">${ICONS.pdf}Transkrip Nilai</button>` : ''}
        ${app.files?.ktm ? `<button type="button" class="secondary btn-sm" data-int-file="ktm">${ICONS.pdf}KTM</button>` : ''}
        ${app.files?.proposal ? `<button type="button" class="secondary btn-sm" data-int-file="proposal">${ICONS.pdf}Proposal Magang</button>` : ''}
      </div>
    </div>

    ${scoreSectionHtml}

    <div class="dialog-section">
      <h3>Keputusan Seleksi HCBP</h3>
      <div id="int-dlg-err" class="alert alert-error" role="alert" hidden></div>
      <div class="grid2">
        <div class="field"><label for="int-rv-div">Divisi Penempatan (bila Lolos)</label><select id="int-rv-div">${divs.map(dv => `<option value="${esc(dv)}" ${dv === (app.assignedDivision || app.preferredDivision) ? 'selected' : ''}>${esc(dv)}</option>`).join('')}</select></div>
        <div class="field"><label for="int-rv-place">Lokasi Pabrik</label><select id="int-rv-place"><option value="Pabrik Madiun" ${(app.assignedPlacement || app.placement) === 'Pabrik Madiun' ? 'selected' : ''}>Pabrik Madiun</option><option value="Pabrik Banyuwangi" ${(app.assignedPlacement || app.placement) === 'Pabrik Banyuwangi' ? 'selected' : ''}>Pabrik Banyuwangi</option></select></div>
      </div>
      <div class="field"><label for="int-rv-note">Catatan Seleksi (tampil di Cek Status)</label><textarea id="int-rv-note" placeholder="Catatan opsional untuk peserta…">${esc(app.hcbpNote || '')}</textarea></div>
      <label class="toggle-row">
        <span class="small">Kirim notifikasi email pengumuman ke peserta (gunakan kuota email harian)</span>
        <input id="int-rv-mail" type="checkbox">
      </label>
      <div class="action-row">
        <button type="button" class="success" data-int-dec="accepted">Lolos Seleksi</button>
        <button type="button" class="secondary" data-int-dec="waitlist">Cadangan</button>
        <button type="button" class="danger" data-int-dec="rejected">Tidak Lolos</button>
      </div>
    </div>

    <div class="dialog-section">
      <h3>Riwayat Timeline (WIB)</h3>
      ${renderTimelineHtml(app.timeline)}
    </div>
  `;

  const discDetails = $('int-disc-details');
  if (discDetails && d) {
    const renderRawGrid = rawMap => {
      const target = $('int-disc-raw-body');
      if (!target) return;
      const keys = Object.keys(rawMap || {}).sort();
      if (!keys.length) {
        target.className = 'small muted';
        target.textContent = 'Belum ada data jawaban DISC tersimpan.';
        return;
      }
      target.className = 'kv-grid';
      target.innerHTML = keys.map(qid => {
        const r = rawMap[qid];
        return `<div class="kv-item"><div class="k">${esc(qid)}</div><div class="v mono small">M: ${esc(r.mTrait || '-')} (${r.m != null ? r.m + 1 : '-'}) • L: ${esc(r.lTrait || '-')} (${r.l != null ? r.l + 1 : '-'})</div></div>`;
      }).join('');
    };
    let discLoading = false;
    discDetails.addEventListener('toggle', async () => {
      if (!discDetails.open) return;
      if (d.raw) { renderRawGrid(d.raw); return; }
      if (discLoading) return;
      discLoading = true;
      const target = $('int-disc-raw-body');
      if (target) target.textContent = 'Memuat rekap 24 nomor…';
      try {
        const res = await rpc('getInternshipDiscDetail', { id: app.id }, '');
        d.raw = (res && res.discRaw) ? res.discRaw : {};
        renderRawGrid(d.raw);
      } catch (err) {
        if (target) target.textContent = 'Gagal memuat rekap: ' + err.message;
      } finally {
        discLoading = false;
      }
    });
  }

  $('modal-body').querySelectorAll('[data-int-file]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await rpc('downloadInternshipDoc', { id: app.id, kind: btn.dataset.intFile }, 'Membuka berkas PDF…');
        openPdfFromBase64(res.fileName, res.base64, false);
      } catch (err) { notify(err.message, 'error'); }
    });
  });

  $('modal-body').querySelectorAll('[data-int-dec]').forEach(btn => {
    btn.addEventListener('click', async () => {
      showAlert($('int-dlg-err'), '');
      try {
        const res = await rpc('reviewInternshipByHcbp', {
          id: app.id,
          revision: app.revision,
          decision: btn.dataset.intDec,
          assignedDivision: $('int-rv-div').value,
          assignedPlacement: $('int-rv-place').value,
          note: $('int-rv-note').value.trim(),
          sendEmail: $('int-rv-mail').checked
        }, 'Menyimpan keputusan seleksi…');
        notify(res.message);
        dashboardState = await rpc('dashboard', {}, 'Memperbarui data…');
        renderWorkspace();
        openInternshipDrawer(app.id);
      } catch (err) { showAlert($('int-dlg-err'), err.message); }
    });
  });

  if (!$('modal').open) $('modal').showModal();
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
        <div class="form-section-title" style="border-bottom:0;padding-bottom:0">Kontrol Buka / Tutup Pendaftaran Magang (Manual)</div>
        <div class="grid2">
          <label class="toggle-row">
            <div><strong class="small">Pendaftaran SMK / PSG</strong><div class="small muted">${s.phase2SmkOpen ? 'Saat ini DIBUKA untuk umum' : 'Saat ini DITUTUP'}</div></div>
            <input id="set-p2-smk-open" type="checkbox" ${s.phase2SmkOpen ? 'checked' : ''}>
          </label>
          <label class="toggle-row">
            <div><strong class="small">Pendaftaran Mahasiswa / PKL</strong><div class="small muted">${s.phase2MahasiswaOpen ? 'Saat ini DIBUKA untuk umum' : 'Saat ini DITUTUP'}</div></div>
            <input id="set-p2-mhs-open" type="checkbox" ${s.phase2MahasiswaOpen ? 'checked' : ''}>
          </label>
        </div>
        <div class="field">
          <label for="set-p2-closed-msg">Pesan Pengumuman Saat Pendaftaran Ditutup</label>
          <textarea id="set-p2-closed-msg" style="min-height:110px">${esc(s.phase2ClosedMessage || '')}</textarea>
        </div>
        <div class="grid2">
          <div class="field">
            <label for="set-p2-override">Override Paket Assessment (Fase 2)</label>
            <select id="set-p2-override">
              <option value="" ${!s.phase2ManualPackage ? 'selected' : ''}>Otomatis Mingguan (A / B)</option>
              <option value="A" ${s.phase2ManualPackage === 'A' ? 'selected' : ''}>Paksa Paket A</option>
              <option value="B" ${s.phase2ManualPackage === 'B' ? 'selected' : ''}>Paksa Paket B</option>
            </select>
          </div>
          <div class="field"><label for="set-p2-dur">Durasi Asesmen (Menit)</label><input id="set-p2-dur" type="number" min="5" max="180" value="${esc(s.phase2DurationMinutes ?? 90)}"></div>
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
        phase2SmkOpen: $('set-p2-smk-open').checked,
        phase2MahasiswaOpen: $('set-p2-mhs-open').checked,
        phase2ClosedMessage: $('set-p2-closed-msg').value,
        phase2ManualPackage: $('set-p2-override').value,
        phase2DurationMinutes: Number($('set-p2-dur').value)
      }, 'Menyimpan pengaturan portal…');
      notify(res.message);
      dashboardState = await rpc('dashboard', {}, 'Memperbarui data…');
      if (dashboardState.phase2) phase2Info = dashboardState.phase2;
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
  $('btn-ws-menu')?.addEventListener('click', ev => {
    ev.stopPropagation();
    const panel = $('ws-menu-panel');
    const trigger = $('btn-ws-menu');
    if (!panel || !trigger) return;
    const willOpen = panel.hidden;
    panel.hidden = !willOpen;
    trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });
  document.addEventListener('click', ev => {
    const wrap = document.querySelector('.ws-menu-wrap');
    if (wrap && !wrap.contains(ev.target)) closeWsMenu();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') closeWsMenu();
  });
  $('btn-ws-password')?.addEventListener('click', () => { closeWsMenu(); openChangePasswordDialog(); });
  $('btn-ws-logout')?.addEventListener('click', async () => {
    closeWsMenu();
    try { await rpc('logout', {}, 'Keluar…'); } catch (_) {}
    sessionToken = '';
    dashboardState = null;
    smAutoFilterApplied = false;
    currentWsTab = 'research';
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
  $('ws-int-search')?.addEventListener('input', renderInternshipsTable);
  $('ws-int-level-filter')?.addEventListener('change', renderInternshipsTable);
  $('ws-int-status-filter')?.addEventListener('change', () => { renderInternshipKpis(); renderInternshipsTable(); });
  $('btn-ws-int-reset')?.addEventListener('click', () => {
    $('ws-int-search').value = '';
    $('ws-int-level-filter').value = '';
    $('ws-int-status-filter').value = '';
    renderInternshipKpis();
    renderInternshipsTable();
  });
  $('btn-export-int-csv')?.addEventListener('click', async () => {
    try {
      const res = await rpc('exportInternshipCsv', {}, 'Menyiapkan rekap CSV Magang…');
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Rekap CSV Magang berhasil diunduh.');
    } catch (err) { notify(err.message, 'error'); }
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
      if (remote && remote.phase2) {
        phase2Info = remote.phase2;
        if (currentPubTab === 'internship') renderInternshipTab();
      }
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
    const activeStored = getStoredAttempt();
    if (activeStored && isValidAttemptToken(activeStored.token) && BOOT.initialMode !== 'status') {
      resumeAssessment(activeStored.token, true);
    } else if (BOOT.initialMode === 'status') {
      showShell('public-shell');
      switchPubTab('status');
      if (BOOT.initialCode) $('st-code').value = BOOT.initialCode;
    } else if (BOOT.initialMode === 'internship') {
      showShell('public-shell');
      switchPubTab('internship');
    } else {
      const uiState = getUiState();
      if (uiState && uiState.shell === 'workspace-shell' && sessionToken) {
        currentWsTab = ['research', 'internships', 'settings'].includes(uiState.wsTab) ? uiState.wsTab : 'research';
        loadDashboard();
      } else if (uiState && uiState.shell === 'login-shell') {
        if (sessionToken) loadDashboard();
        else showShell('login-shell');
      } else {
        showShell('public-shell');
        const restoredPub = (uiState && ['research', 'status', 'internship'].includes(uiState.pubTab)) ? uiState.pubTab : 'research';
        switchPubTab(restoredPub);
      }
    }
  }
})();
