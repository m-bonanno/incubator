; What is changed of electron-builder's own installer: docs/adr/0011-an-installer-for-windows.md.

!macro customHeader
  LangString stillOpen 1033 "Monster Oven is open, or the computer is still closing it. If it is open, close it: if Claude is at work, let it finish first. Then press Retry. After closing it can take a few minutes."
  LangString stillOpen 1040 "Monster Oven è aperto, o il computer lo sta ancora chiudendo. Se è aperto, chiudilo: se Claude sta lavorando, prima lascialo finire. Poi premi Riprova. Dopo la chiusura può volerci qualche minuto."
!macroend

; Of the installer and of the removal. Its own way ends an app that is open, whatever it is doing.
; Windows lets nobody write on a program that runs. One that was just closed can need some seconds,
; and minutes on a computer at work (issue 100): so the message names that too.
!macro customCheckAppRunning
  ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    StrCpy $R1 0
    ${Do}
      ClearErrors
      FileOpen $R0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" a
      ${IfNot} ${Errors}
        FileClose $R0
        ${ExitDo}
      ${EndIf}
      IntOp $R1 $R1 + 1
      ${If} $R1 < 20
        Sleep 250
      ${ElseIf} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(stillOpen)" /SD IDCANCEL IDCANCEL`
        SetErrorLevel 2
        Quit
      ${EndIf}
    ${Loop}
  ${EndIf}
!macroend

; It keeps a copy of itself for an updater that is not used here, as large as the installer.
!macro customInstall
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  ${StdUtils.GetParentPath} $R0 "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$R0"
!macroend
