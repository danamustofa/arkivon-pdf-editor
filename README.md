<p align="left">
  <img src="frontend/public/arkivon-logo/StirlingPDFLogoBlackText.svg" width="280" alt="Arkivon PDF Editor">
</p>

# Arkivon PDF Editor

**PDF tools that run entirely on your own computer.** Arkivon PDF Editor is a Windows desktop application with a subscription licence. It works without a login or an account, and it does not send files anywhere.

[Download and install](#download-and-install) · [About and licences](#about-and-licences) · [Hardening notes](MUC-HARDENING.md)

> Arkivon PDF Editor is built on [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF) (MIT licence). It is not affiliated with or endorsed by Stirling PDF Inc.

![Arkivon PDF Editor home screen with the tool list and upload area](docs/screenshot-tools.png)

## Features

| Group | Tools |
|---|---|
| Pages | Merge, split (by page, size, count, chapters or sections, and automatic split), rotate, crop, reorder, remove pages, remove blank pages, extract pages, page numbers, adjust page size and scale, multi-page layout, booklet, PDF to a single large page, PDF Multi Tool |
| Security | Add and remove passwords, change permissions, watermark, stamp, redact (manual and automatic), sanitise, flatten, unlock PDF forms |
| Signing | Draw or type a signature, sign with a certificate, remove a certificate signature, validate a signature |
| Mask Data | Hides confidential data (NIK, NPWP, NITKU, tax invoice numbers, NOP PBB, NTPN, client, company and personal names, and more) before a PDF is shared, see [Mask Data](#mask-data) |
| Compression | Shrinks PDFs for document submissions, see [Compression](#compression) |
| OCR | Makes scanned PDFs searchable and copyable, in Indonesian and English (Tesseract included) |
| Conversion | PDF to and from images, JSON and CBZ; PDF to text, CSV and video |
| Editing | Text editor (alpha), add text, add images, annotate, fill forms, remove annotations, remove images, adjust colours and contrast, overlay PDFs, add attachments |
| Information | Compare two PDFs, get all info on a PDF, change metadata, edit the table of contents, extract images |
| Automation | Automate (chain several tools and save them as a template), auto rename files by their content |

The interface is available in Indonesian and English. It has a light theme only, in the Arkivon colours (navy `#1B3558`, blue `#3274A6`) with the Plus Jakarta Sans font.

Some features were left out on purpose:

- Conversions to or from Office (Word, Excel, PowerPoint, RTF), HTML, URL, Markdown, EPUB, email, XML, PDF/A and vector formats.
- PDF timestamping, because it contacts an outside server.
- Repair, scanner effect, colour replacement and JavaScript viewing.
- Developer tools and API documentation, dark mode, scanning from a phone, and Japanese, Korean and Chinese fonts for watermarks, stamps and the text editor.

## Compression

The **Compress** tool has its own compression engine and does not use Ghostscript. Levels 1 to 9 are available, and level 5 is the default.

- Unused layers are removed. Files that have been watermarked or merged many times can carry hundreds of thousands of layer definitions that nothing refers to. The page appearance, bookmarks, accessibility tags and metadata stay as they were.
- Images are recompressed at their original resolution, so the text in scanned documents stays sharp. Only the JPEG quality is lowered.
- Vector pages without real text (for example a tax return where the characters are drawn as lines) are rendered at 150 dpi into lossless 16-colour images. Pages that contain real text are left alone.
- A change is kept only when it makes the file smaller, and the page count never changes.
- Image and page work runs in parallel on the CPU cores, while the output stays identical to a single-threaded run.

| Test file | Original | Level 5 | Level 9 |
|---|---|---|---|
| Scanned document, 286 pages | 31.04 MB | 10.65 MB (−66%) | 8.72 MB (−72%) |
| Vector tax return, 206 pages | 46.90 MB | 21.01 MB (−55%) | 18.55 MB (−60%) |

## Mask Data

The **Mask Data** tool (in the *Recommended* group) hides confidential data before a PDF is shared.

- It looks for NIK (checked against the province code and date of birth), 15 and 16 digit NPWP, NITKU, tax invoice numbers, NOP PBB, NTPN, billing codes, NIB, bank account numbers, email addresses and phone numbers. It also finds company names from legal forms such as PT, CV, UD, Tbk, Persero, Ltd and Pte Ltd, and personal names that follow a salutation or title (Bapak, Ibu, Dr.), follow a label (Nama, Direktur, a.n.), or come before a degree (S.E., M.Ak., BKP). Client names typed in for the current job are masked as well, and the tool does not store them.
- Three styles are available: a black box (the default), a replacement label such as `[NPWP-1]` where equal values get the same label, or a partial mask (`3175••••••••0001`).
- **Scan** lists every match by page before anything is masked, and you can untick the matches that should stay visible.
- The data is removed, not just covered. The original characters are deleted from the PDF content, and the tool also cleans the metadata, bookmarks, attachments, comments, form fields and tags. Other text can still be selected.
- For scanned PDFs, run the Automate template **Mask Data Klien (scan)**, which runs OCR and then Mask Data. Pages whose text came from a scan are turned into images, so the numbers in the scanned image are removed too.

## Privacy and security

- The application listens only on `127.0.0.1` and cannot be reached from another computer.
- There is no analytics or tracking. These are disabled in the code, not only in the settings.
- The only connections to the internet are the licence check and the update check, both to the Arkivon server and both made by the desktop window itself (the app page and the PDF engine stay offline). The licence check sends the licence key, a SHA-256 hash of the Windows machine ID, the computer name, the Windows version and the app version. Documents are never sent.
- A Content Security Policy makes the browser refuse connections to any host other than the application itself.
- Requests from other websites open in the browser (DNS rebinding, cross-site) are rejected.
- The application window (Electron) is hardened: no Node.js in the page, sandboxing, locked navigation, and every request that does not go to the local machine is cancelled.
- The installer adds Windows Firewall rules: the PDF engine and `tesseract.exe` are fully blocked, and `Arkivon PDF Editor.exe` may reach only the Arkivon server.
- Every build runs automated tests: runtime checks of the engine (including OCR and compression) and of the desktop application, including a check that it makes no outbound connections.

## Licence

Without an active licence the app is read-only: PDFs can be opened and read, and every tool is locked. A licence is activated under **Settings → Licence**.

- The PDF engine checks the licence itself (an Ed25519-signed token bound to this computer), so starting the engine on its own does not unlock the tools.
- The app works offline for up to 14 days after its last check, then it needs a connection once.
- **Release this computer** frees the licence for another computer.

## Download and install

Arkivon PDF Editor installs like any other Windows application. Java, Tesseract and a browser are all bundled in the installer, so you do not need to install them separately.

| Requirement | |
|---|---|
| System | Windows 10 or 11, 64-bit |
| Disk space | about 700 MB once installed (the installer is about 300 MB) |
| Permissions | Administrator, during installation only |

1. Run `Arkivon-PDF-Editor-Setup-<version>.exe` and follow the wizard. The default folder is `C:\Program Files\Arkivon PDF Editor\`, and you can change it.
2. The installer creates an **Arkivon PDF Editor** shortcut on the Desktop and in the Start Menu, and adds the Windows Firewall rules that block the application's network traffic.
3. The installer is not yet code-signed, so Windows SmartScreen may show "Windows protected your PC". Check the SHA-256 against `SHA256SUMS.txt` first, then choose **More info → Run anyway**.

Open **Arkivon PDF Editor** from the shortcut. The splash screen stays up while the PDF engine starts (about 10 to 20 seconds), and then the application opens in its own window. Closing the window also stops the engine, so no process is left running in the background.

The window opens at a **4:3** size instead of full screen, which makes it easy to drag and drop files from other applications. You can change this under **Settings → General → Window size** (4:3, 16:9 or Full screen).

Updates are downloaded in the background and installed when the app closes (or right away after **Restart now**). Running the installer of a new version also works. To uninstall, go to **Settings → Apps → Arkivon PDF Editor → Uninstall**. The firewall rules are removed too. User settings in `%LOCALAPPDATA%\Arkivon` are kept, and you can delete them by hand.

## For developers

Requirements: JDK 25, Node.js 22 or later, Git, 7-Zip.

```powershell
# local run (like npm start): open http://127.0.0.1:5173
.\scripts\arkivon\dev.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"

# desktop window against the dev server above (second terminal)
cd desktop; npm install; $env:ARKIVON_URL = "http://127.0.0.1:5173"; npm start

# build the installer, then test the engine and the desktop app
.\scripts\arkivon\package.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
.\scripts\arkivon\runtime-test.ps1 -AppExe "build\arkivon\Arkivon Engine\Arkivon Engine.exe"
.\scripts\arkivon\desktop-test.ps1 -DesktopExe "build\arkivon\desktop\win-unpacked\Arkivon PDF Editor.exe"
```

If `npm ci` fails while downloading Chrome for Puppeteer, set `PUPPETEER_SKIP_DOWNLOAD=true`; that browser is not needed to run or test the app.

The GitHub Actions workflow (`.github/workflows/build-windows.yml`) runs only when started by hand (**Actions → Run workflow**). It asks for a new release number (for example `arkivon.2`), builds and tests the installer on a Windows runner, and uploads the release files to the server's staging folder over SFTP (secrets `ARKIVON_DEPLOY_KEY` and `ARKIVON_KNOWN_HOSTS`). Publishing stays a manual step on the server: `php artisan arkivon:release:publish <version>`. Without a licence on the runner, the tool checks of the runtime test are skipped; run them on a licensed computer.

## About and licences

- In the application, the "Based on Stirling-PDF" section and the licence list under **Settings → About & licences** are blurred. The **Open licences** button reveals them after Windows administrator approval. All licence texts are also included as files in the `licenses\` folder of the installation.
- **Based on Stirling-PDF 2.9.2**, © 2025 Stirling PDF Inc., released under the [MIT License](LICENSE). The Stirling-PDF copyright notice and licence text are kept and are also shown in the application.
- This fork contains only the MIT-licensed parts. The commercially licensed Stirling-PDF folders (`app/proprietary`, `engine`, `frontend/src/proprietary`, `frontend/src/desktop`, `frontend/src/saas`) have been removed.
- **Plus Jakarta Sans** is licensed under the SIL Open Font License 1.1 (`licenses\OFL-PlusJakartaSans.txt`).
- **Tesseract OCR** 5.4.0 and its language data are licensed under the Apache License 2.0 (the licence is included in the `tesseract\licenses\` folder of the application).
- Other third-party components and their licences are listed on the About page of the application.
- The Arkivon name and logo belong to Arkivon.
