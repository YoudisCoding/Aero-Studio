; AERO Studio IDE v1.0.0 — Windows x64 NSIS Installer
Unicode True

!define PRODUCT_NAME "AERO Studio IDE"
!define PRODUCT_SHORT "AEROStudio"
!define PRODUCT_VERSION "1.0.0"
!define PRODUCT_PUBLISHER "AERO Language Project"
!define PRODUCT_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCT_SHORT}"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "..\dist\AERO-Studio-${PRODUCT_VERSION}-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\AERO\aero-ide"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true

!define MUI_ICON "..\aero-studio.ico"
!define MUI_UNICON "..\aero-studio.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "AERO Studio IDE ${PRODUCT_VERSION} Kurulumu"
!define MUI_WELCOMEPAGE_TEXT "Bu kurulum bilgisayarınıza AERO (.ar, .arl, .arh, .arc) için özel geliştirilen AERO Studio IDE kod editörünü kuracaktır."
!define MUI_FINISHPAGE_RUN "$INSTDIR\aero-studio.cmd"
!define MUI_FINISHPAGE_RUN_TEXT "AERO Studio IDE'yi şimdi başlat"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "..\LICENSE"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "English"

Section "AERO Studio IDE" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "..\server.js"
  File "..\aero-studio.cmd"
  File "..\aero-studio.ico"
  File "..\README.md"
  File "..\LICENSE"

  SetOutPath "$INSTDIR\assets"
  File "..\assets\aero-studio-logo.png"

  SetOutPath "$INSTDIR\public"
  File "..\public\*.html"
  File "..\public\*.css"
  File "..\public\*.js"

  SetOutPath "$INSTDIR\public\icons"
  File "..\public\icons\*.ico"

  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall-Studio.exe"

  CreateShortCut "$DESKTOP\AERO Studio IDE.lnk" "$INSTDIR\aero-studio.cmd" "" "$INSTDIR\aero-studio.ico" 0 SW_SHOWMINIMIZED "" "AERO Studio IDE"
  CreateDirectory "$SMPROGRAMS\AERO Studio"
  CreateShortCut "$SMPROGRAMS\AERO Studio\AERO Studio IDE.lnk" "$INSTDIR\aero-studio.cmd" "" "$INSTDIR\aero-studio.ico" 0 SW_SHOWMINIMIZED
  CreateShortCut "$SMPROGRAMS\AERO Studio\AERO Studio Kaldır.lnk" "$INSTDIR\Uninstall-Studio.exe"

  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayName" "${PRODUCT_NAME} ${PRODUCT_VERSION}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayVersion" "${PRODUCT_VERSION}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "Publisher" "${PRODUCT_PUBLISHER}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayIcon" "$INSTDIR\aero-studio.ico"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall-Studio.exe"'
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\AERO Studio IDE.lnk"
  RMDir /r "$SMPROGRAMS\AERO Studio"
  DeleteRegKey HKCU "${PRODUCT_UNINST_KEY}"
  RMDir /r "$INSTDIR\public"
  RMDir /r "$INSTDIR\assets"
  Delete "$INSTDIR\server.js"
  Delete "$INSTDIR\aero-studio.cmd"
  Delete "$INSTDIR\aero-studio.ico"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\Uninstall-Studio.exe"
  RMDir "$INSTDIR"
SectionEnd
