; What the Windows installer does beyond electron-builder's own (package.json, nsis.include).
;
; On uninstalling, and only then (not when an update replaces this copy:
; ${isUpdated}), what Crumpet Browser put outside its own folder goes too:
; the login item that "Open when Windows starts" made, which would start
; nothing, and the Start menu's folder of web apps, whose shortcuts would
; open nothing. The data folder (%LOCALAPPDATA%\crumpet-browser: settings,
; sign-ins, kept passwords) is left, as electron-builder leaves it, so a
; copy installed again finds it; deleting it is the person's choice.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "io.github.oncrumpet.browser"
    RMDir /r "$APPDATA\Microsoft\Windows\Start Menu\Programs\Crumpet Browser apps"
  ${endIf}
!macroend
