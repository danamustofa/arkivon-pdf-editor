# MUC PDF Editor: Catatan Hardening Stirling-PDF untuk PT Multi Utama Consultindo

| | |
|---|---|
| Branch | `muc-hardening` |
| Basis upstream | `Stirling-Tools/Stirling-PDF` tag `v2.9.2` (commit `ebab5a4`) |
| Repositori | `https://github.com/mucitdev-source/stirling-muc` |
| Tanggal | 28 November 2026 |
| Penyusun | IT Support |
| Status | Siap diuji lokal dan di GitHub Actions (lihat bagian 6) |

MUC PDF Editor (sampai versi 2.9.2-muc.1 bernama "MUC PDF") adalah build internal Stirling-PDF untuk dipakai di **laptop masing-masing karyawan**. Tujuannya:

1. Berjalan sepenuhnya lokal. Tidak ada koneksi keluar, tidak ada data yang dikirim ke pihak mana pun.
2. Tanpa login. Pengguna cukup membuka aplikasi lalu langsung memakainya.
3. Legal dipakai bebas di perusahaan, karena hanya memuat kode berlisensi MIT.

## 1. Batas Lisensi

Repositori Stirling-PDF tidak sepenuhnya MIT. Berkas `LICENSE` upstream menyebut lima folder memakai **Stirling PDF User License** (komersial). Lisensi itu melarang pemakaian produksi tanpa langganan, dan melarang distribusi atau pemakaian produksi hasil modifikasi.

| Folder upstream | Isi | Lisensi | Di fork MUC |
|---|---|---|---|
| `app/proprietary/` | login, SSO, audit, fitur enterprise | komersial | **dihapus** |
| `engine/` | AI engine (Python) | komersial | **dihapus** |
| `frontend/src/proprietary/` | UI login, admin, billing | komersial | **dihapus** |
| `frontend/src/desktop/` | aplikasi desktop resmi (Tauri) | komersial | **dihapus** |
| `frontend/src/saas/` | versi cloud | komersial | **dihapus** |
| `frontend/src-tauri/` | shell desktop (MIT, tapi hanya berguna bersama `src/desktop`) | MIT | dihapus |
| sisanya (`app/core`, `app/common`, `frontend/src/core`, ...) | semua alat PDF | **MIT** | dipakai |

Akibatnya, aplikasi desktop resmi Stirling **tidak** dipakai. Sebagai gantinya, MUC PDF adalah server lokal (Java) yang membuka antarmukanya di browser bawaan laptop, di alamat `http://127.0.0.1:8766`. Build-nya memakai mode **core** bawaan upstream (`DISABLE_ADDITIONAL_FEATURES=true`). Skrip build juga menggagalkan proses bila ada kelas `stirling/software/proprietary` yang ikut masuk ke JAR.

Hak cipta dan lisensi MIT Stirling PDF Inc. tetap dicantumkan (berkas `LICENSE` tidak diubah).

## 2. Daftar Perubahan

### Koneksi keluar

| # | Perubahan | Berkas |
|---|---|---|
| M1 | Analytics dikunci mati di kode: `getEnableAnalytics/Posthog/Scarf()` dan `is*Enabled()` selalu `false`, sehingga `settings.yml`, environment variable, maupun menu Settings tidak dapat menyalakannya | `app/common/.../model/ApplicationProperties.java` |
| M2 | Klien PostHog backend diarahkan ke port lokal tertutup `127.0.0.1:9` dan API key upstream dihapus | `app/core/src/main/resources/application.properties` |
| M3 | PostHog di browser tidak pernah diinisialisasi (tanpa remote config, tanpa event) | `frontend/src/index.tsx` |
| M4 | Piksel pelacak Scarf tidak pernah dikirim | `frontend/src/core/utils/scarfTracking.ts` |
| M5 | Cek pembaruan ke `supabase.stirling.com` dan GitHub dihapus; pembaruan hanya dari IT | `frontend/src/core/services/updateService.ts` |
| M6 | Key Supabase, Stripe, dan PostHog upstream dikosongkan dari template env | `frontend/config/.env.example` |
| M7 | **Content Security Policy** ketat: halaman hanya boleh menghubungi server lokal yang menyajikannya (`connect-src 'self'`, `img-src 'self' data: blob:`). Bila ada kode yang mencoba menghubungi host lain, browser memblokirnya | `frontend/index.html` |
| M17 | Ikon tidak pernah diambil dari API Iconify online. Saat uji UI, CSP menangkap halaman mencoba memanggil `api.iconify.design`, `api.simplesvg.com`, dan `api.unisvg.com` untuk ikon yang tidak ada di bundle lokal. Perbaikan: fetch Iconify ditolak di kode, dan scanner ikon kini juga membaca `icon={...}` sehingga 6 ikon upstream yang terlewat ikut terbundel | `frontend/src/core/components/shared/LocalIcon.tsx`, `frontend/scripts/generate-icons.js` |
| M18 | OpenCV/jscanify (khusus mobile scanner) tidak lagi dimuat di setiap halaman. Pustaka ini memakai `eval` yang diblokir CSP dan menambah ~9 MB tiap pemuatan | `frontend/index.html` |

### Akses ke aplikasi

| # | Perubahan | Berkas |
|---|---|---|
| M8 | Server hanya mendengarkan `127.0.0.1`. Komputer lain di jaringan tidak dapat mengakses | `application.properties` (`server.address`) |
| M9 | Filter `LocalOnlyRequestFilter`: request ditolak (403) bila header `Host` bukan `localhost`/`127.0.0.1`/`[::1]` (mencegah DNS rebinding), bila `Origin` berasal dari situs lain, atau bila `Sec-Fetch-Site: cross-site`. Tanpa filter ini, situs jahat yang dibuka di browser pengguna dapat mengirim request ke aplikasi lokal yang tidak memakai login | `app/core/.../config/LocalOnlyRequestFilter.java` + test |
| M10 | Login nonaktif (`security.enableLogin: false`); modul login sendiri sudah tidak ada di build core | `settings.yml.template` |
| M11 | Slide "install desktop app" dan mobile scanner (upload dari HP lewat jaringan) dimatikan | `settings.yml.template` |
| M12 | Vite dev server hanya di `127.0.0.1` (upstream: semua interface) | `frontend/vite.config.ts` |

