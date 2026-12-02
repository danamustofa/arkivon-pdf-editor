<p align="left">
  <img src="docs/muc/logo-muc-consulting.png" width="220" alt="MUC Consulting">
</p>

# MUC PDF Editor

[![Build MUC PDF Editor (Windows)](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml/badge.svg)](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml)

**The internal PDF tool of MUC Consulting (PT Multi Utama Consultindo).** It is a Windows desktop application that employees install from a setup file. It runs entirely on their own laptop, without a login or an account, and it does not send files anywhere.

**[Download the latest installer](#download-and-install)** · [About and licences](#about-and-licences) · [Security notes](MUC-HARDENING.md)

> **For internal use at MUC Consulting only.** MUC PDF Editor is built on [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF) (MIT licence) and adapted to the internal needs of MUC Consulting. It is not distributed outside the company, and it is not affiliated with or endorsed by Stirling PDF Inc.

![MUC PDF Editor home screen with the tool list and upload area](docs/muc/screenshot-tools.png)

## Features

| Group | Tools |
|---|---|
| Pages | Merge, split, rotate, delete and reorder pages, crop, page numbers, booklet, PDF Multi Tool |
| Security | Password, permissions, watermark, stamp, redact, sanitize, flatten, signatures and certificates, signature validation |
| Conversion | PDF to and from images, PDF to text, CSV, Markdown, JSON, CBZ |
| OCR | Makes scanned PDFs searchable and copyable, in Indonesian and English (Tesseract included) |
| Compression | Shrinks PDFs for document submissions, see [Compression](#compression) |
| Mask Data | Hides client data (NIK, NPWP, NITKU, tax invoice numbers, NOP PBB, NTPN, client, company and personal names, and more) before a PDF is shared, see [Mask Data](#mask-data) |
| Other | Compare, edit metadata, attachments, form filling, table of contents, text editor (alpha), Automate |

The interface is available in Indonesian and English. It has a light theme only and follows the MUC Consulting colour and typography guidelines (Submarine Blue, District Pro).

Some features were left out on purpose: Office conversion (Word, Excel, PowerPoint), HTML, URL and EPUB to PDF, PDF timestamping (it contacts an outside server), developer tools, dark mode, scanning from a phone, and Japanese, Korean and Chinese fonts for watermarks, stamps and the text editor.

## Compression

The **Compress** tool uses a compression engine adapted from microPDF, an internal MUC project. It does not use Ghostscript. Levels 1 to 9 are available, and level 5 is the default.

- Unused layers are removed. Files that have been watermarked or merged many times can carry hundreds of thousands of layer definitions that nothing refers to. The page appearance, bookmarks, accessibility tags and metadata stay as they were.
- Images are recompressed at their original resolution, so the text in scanned documents stays sharp. Only the JPEG quality is lowered. Level 5 matches the "Balanced" preset in microPDF.
- Vector pages without real text (for example a tax return where the characters are drawn as lines) are rendered at 150 dpi into lossless 16-colour images. Pages that contain real text are left alone.
- A change is kept only when it makes the file smaller, and the page count never changes.
- Image and page work runs in parallel on the CPU cores, while the output stays identical to a single-threaded run.

| Test file | Original | Level 5 | Level 9 |
|---|---|---|---|
| Scanned document, 286 pages | 31.04 MB | 10.65 MB (−66%) | 8.72 MB (−72%) |
| Vector tax return, 206 pages | 46.90 MB | 21.01 MB (−55%) | 18.55 MB (−60%) |

## Mask Data

The **Mask Data** tool (in the *Recommended* group) hides confidential client data before a PDF is shared.

- It looks for NIK (checked against the province code and date of birth), 15 and 16 digit NPWP, NITKU, tax invoice numbers, NOP PBB, NTPN, billing codes, NIB, bank account numbers, email addresses and phone numbers. It also finds company names from legal forms such as PT, CV, UD, Tbk, Persero, Ltd and Pte Ltd (MUC's own name is never masked), and personal names that follow a salutation or title (Bapak, Ibu, Dr.), follow a label (Nama, Direktur, a.n.), or come before a degree (S.E., M.Ak., BKP). Client names typed in for the current job are masked as well, and the tool does not store them.
- Three styles are available: a black box (the default), a replacement label such as `[NPWP-1]` where equal values get the same label, or a partial mask (`3175••••••••0001`).
- **Scan** lists every match by page before anything is masked, and you can untick the matches that should stay visible.
- The data is removed, not just covered. The original characters are deleted from the PDF content, and the tool also cleans the metadata, bookmarks, attachments, comments, form fields and tags. Other text can still be selected.
- For scanned PDFs, run the Automate template **Mask Data Klien (scan)**, which runs OCR and then Mask Data. Pages whose text came from a scan are turned into images, so the numbers in the scanned image are removed too.

## Privacy and security

- The application listens only on `127.0.0.1` and cannot be reached from another computer.
- There is no analytics, tracking or update check. These are disabled in the code, not only in the settings.
- A Content Security Policy makes the browser refuse connections to any host other than the application itself.
- Requests from other websites open in the browser (DNS rebinding, cross-site) are rejected.
- The application window (Electron) is hardened the same way as the MUC Tad build: no Node.js in the page, sandboxing, locked navigation, and every request that does not go to the local machine is cancelled.
- The installer adds Windows Firewall rules that block all network traffic for `MUC PDF Editor.exe`, the PDF engine and `tesseract.exe`.
- Every build runs automated tests: runtime checks of the engine (including OCR and compression) and of the desktop application, including a check that it makes no outbound connections.

Each change is described in detail in [MUC-HARDENING.md](MUC-HARDENING.md).

## Download and install

MUC PDF Editor installs like any other Windows application. Java, Tesseract and a browser are all bundled in the installer, so you do not need to install them separately.

| Requirement | |
|---|---|
| System | Windows 10 or 11, 64-bit |
| Disk space | about 700 MB once installed (the installer is about 300 MB) |
| Permissions | Administrator, during installation only |

### Downloading the installer

1. Open the [MUC PDF Editor build list](https://github.com/mucitdev-source/stirling-muc/actions/workflows/build-windows.yml) (GitHub login required) and select the most recent run with a green check mark.
2. Under **Artifacts**, download `muc-pdf-editor-setup-<commit>`. GitHub delivers it as a ZIP file. Extract it to get `MUC-PDF-Editor-Setup-<version>.exe` and `SHA256SUMS.txt`. Artifacts are kept for 30 days.
3. Check that the file is complete and genuine. The output of this command must match the value in `SHA256SUMS.txt`:
   ```powershell
   Get-FileHash .\MUC-PDF-Editor-Setup-*.exe -Algorithm SHA256
   ```

### Installing

1. Run `MUC-PDF-Editor-Setup-<version>.exe` and follow the wizard. The default folder is `C:\Program Files\MUC PDF Editor\`, and you can change it.
2. The installer creates a **MUC PDF Editor** shortcut on the Desktop and in the Start Menu, and adds the Windows Firewall rules that block the application's network traffic.
3. The installer is not yet signed with a company certificate, so Windows SmartScreen may show "Windows protected your PC". Once the SHA-256 matches, choose **More info → Run anyway**.

### Using the application

Open **MUC PDF Editor** from the shortcut. The MUC splash screen stays up while the PDF engine starts (about 10 to 20 seconds), and then the application opens in its own window. Closing the window also stops the engine, so no process is left running in the background.

The window opens at a **4:3** size instead of full screen, which makes it easy to drag and drop files from other applications. You can change this under **Settings → General → Window size** (4:3, 16:9 or Full screen). If you resize the window by dragging its edges, that size is remembered for the next launch. To move the window, drag the thin strip along the top.

### Updating and uninstalling

- To update, run the installer of the new version. It replaces the old version automatically.
- If you have "MUC PDF" (version 2.9.2-muc.1), just run the MUC PDF Editor installer. It removes the old version automatically and keeps your recent files, language and settings. If the wizard suggests the old folder `C:\Program Files\MUC PDF\`, you can keep it or choose another one.
- To uninstall, go to **Settings → Apps → MUC PDF Editor → Uninstall**. The firewall rules are removed too. User settings in `%LOCALAPPDATA%\MUC-PDF` are kept, and you can delete them by hand.

## For developers

Requirements: JDK 25, Node.js 22 or later, Git, 7-Zip.

```powershell
# local run (like npm start): open http://127.0.0.1:5173
.\scripts\muc\dev.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"

# desktop window against the dev server above (second terminal)
cd desktop; npm install; $env:MUCPDF_URL = "http://127.0.0.1:5173"; npm start

# build the installer, then test the engine and the desktop app
.\scripts\muc\package.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
.\scripts\muc\runtime-test.ps1 -AppExe "build\muc\MUC PDF Engine\MUC PDF Engine.exe"
.\scripts\muc\desktop-test.ps1 -DesktopExe "build\muc\desktop\win-unpacked\MUC PDF Editor.exe"
```

Every push to `muc-hardening` is built and tested on GitHub Actions (`.github/workflows/build-windows.yml`).

## About and licences

![Settings, About & licences in MUC PDF Editor](docs/muc/screenshot-about.png)

- In the application, the "Based on Stirling-PDF" section and the licence list under **Settings → About & licences** are blurred. The **Open licences** button reveals them after Windows administrator approval (the same prompt as "Run as administrator"). All licence texts are also included as files in the `licenses\` folder of the installation.
- **Based on Stirling-PDF 2.9.2**, © 2025 Stirling PDF Inc., released under the [MIT License](LICENSE). MUC Consulting adapted it to its internal needs: unneeded tools were removed, it runs offline without an account, OCR covers Indonesian and English, compression is tuned for document submissions, and the interface follows the MUC identity. The Stirling-PDF copyright notice and licence text are kept and are also shown in the application (**Settings → About & licences**).
- This fork contains only the MIT-licensed parts. The commercially licensed Stirling-PDF folders (`app/proprietary`, `engine`, `frontend/src/proprietary`, `frontend/src/desktop`, `frontend/src/saas`) have been removed.
- **Tesseract OCR** 5.4.0 and its language data are licensed under the Apache License 2.0 (the licence is included in the `tesseract\licenses\` folder of the application).
- Other third-party components and their licences are listed on the About page of the application.
- The MUC Consulting logo and visual identity belong to PT Multi Utama Consultindo.

## Maintainer

MUC PDF Editor is maintained as a downstream fork of Stirling-PDF for MUC Consulting by **Dana Mustofa Alhasyimi** (IT Support, PT Multi Utama Consultindo). Report problems and request changes through [IT Support MUC](https://it-support.mucsystem.net/).
