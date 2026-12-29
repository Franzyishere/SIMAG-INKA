# SIMAG INKA — Frontend Statis (Vercel / GitHub Pages / Cloudflare Pages)

Folder ini **aman di-upload ke repository Git** karena hanya berisi tampilan statis.
Seluruh data sensitif, password hash, Google Sheets DB, folder Drive, dan kunci API **100% tetap berada di backend Google Apps Script**.

## Rebuild setelah mengubah UI atau Favicon
Jalankan dari folder `SIMAG-Portal-Live`:
```bash
node scripts/build-web.js
```
