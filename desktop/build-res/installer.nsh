; Arkivon: the installer blocks all network traffic of Arkivon PDF Editor and its engine (Windows Firewall).
; The window talks to the engine over 127.0.0.1, which Windows Firewall does not filter, so the
; app keeps working while every connection to another machine is blocked. Rules are removed on
; uninstall. Installation is per machine (administrator), so netsh is allowed.

!macro mucpdfRule NAME DIR PROGRAM
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${NAME}"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="${NAME}" dir=${DIR} action=block program="${PROGRAM}" enable=yes profile=any'
!macroend

!macro customInstall
  !insertmacro mucpdfRule "Arkivon PDF Editor - block outbound" "out" "$INSTDIR\Arkivon PDF Editor.exe"
  !insertmacro mucpdfRule "Arkivon PDF Editor - block inbound" "in" "$INSTDIR\Arkivon PDF Editor.exe"
  !insertmacro mucpdfRule "Arkivon Engine - block outbound" "out" "$INSTDIR\resources\engine\Arkivon Engine.exe"
  !insertmacro mucpdfRule "Arkivon Engine - block inbound" "in" "$INSTDIR\resources\engine\Arkivon Engine.exe"
  !insertmacro mucpdfRule "Arkivon OCR - block outbound" "out" "$INSTDIR\resources\engine\tesseract\tesseract.exe"
  !insertmacro mucpdfRule "Arkivon OCR - block inbound" "in" "$INSTDIR\resources\engine\tesseract\tesseract.exe"
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon PDF Editor - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon PDF Editor - block inbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon Engine - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon Engine - block inbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon OCR - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon OCR - block inbound"'
!macroend
