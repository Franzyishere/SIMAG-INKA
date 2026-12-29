# SIMAG INKA — Frontend Statis (Siap GitHub Pages / Cloudflare Pages)

Folder ini **aman di-upload ke repository GitHub Pages (Public)** karena hanya berisi tampilan statis.
Seluruh data sensitif, password hash, Google Sheets DB, folder Drive, dan kunci API **100% tetap berada di backend Google Apps Script**.

## Cara Deploy ke GitHub Pages
1. Buat repo baru di GitHub (mis. `simag-portal`).
2. Upload / push **seluruh isi folder ini** (`index.html`, `styles.css`, `app.js`, `logo.js`, `config.js`, `.nojekyll`, `README.md`).
3. Buka **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **`main`**, folder **`/ (root)`** → **Save**.
4. Tunggu ~1 menit, salin URL yang muncul (mis. `https://<username>.github.io/simag-portal/`).
5. Login ke web sebagai **Admin HCBP** → tab **`Akun & Pengaturan`** → isi **URL Frontend Resmi** dengan URL GitHub Pages tersebut → **Simpan Pengaturan**.
   - Sejak saat itu, seluruh **QR Code PDF**, **Link Mentor**, **Kartu Bukti PNG**, dan **tombol email** otomatis memakai URL pendek GitHub Pages!

## Opsi Repo Private (Gratis)
Jika ingin repository tetap **Private**, hubungkan repo ke **Cloudflare Pages** (framework preset: *None*, output directory: `/`).

## Rebuild setelah mengubah UI
Jalankan dari folder `SIMAG-Portal-Live`:
```bash
node scripts/build-web.js
```
