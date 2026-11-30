; MUC: the installer blocks all network traffic of MUC PDF Editor and its engine (Windows Firewall).
; The window talks to the engine over 127.0.0.1, which Windows Firewall does not filter, so the
; app keeps working while every connection to another machine is blocked. Rules are removed on
; uninstall. Installation is per machine (administrator), so netsh is allowed.

!macro mucpdfRule NAME DIR PROGRAM
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${NAME}"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="${NAME}" dir=${DIR} action=block program="${PROGRAM}" enable=yes profile=any'
!macroend

!macro customInstall
  ; rules of the app's former name "MUC PDF" (2.9.2-muc.1), if its uninstaller left them
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF - block inbound"'
  !insertmacro mucpdfRule "MUC PDF Editor - block outbound" "out" "$INSTDIR\MUC PDF Editor.exe"
  !insertmacro mucpdfRule "MUC PDF Editor - block inbound" "in" "$INSTDIR\MUC PDF Editor.exe"
  !insertmacro mucpdfRule "MUC PDF Engine - block outbound" "out" "$INSTDIR\resources\engine\MUC PDF Engine.exe"
  !insertmacro mucpdfRule "MUC PDF Engine - block inbound" "in" "$INSTDIR\resources\engine\MUC PDF Engine.exe"
  !insertmacro mucpdfRule "MUC PDF OCR - block outbound" "out" "$INSTDIR\resources\engine\tesseract\tesseract.exe"
  !insertmacro mucpdfRule "MUC PDF OCR - block inbound" "in" "$INSTDIR\resources\engine\tesseract\tesseract.exe"
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF Editor - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF Editor - block inbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF Engine - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF Engine - block inbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF OCR - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MUC PDF OCR - block inbound"'
!macroend
