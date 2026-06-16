@echo off
setlocal
title llama.cpp GUI - Intel Arc A770 (SYCL)

set "BASE=%~dp0"
set "BASE=%BASE:~0,-1%"

if exist "%BASE%\llama-gui-electron\dist\llama-gui\electron.exe" (
    echo Launching llama.cpp GUI [portable]...
    start "" "%BASE%\llama-gui-electron\dist\llama-gui\electron.exe" "%BASE%\llama-gui-electron\dist\llama-gui\resources\app" --no-sandbox
) else if exist "%BASE%\llama-gui-electron\node_modules\electron\dist\electron.exe" (
    echo Launching llama.cpp GUI [dev mode]...
    start "" "%BASE%\llama-gui-electron\node_modules\electron\dist\electron.exe" "%BASE%\llama-gui-electron" --no-sandbox
) else (
    echo [ERROR] Electron not found.
    echo Run: cd llama-gui-electron ^&^& npm install
    pause
)
