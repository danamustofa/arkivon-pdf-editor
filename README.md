<p align="left">
  <img src="docs/muc/logo-muc-consulting.png" width="220" alt="MUC Consulting">
</p>

# MUC PDF

[![Build MUC PDF (Windows)](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml/badge.svg)](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml)

**Alat PDF internal MUC Consulting (PT Multi Utama Consultindo).** Aplikasi desktop Windows yang dipasang lewat installer dan berjalan sepenuhnya di laptop karyawan: tanpa login, tanpa akun, dan tanpa mengirim berkas ke mana pun.

**[Unduh installer terbaru](#unduh-dan-pasang)** · [Tentang dan lisensi](#tentang-dan-lisensi) · [Catatan keamanan](MUC-HARDENING.md)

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

## Unduh dan pasang

MUC PDF dipasang dengan installer biasa, seperti aplikasi Windows lainnya. Tidak perlu memasang Java, Tesseract, atau browser tertentu; semuanya sudah ada di dalam installer.

| Kebutuhan | |
|---|---|
| Sistem | Windows 10 atau 11, 64-bit |
| Ruang disk | sekitar 850 MB setelah terpasang (installer 352 MB) |
| Hak akses | Administrator, hanya saat instalasi |

### Mengunduh installer

1. Buka [daftar build MUC PDF](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml) (login GitHub), lalu pilih run teratas yang bertanda hijau.
2. Di bagian **Artifacts**, unduh `muc-pdf-setup-<commit>`. GitHub mengirimnya sebagai ZIP; ekstrak untuk mendapatkan `MUC-PDF-Setup-<versi>.exe` dan `SHA256SUMS.txt`. Artifact disimpan 30 hari.
3. Pastikan berkas utuh dan asli: hasil perintah berikut harus sama dengan isi `SHA256SUMS.txt`.
   ```powershell
   Get-FileHash .\MUC-PDF-Setup-*.exe -Algorithm SHA256
   ```

### Memasang

1. Jalankan `MUC-PDF-Setup-<versi>.exe` dan ikuti wizard. Folder tujuan bawaan `C:\Program Files\MUC PDF\` dan bisa diganti.
2. Installer membuat shortcut **MUC PDF** di Desktop dan Start Menu, serta memasang aturan Windows Firewall yang memblokir lalu lintas jaringan aplikasi.
3. Installer belum ditandatangani sertifikat perusahaan, sehingga Windows SmartScreen bisa menampilkan "Windows protected your PC". Pilih **More info → Run anyway** setelah SHA-256 cocok.

### Memakai

Buka **MUC PDF** dari shortcut. Layar pembuka MUC tampil selama mesin PDF menyala (sekitar 10 sampai 20 detik), lalu aplikasi terbuka di jendelanya sendiri. Menutup jendela juga menghentikan mesinnya, jadi tidak ada proses yang tertinggal di latar.

### Memperbarui dan mencopot

- **Memperbarui:** jalankan installer versi baru; versi lama diganti otomatis.
- **Mencopot:** **Settings → Apps → MUC PDF → Uninstall**. Aturan firewall ikut dihapus. Pengaturan pengguna di `%LOCALAPPDATA%\MUC-PDF` tetap ada dan boleh dihapus manual.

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
