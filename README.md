<p align="left">
  <img src="docs/muc/logo-muc-consulting.png" width="220" alt="MUC Consulting">
</p>

# MUC PDF

**Alat PDF internal MUC Consulting (PT Multi Utama Consultindo).** Berjalan sepenuhnya di laptop karyawan: tanpa login, tanpa akun, dan tanpa mengirim berkas ke mana pun.

> **Khusus internal MUC Consulting.** MUC PDF adalah build internal dari [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF) (lisensi MIT) dan tidak untuk diedarkan ke luar perusahaan. Proyek ini tidak berafiliasi dengan maupun didukung oleh Stirling PDF Inc.

![Halaman utama MUC PDF: daftar alat dan area unggah](docs/muc/screenshot-tools.png)

## Fitur

| Kelompok | Alat |
|---|---|
| Halaman | Merge, split, rotate, hapus dan susun ulang halaman, crop, nomor halaman, booklet, PDF Multi Tool |
| Keamanan | Password, izin, watermark, stempel, redact, sanitize, flatten, tanda tangan dan sertifikat, validasi tanda tangan |
| Konversi | PDF ke dan dari gambar, PDF ke teks, CSV, Markdown, JSON, CBZ |
| OCR | PDF hasil scan menjadi bisa dicari dan disalin, bahasa **Indonesia dan Inggris** (Tesseract bawaan) |
| Lainnya | Compare, edit metadata, lampiran, isi formulir, daftar isi, editor teks (alpha), otomasi (Automate) |

Bahasa aplikasi: **Bahasa Indonesia** dan **English**. Tampilan mengikuti panduan warna dan tipografi MUC Consulting (Submarine Blue, District Pro).

Yang sengaja tidak disertakan: konversi Office (Word/Excel/PowerPoint), HTML/URL/EPUB ke PDF, Timestamp PDF (menghubungi server luar), dan alat developer.

## Privasi dan keamanan

- Aplikasi hanya mendengarkan `127.0.0.1` dan tidak bisa diakses dari komputer lain.
- Tidak ada analitik, pelacak, maupun cek pembaruan. Semuanya dimatikan di kode, bukan sekadar di pengaturan.
- Content Security Policy membuat browser menolak koneksi ke host selain aplikasi itu sendiri.
- Request dari situs lain yang terbuka di browser (DNS rebinding, cross-site) ditolak.
- Jendela aplikasi (Electron) dikeraskan seperti build MUC Tad: tanpa Node.js di halaman, sandbox, navigasi dikunci, dan setiap request yang tidak menuju laptop ini dibatalkan.
- Installer memasang aturan Windows Firewall yang memblokir semua lalu lintas jaringan `MUC PDF.exe`, mesin PDF, dan `tesseract.exe`.
- Diuji otomatis di setiap build: pemeriksaan runtime mesin dan aplikasi desktop, termasuk "tidak ada koneksi keluar".

Rincian lengkap tiap perubahan ada di [MUC-HARDENING.md](MUC-HARDENING.md).

## Unduh dan pasang (Windows 10/11)

1. Buka tab **Actions** repo ini → run **Build MUC PDF (Windows)** terbaru yang berhasil → unduh artifact `muc-pdf-setup-<commit>`.
2. Cocokkan SHA-256 installer dengan `SHA256SUMS.txt`:
   ```powershell
   Get-FileHash .\MUC-PDF-Setup-*.exe -Algorithm SHA256
   ```
3. Jalankan `MUC-PDF-Setup-<versi>.exe` dan ikuti wizard (perlu hak Administrator). Installer memasang aplikasi ke `C:\Program Files\MUC PDF\`, membuat shortcut di Desktop dan Start Menu, serta memasang aturan firewall.
4. Buka **MUC PDF** dari shortcut. Aplikasi tampil di jendelanya sendiri setelah mesin PDF menyala (sekitar 10 sampai 20 detik). Menutup jendela juga menghentikan mesinnya.

Untuk mencopot: **Settings → Apps → MUC PDF → Uninstall**. Aturan firewall ikut dihapus.

## Untuk pengembang

Prasyarat: JDK 25, Node.js 22+, Git, 7-Zip.

```powershell
# simulasi lokal (seperti npm start): buka http://127.0.0.1:5173
.\scripts\muc\dev.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"

# jendela desktop terhadap dev server di atas (terminal kedua)
cd desktop; npm install; $env:MUCPDF_URL = "http://127.0.0.1:5173"; npm start

# build installer, lalu uji mesin dan aplikasi desktop
.\scripts\muc\package.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
.\scripts\muc\runtime-test.ps1 -AppExe "build\muc\MUC PDF Engine\MUC PDF Engine.exe"
.\scripts\muc\desktop-test.ps1 -DesktopExe "build\muc\desktop\win-unpacked\MUC PDF.exe"
```

Setiap push ke `muc-hardening` dibangun dan diuji di GitHub Actions (`.github/workflows/build-windows.yml`).

## Tentang dan lisensi

![Settings, About & licences di MUC PDF](docs/muc/screenshot-about.png)

- **Berbasis Stirling-PDF 2.9.2** © 2025 Stirling PDF Inc., dirilis dengan [MIT License](LICENSE). Hak cipta dan teks lisensinya dipertahankan, dan juga ditampilkan di aplikasi (**Settings → About & licences**).
- Fork ini **hanya memuat bagian MIT**. Folder Stirling-PDF yang berlisensi komersial (`app/proprietary`, `engine`, `frontend/src/proprietary`, `frontend/src/desktop`, `frontend/src/saas`) telah dihapus.
- **Tesseract OCR** 5.4.0 dan data bahasanya: Apache License 2.0 (lisensinya ikut di `MUC PDF\tesseract\licenses\`).
- Komponen pihak ketiga lainnya beserta lisensinya tercantum di halaman About aplikasi.
- Logo dan identitas visual MUC Consulting adalah milik PT Multi Utama Consultindo.

## Pemelihara

MUC PDF dipelihara sebagai *downstream fork* Stirling-PDF untuk MUC Consulting oleh **Dana Mustofa Alhasyimi** (IT Support, PT Multi Utama Consultindo). Laporan masalah dan permintaan perubahan: [IT Support MUC](https://it-support.mucsystem.net/).