### Packaging laptop

| # | Perubahan | Berkas |
|---|---|---|
| M13 | Mode laptop (`-Dmucpdf.desktop=true`): pengaturan dan log disimpan di `%LOCALAPPDATA%\MUC-PDF\`, bukan di folder instalasi | `app/common/.../InstallationPathConfig.java` |
| M14 | Membuka aplikasi kedua kali cukup membuka tab browser ke instance yang sedang berjalan | `app/core/.../SPDFApplication.java` |
| M15 | `jpackage` menghasilkan folder `MUC PDF\` berisi `MUC PDF.exe` dan Java runtime sendiri. Laptop tidak perlu memasang Java | `scripts/muc/package.ps1` |
| M16 | Folder komersial dan workflow CI upstream dihapus; mode core jadi default di Vite dan Gradle | `settings.gradle`, `build.gradle`, `app/core/build.gradle`, `frontend/vite.config.ts` |
| M19 | Maven Central dicek lebih dulu daripada repo pihak ketiga (Shibboleth, JBoss). Saat `repository.jboss.org` down (HTTP 503), build upstream gagal total | `build.gradle` |

### Alat yang dihapus

| # | Perubahan | Berkas |
|---|---|---|
| M20 | Alat berikut dimatikan **di kode** (`EndpointConfiguration.MUC_REMOVED_ENDPOINTS`). `settings.yml`, menu Settings, maupun LibreOffice yang kebetulan terpasang tidak dapat menyalakannya; server membalas 403 dan menu menyembunyikannya (M31). **Konversi Office** (Word/Excel/PowerPoint/RTF/HTML/XML ke dan dari PDF, PDF/A), **HTML/URL/Markdown/Email/EPUB**, **Timestamp PDF** (satu-satunya alat yang menghubungi server luar, TSA), dan **alat Developer** (lihat JavaScript, dokumentasi API) | `app/common/.../SPDF/config/EndpointConfiguration.java` + `EndpointConfigurationMucTest` |

### Nama dan tampilan MUC

| # | Perubahan | Berkas |
|---|---|---|
| M21 | Nama "Stirling PDF" diganti "MUC PDF" di **semua bahasa** lewat satu post-processor i18next, tanpa mengedit 40 berkas terjemahan (upstream mudah di-rebase) | `frontend/src/core/utils/mucBrand.ts` + test, `frontend/src/core/i18n.ts` |
| M22 | Judul tab, nama aplikasi, alt text logo, manifest, favicon, dan ikon `MUC PDF.exe` memakai nama dan logo MUC | `index.html`, `public/manifest*.json`, `HomePage.tsx`, `useDocumentMeta.ts`, `AppConfig.java`, `static/favicon.ico` |
| M23 | Metadata PDF hasil olahan (`Producer`/`Creator`) berbunyi `MUC PDF v<versi>`, bukan `Stirling-PDF`; sertifikat tanda tangan bawaan atas nama `PT Multi Utama Consultindo` | `AppConfig.java`, `ApplicationProperties.java`, `settings.yml.template` |
| M24 | Logo MUC resmi (dari Brand Book) di folder `public/muc-logo/` dengan nama berkas yang dicari kode upstream; kedua varian logo diarahkan ke folder itu | `public/muc-logo/`, `constants/logo.ts` |
| M25 | Tema mengikuti *Panduan Warna & Tipografi MUC Consulting*: Submarine Blue sebagai primer, Dark Blue, Light Blue untuk aksen dan fokus, Gold dan Tosca hemat, teks navy-ink (bukan hitam), radius 6/10/16/24 px, bayangan bernada biru, kategori alat memakai warna merek (bukan pelangi), mode gelap bernada navy. Font **District Pro** (self-hosted, WOFF2 subset Latin). `theme.css` upstream tidak diubah; semua ada di satu berkas | `frontend/src/core/styles/muc-brand.css`, `theme/mantineTheme.ts`, `App.tsx`, `src/assets/fonts/` |
| M26 | Onboarding: gradien merek `--grad-deep` di semua slide, teks sambutan MUC menggantikan catatan rilis upstream. Hiasan logo di pojok halaman awal (motif "modern" upstream) tidak ditampilkan: dengan logo MUC ia muncul besar sesaat sebelum konfigurasi mesin termuat | `OnboardingModalSlide.tsx`, `slides/WelcomeSlide.tsx`, `LandingPage.tsx` |
| M27 | Footer upstream (survei, Discord, GitHub, halaman legal Stirling) diganti: "MUC PDF · MUC Consulting" (tautan ke https://muc.co.id/en) dan tautan IT Support. Atribusi Stirling-PDF tidak di footer, tetapi lengkap di halaman About. **Settings → About & licences** memuat identitas MUC PDF, pernyataan privasi, atribusi Stirling-PDF dan tautan sumber, teks lengkap lisensi MIT (wajib menurut lisensinya), penafian merek, dan daftar komponen pihak ketiga beserta lisensinya | `Footer.tsx`, `config/configSections/AboutSection.tsx`, `configNavSections.tsx` |
| M28 | Settings → General tidak lagi menampilkan banner "For System Administrators" (ajakan menyalakan login dan fitur enterprise yang sudah dibuang) dan bagian "Software Updates / Check for Updates" | `config/configSections/GeneralSection.tsx` |

### OCR, bahasa, dan alat tersembunyi

| # | Perubahan | Berkas |
|---|---|---|
| M29 | **OCR aktif** dengan Tesseract 5.4.0 (build UB Mannheim, Apache-2.0) yang ikut dipaketkan di `MUC PDF\tesseract\`, bahasa **Indonesia + Inggris** (`ind`, `eng` dari `tesseract-ocr/tessdata`). Unduhan hanya saat build, dikunci SHA-256; installer hanya diekstrak dengan 7-Zip, tidak dijalankan; hanya `tesseract.exe` + 26 DLL yang dimuatnya + data yang disimpan (147 MB). Lokasi ditemukan lewat `jpackage.app-path` (paket) atau `MUCPDF_TESSERACT_DIR` (`dev.ps1`), bisa ditimpa `system.customPaths.operations.tesseract`. Jalur yang dipakai: Tesseract saja (bukan OCRmyPDF, yang butuh Python dan Ghostscript AGPL). `maxDPI` 300 sebagai resolusi render halaman OCR. Aturan firewall juga memblokir `tesseract.exe` | `scripts/muc/fetch-tesseract.ps1`, `RuntimePathConfig.java`, `ExternalAppDepConfig.java` + test, `OCRController.java`, `ApplicationProperties.java`, `settings.yml.template`, `package.ps1`, `dev.ps1`, `firewall.ps1` |
| M30 | Bahasa aplikasi hanya **English** dan **Bahasa Indonesia** (terjemahan Indonesia upstream sudah ~96% lengkap). Teks buatan MUC (About, footer, sambutan, label menu) dwibahasa; teks lisensi MIT tetap asli berbahasa Inggris | `frontend/src/core/i18n.ts`, `AboutSection.tsx`, `Footer.tsx`, `WelcomeSlide.tsx`, `configNavSections.tsx` |
| M31 | Alat yang dihapus atau tidak tersedia **selalu disembunyikan**, tidak pernah abu-abu, apa pun isi localStorage browser atau `settings.yml` lama; toggle "Hide unavailable tools/conversions" dihapus dari Settings. Frontend juga mengenal daftar alat yang dihapus (salinan `MUC_REMOVED_ENDPOINTS`), sehingga alat itu tidak muncul sesaat sebelum status alat dari mesin termuat | `frontend/src/core/services/preferencesService.ts`, `GeneralSection.tsx`, `constants/mucRemovedEndpoints.ts` + test, `hooks/useToolManagement.tsx` |
| M32 | Settings → About: logo MUC Consulting (berwarna di mode terang, putih di mode gelap), label "Internal use only", penegasan khusus internal MUC Consulting, dan bagian Pemelihara (Dana Mustofa Alhasyimi, IT Support). README upstream diganti README MUC PDF dengan screenshot, fitur, cara pasang, serta atribusi dan lisensi Stirling-PDF. Proxy Vite meneruskan `/3rdPartyLicenses.json` agar daftar lisensi juga tampil di `dev.ps1` | `AboutSection.tsx`, `README.md`, `docs/muc/`, `frontend/vite.config.ts` |
| M33 | **Aplikasi desktop dan installer**, mengikuti pola build MUC Tad. Shell Electron 45.4.1 (`desktop/`, kode MUC sendiri) menyalakan mesin PDF (`MUC PDF Engine.exe`: Java + Tesseract, tanpa browser, `-DBROWSER_OPEN=false`) di 127.0.0.1, menampilkan splash MUC, lalu membuka aplikasi di **jendelanya sendiri**. Menutup jendela juga menghentikan mesin. Pengerasan: `contextIsolation`, `sandbox`, tanpa Node.js, navigasi ke luar diblokir, `window.open` dan tautan di PDF hanya dibuka di browser sistem setelah konfirmasi, semua izin ditolak kecuali menyalin ke clipboard, spell checker mati, **setiap request yang tidak menuju laptop ini dibatalkan** di sesi Electron, menu dan DevTools mati, fuses (`RunAsNode`, `NODE_OPTIONS`, `--inspect` mati, `OnlyLoadAppFromAsar` aktif) dicek di build. Installer NSIS `MUC-PDF-Setup-<versi>.exe` (per mesin, wizard, shortcut Desktop/Start Menu) memasang aturan firewall untuk ketiga program dan menghapusnya saat uninstall | `desktop/`, `desktop/build-res/installer.nsh`, `scripts/muc/package.ps1`, `check-fuses.js`, `desktop-test.ps1`, `SPDFApplication.java` |
| M34 | **Kompresi gaya microPDF**, tanpa Ghostscript, aktif di semua level 1–9 (Grayscale tetap memakai jalur upstream). (1) Layer (OCG) yang tidak dirujuk apa pun dihapus; tampilan tidak berubah dan bookmark, tag, metadata, serta layer yang dipakai tetap ada. (2) Gambar RGB/abu-abu 8-bit di-encode ulang ke JPEG **tanpa mengecilkan resolusi**, ruang warna dipertahankan; CMYK, indexed, hitam-putih (CCITT/JBIG2) dan JPX dibiarkan. Kualitas JPEG per level: 1→90 … 5→67 (setara "Balanced" microPDF) … 9→35. (3) Halaman vektor berat tanpa teks (konten ≥150 KB, ≤20 karakter teks) dirender 150 dpi dengan anti-alias ke gambar 16 warna lossless (PNG predictor), anotasi tetap hidup. Setiap perubahan hanya dipakai bila gambar atau halaman itu jadi lebih kecil. Hasil uji (asli / microPDF / MUC L5 / MUC L9): scan 286 hlm 31.04 / 5.54 / 10.65 / 8.72 MB; SPT 206 hlm 46.90 / 18.22 / 21.01 / 18.55 MB. Catatan: hasil microPDF untuk scan memakai "Quality 1%" (JPEG 5, artefak terlihat) dan microPDF membuang bookmark, tag, metadata, dan layer; MUC PDF tidak | `controller/api/misc/MucCompressor.java` + test, `CompressController.java`, `runtime-test.ps1` |
| M35 | **Nama menjadi MUC PDF Editor dan hanya mode terang** (versi 2.9.2-muc.2). Nama baru dipakai di jendela, splash, installer (`MUC-PDF-Editor-Setup-<versi>.exe`), shortcut, folder bawaan `C:\Program Files\MUC PDF Editor\`, footer, About, metadata Producer/Creator PDF, dan artifact build. Nama di mesin dikunci di kode (`ApplicationProperties.MUC_APP_NAME`), jadi `settings.yml` lama berisi "MUC PDF" tidak bisa mengembalikan nama lama. Profil Electron tetap `%APPDATA%\MUC PDF` dan data mesin tetap `%LOCALAPPDATA%\MUC-PDF`, sehingga berkas terbaru, bahasa, dan pengaturan bertahan saat upgrade; installer juga menghapus aturan firewall nama lama. Mesin tetap bernama `MUC PDF Engine.exe`. Mode gelap dihapus: tombol tema di rail kanan dihilangkan dan preferensi tema dikunci ke `light`, termasuk bila tersimpan `dark` di laptop. About menegaskan bahwa Stirling-PDF adalah dasar yang telah disesuaikan dengan kebutuhan dan fungsi internal MUC Consulting. README dan screenshot diperbarui | `ApplicationProperties.java`, `AppConfig.java`, `preferencesService.ts`, `RightRail.tsx`, `AboutSection.tsx`, `mucBrand.ts`, `desktop/`, `scripts/muc/`, workflow, `README.md`, `docs/muc/` |
| M36 | **Installer lebih kecil**: 352 MB jadi 301 MB, terpasang 808 MB jadi 698 MB. (1) Java runtime hanya berisi modul yang dipakai (hasil `jdeps` atas JAR dan semua pustakanya) ditambah modul yang dimuat saat berjalan (`jdk.localedata` khusus `en` dan `id`, `jdk.charsets`, `jdk.zipfs`, `jdk.crypto.ec`, `jdk.crypto.mscapi`): 122 MB jadi 88 MB. (2) Electron hanya membawa bahasa `en-US` dan `id`: 49 MB jadi 1 MB. (3) Font Noto Jepang, Korea, dan Mandarin (sekitar 40 MB) tidak disertakan; pilihan huruf itu dihapus dari Watermark dan Stamp (di Stamp memang sudah tidak berfungsi di upstream karena fontnya tidak ada), nilai lama jatuh ke font standar, dan editor teks memakai font cadangan utama. (4) jscanify/OpenCV untuk scanner HP (9 MB) dan source map `.map` (9 MB) tidak disertakan. Diuji: runtime 22/22, desktop 6/6, watermark, stamp, PDF ke gambar, password AES-256, merge, PDF ke teks, dan tanpa `NoClassDefFoundError` di log | `scripts/muc/package.ps1`, `desktop/package.json`, `frontend/vite.config.ts`, `PdfJsonFallbackFontService.java` + test, `WatermarkController.java`, `StampController.java`, `addWatermarkConstants.ts`, `StampSetupSettings.tsx` |
| M37 | **Jendela desktop**: layar pembuka hanya "Starting the PDF engine", tanpa garis biru di atas. Title bar hitam Windows diganti strip terang 32 px (`titlebar.html`) yang menggeser jendela, dengan logo MUC Consulting dan "PDF Editor" di kiri atas pada ukuran 4:3 dan 16:9 (disembunyikan saat Full screen); logo di area unggah halaman utama dihapus; tombol minimize, maximize, close tetap dari Windows (`titleBarOverlay`). Aplikasi tampil di `WebContentsView` di bawah strip itu, jadi tata letak (`100vh`) tidak berubah; pengerasan per `webContents` tetap berlaku. Ukuran jendela: bawaan 4:3 (90% tinggi layar), pilihan 16:9 (80% lebar layar) dan Full screen di Settings → General; ukuran hasil geseran tepi dan posisinya diingat di `%APPDATA%\MUC PDF\window-state.json`. Halaman hanya mendapat dua fungsi (`preload.js`: baca dan pilih ukuran); `main.js` memeriksa pengirim (halaman aplikasi di 127.0.0.1) dan nilainya. Diuji: `windowSize.test.js` (rasio dan selalu di dalam layar), desktop test 6/6, pergantian 16:9 dan 4:3 di aplikasi | `desktop/main.js`, `preload.js`, `titlebar.html`, `windowSize.js` + test, `splash.html`, `LandingPage.tsx`, `GeneralSection.tsx`, `translation.toml` (en-GB, id-ID) |
| M38 | **Mask Data** (tool baru di Recommended, di posisi Redact; Redact pindah ke Document Security setelah Sanitize): mencari NIK (validasi kode provinsi, tanggal, bulan), NPWP 15/16 digit, NITKU 22 digit, nomor faktur pajak, NOP PBB, NTPN/kode billing/NIB/nomor rekening (hanya setelah kata kuncinya), email, HP, nama perusahaan otomatis (bentuk badan usaha PT/CV/UD/PD/Perum/Koperasi/Yayasan/Firma di depan atau Ltd/Pte Ltd/Sdn Bhd/Co., Ltd/Inc/LLC/GmbH/Corp di belakang, kata berhuruf kapital pada satu baris, berhenti di kata seperti NPWP/Nomor/Alamat; nama MUC sendiri dikecualikan; label `[PERUSAHAAN-n]`), nama orang di samping petunjuk (sapaan/gelar di depan: Bapak, Ibu, Sdr., Tn., Ny., Dr., Ir., H., Hj.; label di depan: Nama, Nama Wajib Pajak, Direktur, Komisaris, a.n., Penanggung Jawab, PIC; gelar di belakang: S.E., S.H., M.M., M.Ak., Ak, CA, CPA, BKP; petunjuknya tetap terbaca, partikel bin/binti/van ikut nama; label `[NAMA-n]`), nama klien yang diketik (tidak disimpan, didahulukan dari deteksi perusahaan), dan teks lain. Gaya kotak hitam (bawaan), label `[NPWP-1]` konsisten per nilai, atau sebagian. Langkah Tinjau (`/api/v1/security/mask-pdf/scan`) menampilkan temuan; yang tidak dicentang dikirim sebagai `excludeValues`. Penghapusan di tingkat glyph (`MaskGlyphRemover`): setiap huruf di area yang ditutup dihapus dari content stream dan diganti geser selebar hurufnya, untuk semua jenis font termasuk CID (Chrome, Word, printer), yang tidak bisa diubah mesin Redact upstream. Deteksi, penghapusan, dan kotak memakai koordinat yang sama (user space). Formulir diratakan dulu; metadata, XMP, bookmark, lampiran, komentar, tautan, dan tag dibuang. Pemeriksaan akhir: bila satu nilai masih terbaca, teks tersembunyi hasil OCR (scan), atau teks di form XObject ikut ditutup, semua halaman dijadikan gambar. Template Automate "Mask Data Klien (scan)": OCR (ind+eng) lalu Mask Data dengan halaman gambar. Diuji: 10 unit test (termasuk font CID, scan OCR, nama perusahaan, dan nama orang), runtime test (OCR lalu Mask Data), demo dokumen fiktif | `MaskDataController.java`, `MaskDataDetector.java`, `MaskGlyphRemover.java` + test, `MaskPdfRequest.java`, `tools/MaskData.tsx`, `components/tools/maskData/`, `hooks/tools/maskData/`, `useSuggestedAutomations.ts`, `translation.toml` (en-GB, id-ID), `runtime-test.ps1` |
| M39 | **Detail lisensi dikunci** di Settings → About & licences: bagian "Based on Stirling-PDF" sampai daftar lisensi di-blur (`inert`, tidak bisa diseleksi atau dijangkau keyboard) dengan tombol **Open licences**. Tombol memunculkan jendela UAC Windows ("Run as administrator", `Start-Process -Verb RunAs` atas exe aplikasi dengan `--muc-verify-admin`, yang langsung keluar); pengguna biasa mengetik kata sandi administrator di jendela Windows, bukan di aplikasi; akun yang sudah administrator cukup klik Yes (aturan Windows). Terbuka sampai aplikasi ditutup; di browser tetap terkunci, di Vite dev terbuka. Ini kunci tampilan: agar kewajiban lisensi MIT tetap terpenuhi, installer menyertakan folder `licenses\` (lisensi MIT Stirling-PDF, daftar komponen antarmuka dan mesin, README yang menunjuk lisensi Tesseract, Java, Electron); desktop test memeriksanya | `AboutSection.tsx`, `types/mucDesktop.ts`, `desktop/main.js`, `preload.js`, `package.json` (extraFiles), `package.ps1`, `desktop-test.ps1` |
| M40 | **Tur tanpa isi Stirling**: file contoh tur (`public/samples/Sample.pdf`, dulu brosur Stirling-PDF "The Free Adobe Acrobat Alternative") diganti dokumen contoh MUC 3 halaman (logo MUC, District Pro, isi fiktif). Tur "See what's new in V2" menjadi **Layout Tour / Tur Tata Letak**; teks V2 dan "ubah tema" (mode gelap sudah dihapus) di tur, tooltip, dan slide Tour Overview diganti, en-GB dan id-ID | `public/samples/Sample.pdf`, translation.toml en-GB/id-ID, `QuickAccessBar.tsx`, `TourOverviewSlide.tsx`, `whatsNewStepsConfig.ts`, `userStepsConfig.ts` |
| M41 | **Jumlah hasil pencarian di Reader diperbaiki** (bug upstream): kotak Search PDF membaca hasil dari nilai saat render, padahal bridge pencarian disimpan di ref yang tidak memicu render ulang, sehingga tampil "0 of 0" atau jumlah sebagian walau sorotan sudah ada. Kini dibaca ulang tiap 200 ms. Penjaga "sedang mencari" di bridge dihapus karena membuang kata yang lebih baru (plugin embedpdf sudah membatalkan pencarian lama). Diuji PDF 40 halaman: pajak 120, setoran 40, navigasi berikutnya benar | `SearchInterface.tsx`, `SearchAPIBridge.tsx` |
| M42 | **Kompresi lebih cepat, hasil identik** (diukur dulu per tahap pada 2 file uji): (1) buang layer: layer dikenali dari nomor objek tanpa dimuat; dulu 395.444 layer dimuat semua, heap 4 GB penuh, 159 dtk habis untuk garbage collection, kini 7,7 dtk; (2) gambar JPEG: piksel 8-bit dibaca sekali jalan, bukan bit demi bit lewat `getRawRaster` PDFBox, lalu decode+encode di thread paralel; (3) raster halaman: render tetap di thread utama (PDFBox tidak thread-safe), kuantisasi dan kompresi PNG di thread paralel. Thread = inti CPU - 1, maks 6, paling banyak 6 pekerjaan sekaligus; hasil ditulis berurutan. Scan Mecoindo 173 dtk -> 11 dtk, SPT NSTI 73 dtk -> 16,6 dtk, SHA-256 output sama persis dengan versi lama; heap 2 GB (laptop 8 GB) tetap lancar. Waktu per tahap kini tercatat di log engine | `MucCompressor.java`, `MucCompressorTest.java` |
| M43 | **Jendela Files dirapikan**: tombol Google Drive dan Mobile Upload dihapus (file tetap di laptop, tidak ada layanan luar); logo MUC di daftar kosong dihapus; kolom kiri 11,5rem dan kolom detail 18rem (upstream min 25rem + max 18rem, min yang menang, sehingga daftar file terjepit di 4:3 dan teks terpotong); daftar kosong tanpa lebar minimum 20rem dan tetap setinggi jendela. Dicek di lebar 1040, 1180 (4:3), 1536 (16:9) | `FileSourceButtons.tsx`, `EmptyFilesState.tsx`, `DesktopLayout.tsx` |
| M44 | **Tata letak baru, tidak lagi menyerupai Stirling-PDF** (hanya UI; engine, hook operasi, parameter, ID tool, dan URL tidak berubah). (1) Rail ikon kiri menjadi **bar atas**: logo, Tools, Reader, Automate, Open, lalu Tours dan Settings. (2) **Workbar** di atas dokumen: berkas terbuka sebagai tab (klik untuk melihat, x untuk menutup), alat dokumen (dulu rail kanan 15 ikon) sebagai toolbar mendatar, dan pilihan View / Pages / Files. Di HP rail tetap vertikal. (3) **Inspector tool di kanan** dokumen, lebar tetap 22rem: kepala berisi ikon, nama, deskripsi, dan tautan All tools; langkah menjadi formulir pendek tanpa nomor otomatis; tombol jalan menempel di bawah panel. (4) Thumbnail halaman viewer pindah ke **kiri**; bookmark, lampiran, layer, komentar tetap di kanan. (5) **Halaman All tools** menggantikan grid layar penuh Stirling: pencarian, daftar kelompok di kiri, ubin dengan deskripsi, bintang favorit; dibuka dari Tools, tombol perluas di daftar tool, atau **Ctrl+K** (panah dan Enter memilih hasil). Pilihan mode panel tool di Settings dihapus dan preferensinya dikunci ke `sidebar`. (6) Tool dikelompokkan **menurut pekerjaan** (Organise pages, Convert and OCR, Optimise and repair, Protect, Sign and verify, Edit and add, Inspect, Automate); tool yang tidak terpetakan otomatis masuk More tools. (7) **Ikon Lucide** (sesuai panduan brand MUC) untuk 59 tool, bar atas, dan toolbar dokumen, dibundel lokal seperti Material Symbols (`icon="lucide:<nama>"`, nama yang tidak dikenal menggagalkan build). (8) Nama tool en-GB disederhanakan ("Get ALL Info on PDF" jadi "Document info", "Crop PDF" jadi "Crop"). (9) `color="blue"` kini Submarine Blue (tombol Compress masih biru Mantine); pilihan seperti Quality/File Size menjadi segmented control dengan teks 13px (dulu 10px). Diverifikasi: UI lama (commit sebelum redesign) dan UI baru dijalankan berdampingan ke engine yang sama; Compress (termasuk File Size), Rotate, Flatten, Sanitize, Add page numbers, Remove blank pages, Add password, dan Mask Data mengirim isi form yang identik (parameter, nama, ukuran, SHA-256 berkas), semua status 200; diff `app/` dan `src/core/tools` kosong; vitest 576/576 | `QuickAccessBar.tsx`, `QuickAccessButton.tsx`, `AllToolsNavButton.tsx`, `TopControls.tsx`, `RightRail.tsx`, `Workbench.tsx`, `HomePage.tsx`, `ToolPanel.tsx`, `ToolPicker.tsx`, `AllToolsOverlay.tsx`, `createToolFlow.tsx`, `ToolStep.tsx`, `ButtonSelector.tsx`, `EmbedPdfViewer.tsx`, `ThumbnailSidebar.tsx`, `data/mucToolGroups.ts` + test, `useTranslatedToolRegistry.tsx`, `styles/muc-ui.css`, `mantineTheme.ts`, `LocalIcon.tsx`, `scripts/generate-icons.js`, translation.toml en-GB/id-ID |
| M45 | **Tidak ada tombol tertutup, dan ukuran jendela baru**. (1) Toast tidak lagi muncul di atas tombol Undo, Download, dan tombol jalan di inspector: toast kanan bawah berada di kiri inspector yang terbuka dan di atas toolbar bawah viewer. (2) Tombol "Dismiss All Errors" pindah ke bawah workbar (dulu menutupi switch View/Pages/Files). (3) Petunjuk Tours yang muncul sekali setelah onboarding kini di kiri tombol Tours (dulu menutupi tombol di workbar). (4) Toolbar bawah viewer dipusatkan di antara sidebar yang terbuka dan berada di atasnya; di area sempit toolbar mengecil (0,75) atau bisa digulir ke samping, tidak terpotong. (5) Area dokumen kini bisa menyusut (Tailwind `min-w-0` di Workbench tidak berlaku), sebelumnya inspector terdorong keluar layar dan halaman tergeser ke samping setelah tool dijalankan. (6) Workbar menggulir toolbar dokumen di jendela sempit. (7) **Panel tool bisa dilipat** lewat tombol di ujung kanan workbar; memilih tool membukanya lagi. (8) Tata letak HP hanya di lebar ≤768px (dulu ≤1024px), jadi jendela desktop 800 sampai 1024px tetap memakai tata letak desktop; modal Settings tetap ringkas di ≤1024px. (9) Desktop: logo dan "PDF Editor" hanya di strip judul jendela (bar atas menyembunyikan logonya, strip tidak lagi menyembunyikannya saat maximized); **pertama dibuka 1280×800** (16:10), 1280×720 bila layar lebih pendek (1366×768), atau seluas layar; **minimum 800×600** (4:3, preset 4:3 dan 16:9 tetap di atasnya di layar 1366×768); maximized dan ukuran/posisi normal terakhir diingat, juga bila ditutup dalam keadaan maximized (`getNormalBounds`). Pengguna lama memakai ukuran yang tersimpan. Diuji: pemindaian otomatis tiap tombol (elemen teratas di titik tengahnya) di 1440×900, 1280×800, 1100×700, 900×680, 800×600 untuk beranda, viewer, viewer dengan thumbnail dan bookmark, tool, setelah tool dijalankan (dengan toast), Pages, Files, dan panel terlipat; yang tersisa hanya isi di bawah elemen menempel yang bisa digulir sampai bebas; `windowSize.test.js`; vitest 576/576 | `desktop/main.js`, `windowSize.js` + test, `titlebar.html`, `QuickAccessBar.tsx`, `DismissAllErrorsButton.tsx`, `EmbedPdfViewer.tsx`, `Workbench.tsx`, `ToolPanel.tsx`, `useIsMobile.ts`, `AppConfigModal.tsx`, `styles/muc-ui.css`, translation.toml en-GB/id-ID |
| M46 | **Tooltip dan tur mengikuti tata letak baru**. (1) Tooltip ikon (i) di judul langkah tool (mis. Settings di Compress, Choose Method di Split) tidak tampil karena dihitung di kanan panel tool (warisan panel kiri Stirling) sehingga jatuh di luar layar; kini muncul di kiri panel. (2) Tombol Undo tertutup tooltipnya sendiri: tooltip default di kanan, tidak muat di panel kanan, lalu dijepit kembali ke atas tombol dan menangkap klik. Komponen `Tooltip` kini memilih sisi pertama yang muat (sisi diminta, lawannya, atas, bawah), berlaku untuk semua tooltip. (3) Tur Layout dan Tools: popover langkah bar atas (Quick Access, Open, Tours) dan pengaturan Crop terpotong di tepi layar karena Reactour menolak posisi bawah bila popover lebih lebar dari ruang di kanan target; posisi kini dihitung sendiri dan dijepit ke dalam jendela (`tourPosition.ts`). Teks tur disesuaikan: bar atas, panel Tools di kanan, tombol Open, toolbar di atas dokumen, tab View/Pages/Files (en-GB dan id-ID). Diuji: skrip Playwright menjalankan kedua tur sampai selesai di 1280×800 dan 800×600 (popover selalu di dalam layar); tooltip (i) Compress dan Split di layar; Undo tetap bisa diklik saat tooltipnya terbuka; pemindaian tombol tertutup untuk Add Text, Add Image, Sign, Annotate, Fill Form di kedua ukuran bersih; vitest 576/576 | `Tooltip.tsx`, `useTooltipPosition.ts`, `onboarding/tourPosition.ts`, `whatsNewStepsConfig.ts`, `userStepsConfig.ts`, translation.toml en-GB/id-ID |
| M47 | **Read Aloud menyorot kata, dan scrollbar ramping**. (1) Sorotan kuning Read Aloud dulu menutupi seluruh potongan teks PDF tempat kata yang dibaca berada, yang di dokumen Word/Chrome biasanya satu baris penuh, sehingga tampak diam sampai suara pindah baris. Kini sorotan dipersempit ke kata yang sedang diucapkan; posisinya dihitung dari lebar huruf (canvas `measureText`) di dalam potongan teks (`computeWordSpan` + test). (2) Scrollbar dokumen gaya Windows klasik menempel di scrollbar panel tool sehingga terlihat dobel (mis. di Mask data); semua scrollbar di dalam aplikasi kini ramping tanpa panah dan tanpa jalur (`::-webkit-scrollbar` di `:where(.muc-shell)`, specificity nol supaya `.no-scrollbar` tetap berlaku). Diperiksa tanpa perubahan: ke-49 tool di All tools terbuka dengan judulnya, tombol toolbar viewer (Search, Pan, Ruler, Rotate, Sidebar, Bookmarks, Attachments, Comments, Read Aloud), Pages, Files, Reader, Automate, Merge dua file. Catatan: Read Aloud memakai suara Windows yang terpasang; tanpa suara Bahasa Indonesia, teks dibaca dengan suara Inggris. Probe `/api/v1/proprietary/signatures` saat membuka Sign menjawab 500 (bagian komersial dihapus), lalu tanda tangan tersimpan di browser seperti seharusnya, tanpa notifikasi. Diuji: Playwright dengan suara dibisukan (12 posisi sorotan dalam 8 detik, dulu 2), pemindaian scrollbar, vitest 578/578 | `viewer/useViewerReadAloud.ts`, `viewer/readAloudHighlight.ts` + test, `styles/muc-ui.css` |

## 3. Simulasi Lokal (sebelum build)

Prasyarat: JDK 25 (portable cukup, mis. Temurin di `D:\Dana\tools\jdk-25.0.5.1+2`), Node.js 22+, Git.

```powershell
cd D:\Dana\code-project\mucpdf
.\scripts\muc\dev.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
```

Skrip ini setara `npm start`: backend jalan di `127.0.0.1:8080`, frontend (hot reload) di **http://127.0.0.1:5173**. Buka alamat kedua setelah backend siap (sekitar satu menit). `Ctrl+C` menghentikan keduanya.

Untuk mencoba **hasil build yang sama persis dengan versi laptop**:

```powershell
.\scripts\muc\package.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
& ".\build\muc\MUC PDF\MUC PDF.exe"          # browser terbuka ke http://127.0.0.1:8766
.\scripts\muc\runtime-test.ps1 -AppExe "build\muc\MUC PDF\MUC PDF.exe"
```

## 4. Build Otomatis (GitHub Actions)

Workflow `.github/workflows/build-windows.yml` berjalan di setiap push ke `muc-hardening`, atau manual lewat *Actions → Build MUC PDF (Windows) → Run workflow*. Push yang hanya mengubah dokumentasi tidak memicu build. Langkahnya:

1. Unit test MUC: `LocalOnlyRequestFilterTest`, `EndpointConfigurationMucTest`, `ApplicationPropertiesLogicTest`.
2. `scripts/muc/package.ps1`: build JAR mode core, cek JAR (tanpa kode komersial, frontend dan CSP ada), lalu `jpackage` dan ZIP.
3. `scripts/muc/runtime-test.ps1`: menjalankan `MUC PDF.exe` lalu memeriksa:
   - aplikasi menjawab di `127.0.0.1:8766`
   - halaman membawa CSP
   - rotasi PDF berhasil tanpa login
   - `Host` palsu, `Origin` asing, dan `Sec-Fetch-Site: cross-site` ditolak 403
   - port hanya terbuka di loopback
   - tidak ada koneksi ke alamat non-loopback selama 60 detik
   - `settings.yml` tersimpan di profil pengguna dengan `enableLogin: false`
   - di Edge headless: UI tampil, menerima PDF, tidak menghubungi host lain, tanpa pelanggaran CSP, tanpa error JavaScript (`scripts/muc/ui-check.cjs`)
   - alat yang dihapus (Timestamp, PDF ke Word) ditolak 403
   - OCR: gambar bertulisan Indonesia dijadikan PDF hasil scan, di-OCR dengan Tesseract bawaan, lalu teksnya bisa dibaca kembali
   - judul halaman, teks UI, dan metadata PDF hasil olahan berbunyi "MUC PDF"
4. ZIP dan `SHA256SUMS.txt` diterbitkan sebagai artifact (30 hari).

Action pihak ketiga dikunci ke commit SHA, workflow hanya berizin baca, dan tidak memakai secret.

## 5. Distribusi ke Laptop

1. Unduh artifact `muc-pdf-setup-<commit>` dari halaman run Actions, lalu cocokkan SHA-256 (`Get-FileHash`) dengan `SHA256SUMS.txt`.
2. Jalankan `MUC-PDF-Setup-<versi>.exe` (hak Administrator). Installer memasang ke `C:\Program Files\MUC PDF\`, membuat shortcut, dan memasang aturan Windows Firewall.
3. Pengguna membuka **MUC PDF** dari shortcut. Uninstall lewat Settings → Apps menghapus aplikasi beserta aturan firewall-nya.

`scripts/muc/firewall.ps1` tetap tersedia untuk memasang ulang aturan firewall secara manual.

## 6. Risiko dan Batasan yang Masih Ada

| Risiko / batasan | Penanganan |
|---|---|
| OCR jalur Tesseract saja: opsi deskew/clean/sidecar di UI diabaikan, halaman yang di-OCR menjadi gambar + lapisan teks (berkas bisa membesar), sekitar 5 detik per halaman | Pakai mode "skip-text" agar halaman yang sudah berteks tidak diproses ulang; OCRmyPDF hanya bila nanti benar-benar perlu |
| Alat yang membutuhkan program luar (Office, HTML/EPUB) dihapus di M20 | Bila nanti dibutuhkan: paketkan versi portabel program tersebut, keluarkan endpoint terkait dari `MUC_REMOVED_ENDPOINTS`, dan isi `system.customPaths.operations` |
| Kalau ada program lain yang kebetulan memakai port 8766, aplikasi menampilkan program itu (mesin lama dari crash dipakai ulang) | Belum pernah terjadi; bila dilaporkan, pindah ke port acak per peluncuran |
| Peluncuran butuh 10 sampai 20 detik (JVM start); selama itu splash MUC tampil | Diterima |
| Cek "sudah berjalan" hanya melihat apakah port 8766 terpakai | Bila bentrok dengan aplikasi lain, ganti port di `package.ps1` |
| Installer dan `MUC PDF.exe` belum ditandatangani (code signing), sehingga Windows SmartScreen bisa memberi peringatan | Gunakan sertifikat code signing perusahaan (`CSC_LINK`) saat tersedia |
| Teks upstream yang tidak lewat terjemahan dan belum tertangkap rename (mis. pesan error dari backend) masih bisa menyebut Stirling | Uji UI di CI menggagalkan build bila ada sebutan "Stirling" di halaman utama; laporkan bila terlihat di tempat lain |
| Font District Pro hanya subset Latin | Bahasa Arab/CJK memakai font sistem; cukup untuk bahasa Indonesia dan Inggris |
| 7 test `CertSignControllerTest` upstream gagal karena sertifikat fixture kedaluwarsa (26 Agustus 2026) | Bukan perubahan MUC; CI hanya menjalankan test MUC. Perbarui fixture saat rebase ke upstream yang lebih baru |
| Pembaruan upstream (keamanan PDFBox, Spring, Jetty) | Rebase `muc-hardening` ke tag upstream terbaru minimal tiap 3 bulan; konflik biasanya hanya di berkas pada bagian 2 |

## 7. Checklist Sebelum Distribusi

- [ ] Workflow GitHub Actions hijau (`RESULT: PASS` pada runtime test)
- [ ] SHA-256 ZIP dicatat pada formulir perubahan
- [ ] Uji manual: merge, split, compress, rotate, watermark, tanda tangan gambar
- [ ] Aturan firewall terpasang; `Get-NetFirewallRule -DisplayName "MUC PDF*"` menampilkan dua aturan
- [ ] DevTools browser (F12 → Network) tidak menampilkan request ke host selain `127.0.0.1`
