; Arkivon: Windows Firewall rules added by the installer and removed on uninstall.
; - The PDF engine and the OCR engine may not reach any other machine.
; - The app window may reach only the licence and update server (desktop/license-config.json):
;   its outbound rule blocks every other address. Block rules always win in Windows Firewall, so
;   "block everything except the server" is written as two blocked address ranges around it.
; The window talks to the engine over 127.0.0.1, which Windows Firewall does not filter.
; Installation is per machine (administrator), so netsh is allowed.
; package.ps1 checks that ARKIVON_SERVER_IP matches the serverUrl in license-config.json.

!define ARKIVON_SERVER_IP "49.128.190.104"
!define ARKIVON_OTHER_IPV4 "0.0.0.0-49.128.190.103,49.128.190.105-255.255.255.255"

!macro arkivonRule NAME DIR PROGRAM REMOTE
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${NAME}"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="${NAME}" dir=${DIR} action=block program="${PROGRAM}" remoteip=${REMOTE} enable=yes profile=any'
!macroend

!macro customInstall
  !insertmacro arkivonRule "Arkivon PDF Editor - block outbound" "out" "$INSTDIR\Arkivon PDF Editor.exe" "${ARKIVON_OTHER_IPV4}"
  ; every IPv6 address as two halves: netsh rejects "::/0" (rule silently missing in 2.9.2-arkivon.1)
  !insertmacro arkivonRule "Arkivon PDF Editor - block outbound IPv6" "out" "$INSTDIR\Arkivon PDF Editor.exe" "::/1,8000::/1"
  !insertmacro arkivonRule "Arkivon PDF Editor - block inbound" "in" "$INSTDIR\Arkivon PDF Editor.exe" "any"
  !insertmacro arkivonRule "Arkivon Engine - block outbound" "out" "$INSTDIR\resources\engine\Arkivon Engine.exe" "any"
  !insertmacro arkivonRule "Arkivon Engine - block inbound" "in" "$INSTDIR\resources\engine\Arkivon Engine.exe" "any"
  !insertmacro arkivonRule "Arkivon OCR - block outbound" "out" "$INSTDIR\resources\engine\tesseract\tesseract.exe" "any"
  !insertmacro arkivonRule "Arkivon OCR - block inbound" "in" "$INSTDIR\resources\engine\tesseract\tesseract.exe" "any"
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon PDF Editor - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon PDF Editor - block outbound IPv6"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon PDF Editor - block inbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon Engine - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon Engine - block inbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon OCR - block outbound"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Arkivon OCR - block inbound"'
!macroend
