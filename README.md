<p align="left">
  <img src="docs/muc/logo-muc-consulting.png" width="220" alt="MUC Consulting">
</p>

# MUC PDF Editor

[![Build MUC PDF Editor (Windows)](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml/badge.svg)](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml)

**Alat PDF internal MUC Consulting (PT Multi Utama Consultindo).** Aplikasi desktop Windows yang dipasang lewat installer dan berjalan sepenuhnya di laptop karyawan: tanpa login, tanpa akun, dan tanpa mengirim berkas ke mana pun.

**[Unduh installer terbaru](#unduh-dan-pasang)** · [Tentang dan lisensi](#tentang-dan-lisensi) · [Catatan keamanan](MUC-HARDENING.md)

> **Khusus internal MUC Consulting.** MUC PDF Editor menggunakan [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF) (lisensi MIT) sebagai dasarnya, lalu disesuaikan dengan kebutuhan dan fungsi internal MUC Consulting. Aplikasi ini tidak untuk diedarkan ke luar perusahaan dan tidak berafiliasi dengan maupun didukung oleh Stirling PDF Inc.

![Halaman utama MUC PDF Editor: daftar alat dan area unggah](docs/muc/screenshot-tools.png)

## Fitur

| Kelompok | Alat |
|---|---|
| Halaman | Merge, split, rotate, hapus dan susun ulang halaman, crop, nomor halaman, booklet, PDF Multi Tool |
| Keamanan | Password, izin, watermark, stempel, redact, sanitize, flatten, tanda tangan dan sertifikat, validasi tanda tangan |
| Konversi | PDF ke dan dari gambar, PDF ke teks, CSV, Markdown, JSON, CBZ |
| OCR | PDF hasil scan menjadi bisa dicari dan disalin, bahasa **Indonesia dan Inggris** (Tesseract bawaan) |
| Kompresi | Memperkecil PDF untuk keperluan submit dokumen, lihat [Kompresi](#kompresi) |
| Mask Data | Menutup data klien (NIK, NPWP, NITKU, nomor faktur, NOP PBB, NTPN, nama klien, perusahaan, dan orang, dan lainnya) sebelum PDF dibagikan, lihat [Mask Data](#mask-data) |
| Lainnya | Compare, edit metadata, lampiran, isi formulir, daftar isi, editor teks (alpha), otomasi (Automate) |

Bahasa aplikasi: **Bahasa Indonesia** dan **English**. Tampilan hanya mode terang dan mengikuti panduan warna dan tipografi MUC Consulting (Submarine Blue, District Pro).

Yang sengaja tidak disertakan: konversi Office (Word/Excel/PowerPoint), HTML/URL/EPUB ke PDF, Timestamp PDF (menghubungi server luar), alat developer, mode gelap, scanner lewat HP, dan huruf Jepang, Korea, dan Mandarin untuk watermark, stempel, dan editor teks.

## Kompresi

Alat **Compress** memakai mesin kompresi yang diadaptasi dari microPDF (proyek internal MUC), tanpa Ghostscript. Level 1 sampai 9 tetap tersedia; level 5 adalah bawaan.

- **Layer yang tidak terpakai dibuang.** Berkas yang berkali-kali diberi watermark atau digabung bisa menyimpan ratusan ribu definisi layer yang tidak dipakai. Tampilan, bookmark, tag aksesibilitas, dan metadata tetap utuh.
- **Gambar dikompres tanpa mengecilkan resolusinya,** sehingga tulisan pada dokumen scan tetap tajam. Hanya kualitas JPEG yang diturunkan; level 5 setara preset "Balanced" microPDF.
- **Halaman vektor tanpa teks** (misalnya SPT yang tulisannya berupa garis, bukan teks) dirender 150 dpi menjadi gambar 16 warna yang lossless. Halaman yang punya teks asli tidak disentuh.
- Setiap perubahan hanya dipakai bila hasilnya lebih kecil, dan jumlah halaman tidak pernah berubah.

| Berkas uji | Asli | Level 5 | Level 9 |
|---|---|---|---|
| Dokumen scan, 286 halaman | 31,04 MB | 10,65 MB (−66%) | 8,72 MB (−72%) |
| SPT vektor, 206 halaman | 46,90 MB | 21,01 MB (−55%) | 18,55 MB (−60%) |

## Mask Data

Tool **Mask Data** (di kelompok *Recommended*) menutup data rahasia klien sebelum PDF dibagikan.

- **Data yang dicari:** NIK (divalidasi kode provinsi dan tanggal lahir), NPWP 15 dan 16 digit, NITKU, nomor faktur pajak, NOP PBB, NTPN, kode billing, NIB, nomor rekening, email, nomor HP, **nama perusahaan** (otomatis dari PT, CV, UD, Tbk, Persero, Ltd, Pte Ltd, dan bentuk sejenis; nama MUC sendiri tidak ditutup), **nama orang** (setelah sapaan atau gelar seperti Bapak, Ibu, Dr., setelah label seperti Nama, Direktur, a.n., atau sebelum gelar seperti S.E., M.Ak., BKP), serta **nama klien** yang diketik saat itu. Daftar nama tidak disimpan.
- **Gaya:** kotak hitam (bawaan), label pengganti seperti `[NPWP-1]` (nilai yang sama mendapat label yang sama), atau sebagian (`3175••••••••0001`).
- **Tinjau dulu:** tombol **Pindai** menampilkan semua temuan per halaman; centang yang tidak perlu ditutup bisa dihapus.
- **Datanya benar-benar hilang**, tidak sekadar ditutup: huruf aslinya dihapus dari isi PDF, lalu metadata, bookmark, lampiran, komentar, isian formulir, dan tag ikut dibersihkan. Teks lain tetap bisa diseleksi.
- **PDF scan:** jalankan template Automate **Mask Data Klien (scan)** (OCR lalu Mask Data). Halaman yang datanya berasal dari scan otomatis dijadikan gambar, supaya angka di gambar scan juga hilang.

## Privasi dan keamanan

- Aplikasi hanya mendengarkan `127.0.0.1` dan tidak bisa diakses dari komputer lain.
- Tidak ada analitik, pelacak, maupun cek pembaruan. Semuanya dimatikan di kode, bukan sekadar di pengaturan.
- Content Security Policy membuat browser menolak koneksi ke host selain aplikasi itu sendiri.
- Request dari situs lain yang terbuka di browser (DNS rebinding, cross-site) ditolak.
- Jendela aplikasi (Electron) dikeraskan seperti build MUC Tad: tanpa Node.js di halaman, sandbox, navigasi dikunci, dan setiap request yang tidak menuju laptop ini dibatalkan.
- Installer memasang aturan Windows Firewall yang memblokir semua lalu lintas jaringan `MUC PDF Editor.exe`, mesin PDF, dan `tesseract.exe`.
- Diuji otomatis di setiap build: pemeriksaan runtime mesin (termasuk OCR dan kompresi) dan aplikasi desktop, termasuk "tidak ada koneksi keluar".

Rincian lengkap tiap perubahan ada di [MUC-HARDENING.md](MUC-HARDENING.md).

## Unduh dan pasang

MUC PDF Editor dipasang dengan installer biasa, seperti aplikasi Windows lainnya. Tidak perlu memasang Java, Tesseract, atau browser tertentu; semuanya sudah ada di dalam installer.

| Kebutuhan | |
|---|---|
| Sistem | Windows 10 atau 11, 64-bit |
| Ruang disk | sekitar 700 MB setelah terpasang (installer sekitar 300 MB) |
| Hak akses | Administrator, hanya saat instalasi |

### Mengunduh installer

1. Buka [daftar build MUC PDF Editor](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml) (login GitHub), lalu pilih run teratas yang bertanda hijau.
2. Di bagian **Artifacts**, unduh `muc-pdf-editor-setup-<commit>`. GitHub mengirimnya sebagai ZIP; ekstrak untuk mendapatkan `MUC-PDF-Editor-Setup-<versi>.exe` dan `SHA256SUMS.txt`. Artifact disimpan 30 hari.
3. Pastikan berkas utuh dan asli: hasil perintah berikut harus sama dengan isi `SHA256SUMS.txt`.
   ```powershell
   Get-FileHash .\MUC-PDF-Editor-Setup-*.exe -Algorithm SHA256
   ```

### Memasang

1. Jalankan `MUC-PDF-Editor-Setup-<versi>.exe` dan ikuti wizard. Folder tujuan bawaan `C:\Program Files\MUC PDF Editor\` dan bisa diganti.
2. Installer membuat shortcut **MUC PDF Editor** di Desktop dan Start Menu, serta memasang aturan Windows Firewall yang memblokir lalu lintas jaringan aplikasi.
3. Installer belum ditandatangani sertifikat perusahaan, sehingga Windows SmartScreen bisa menampilkan "Windows protected your PC". Pilih **More info → Run anyway** setelah SHA-256 cocok.

### Memakai

Buka **MUC PDF Editor** dari shortcut. Layar pembuka MUC tampil selama mesin PDF menyala (sekitar 10 sampai 20 detik), lalu aplikasi terbuka di jendelanya sendiri. Menutup jendela juga menghentikan mesinnya, jadi tidak ada proses yang tertinggal di latar.

Jendela dibuka dalam ukuran **4:3**, tidak memenuhi layar, supaya berkas mudah di-drag and drop dari aplikasi lain. Ukurannya bisa diganti di **Settings → General → Window size** (4:3, 16:9, atau Full screen), dan ukuran hasil geseran tepi jendela diingat untuk pembukaan berikutnya. Jendela digeser lewat strip tipis di bagian atas.

### Memperbarui dan mencopot

- **Memperbarui:** jalankan installer versi baru; versi lama diganti otomatis.
- **Dari "MUC PDF" (versi 2.9.2-muc.1):** cukup jalankan installer MUC PDF Editor. Versi lama dicopot otomatis; berkas terbaru, bahasa, dan pengaturan tetap ada. Bila wizard menawarkan folder lama `C:\Program Files\MUC PDF\`, folder itu boleh dipakai atau diganti.
- **Mencopot:** **Settings → Apps → MUC PDF Editor → Uninstall**. Aturan firewall ikut dihapus. Pengaturan pengguna di `%LOCALAPPDATA%\MUC-PDF` tetap ada dan boleh dihapus manual.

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
.\scripts\muc\desktop-test.ps1 -DesktopExe "build\muc\desktop\win-unpacked\MUC PDF Editor.exe"
```

Setiap push ke `muc-hardening` dibangun dan diuji di GitHub Actions (`.github/workflows/build-windows.yml`).

## Tentang dan lisensi

![Settings, About & licences di MUC PDF Editor](docs/muc/screenshot-about.png)

- Di aplikasi, bagian "Based on Stirling-PDF" dan daftar lisensi pada **Settings → About & licences** di-blur. Tombol **Open licences** membukanya setelah izin administrator Windows (jendela yang sama seperti "Run as administrator"). Semua teks lisensi juga ada sebagai file di folder `licenses\` pada folder instalasi.
- **Berbasis Stirling-PDF 2.9.2** © 2025 Stirling PDF Inc., dirilis dengan [MIT License](LICENSE). Stirling-PDF dipakai sebagai dasar, lalu disesuaikan dengan kebutuhan dan fungsi internal MUC Consulting: alat yang tidak diperlukan dihapus, berjalan offline tanpa akun, OCR bahasa Indonesia dan Inggris, kompresi untuk keperluan submit dokumen, serta tampilan sesuai identitas MUC. Hak cipta dan teks lisensi Stirling-PDF dipertahankan dan juga ditampilkan di aplikasi (**Settings → About & licences**).
- Fork ini **hanya memuat bagian MIT**. Folder Stirling-PDF yang berlisensi komersial (`app/proprietary`, `engine`, `frontend/src/proprietary`, `frontend/src/desktop`, `frontend/src/saas`) telah dihapus.
- **Tesseract OCR** 5.4.0 dan data bahasanya: Apache License 2.0 (lisensinya ikut di folder `tesseract\licenses\` di dalam aplikasi).
- Komponen pihak ketiga lainnya beserta lisensinya tercantum di halaman About aplikasi.
- Logo dan identitas visual MUC Consulting adalah milik PT Multi Utama Consultindo.

## Pemelihara

MUC PDF Editor dipelihara sebagai *downstream fork* Stirling-PDF untuk MUC Consulting oleh **Dana Mustofa Alhasyimi** (IT Support, PT Multi Utama Consultindo). Laporan masalah dan permintaan perubahan: [IT Support MUC](https://it-support.mucsystem.net/).
