@echo off
setlocal enabledelayedexpansion
title Building llama.cpp GUI

set "PROJECT_DIR=%~dp0"
set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"

echo ========================================
echo   llama.cpp GUI for Intel Arc A770
echo   Blazor WASM + Electron
echo ========================================
echo.

:: Step 0: Clean wwwroot staging artifacts (prevents build conflicts)
echo [0/4] Cleaning staging artifacts...
if exist "%PROJECT_DIR%\wwwroot\_framework" (
    rmdir /s /q "%PROJECT_DIR%\wwwroot\_framework"
    echo   cleaned _framework
)
if exist "%PROJECT_DIR%\wwwroot\css" (
    :: keep css, delete only publish artifacts
    del /q "%PROJECT_DIR%\wwwroot\*.br" 2>nul
    del /q "%PROJECT_DIR%\wwwroot\*.gz" 2>nul
    del /q "%PROJECT_DIR%\wwwroot\favicon.png" 2>nul
    del /q "%PROJECT_DIR%\wwwroot\icon-192.png" 2>nul
    del /q "%PROJECT_DIR%\wwwroot\llama-gui-electron.styles.css.*" 2>nul
)
echo   [OK] clean

:: Step 1: Publish Blazor WASM
echo [1/4] Publishing Blazor WebAssembly...
cd /d "%PROJECT_DIR%"
rmdir /s /q "%PROJECT_DIR%\obj" 2>nul
rmdir /s /q "%PROJECT_DIR%\bin" 2>nul
dotnet publish -c Release -o publish_output >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Blazor build failed!
    pause
    exit /b 1
)
echo   [OK] Blazor published

:: Step 2: Stage wwwroot for Electron
echo [2/4] Staging wwwroot...
if exist "%PROJECT_DIR%\wwwroot\_framework" (
    rmdir /s /q "%PROJECT_DIR%\wwwroot\_framework"
)
xcopy /e /i /q /y "%PROJECT_DIR%\publish_output\wwwroot\*" "%PROJECT_DIR%\wwwroot\" >nul
:: Fix base href for Electron file:// protocol
powershell -NoProfile -Command "(gc '%PROJECT_DIR%\wwwroot\index.html') -replace '<base href=\"/\" />','<base href=\"./\" />' | Out-File -Encoding UTF8 '%PROJECT_DIR%\wwwroot\index.html'"
echo   [OK] wwwroot staged

:: Step 3: Assemble portable package
echo [3/4] Assembling portable package...
set "DIST=%PROJECT_DIR%\dist\llama-gui"
if exist "%DIST%" rmdir /s /q "%DIST%"

mkdir "%DIST%\resources\app" 2>nul
mkdir "%DIST%\resources\b9670-sycl" 2>nul

xcopy /e /i /q /y "%PROJECT_DIR%\node_modules\electron\dist\*" "%DIST%\" >nul 2>nul

copy /y "%PROJECT_DIR%\main.js" "%DIST%\resources\app\" >nul
copy /y "%PROJECT_DIR%\preload.js" "%DIST%\resources\app\" >nul
copy /y "%PROJECT_DIR%\package.json" "%DIST%\resources\app\" >nul
xcopy /e /i /q /y "%PROJECT_DIR%\wwwroot" "%DIST%\resources\app\wwwroot\" >nul

copy /y "%PROJECT_DIR%\..\b9670-sycl\*.exe" "%DIST%\resources\b9670-sycl\" >nul
copy /y "%PROJECT_DIR%\..\b9670-sycl\*.dll" "%DIST%\resources\b9670-sycl\" >nul
copy /y "%PROJECT_DIR%\..\b9670-sycl\*.spv" "%DIST%\resources\b9670-sycl\" >nul 2>nul

echo @echo off> "%DIST%\launch.bat"
echo start "" "%%~dp0electron.exe" "%%~dp0resources\app">> "%DIST%\launch.bat"

echo   [OK] Package assembled

:: Step 4: Verify
echo [4/4] Verifying...
if exist "%DIST%\electron.exe" (echo   [OK] electron.exe) else (echo   [FAIL] electron.exe MISSING)
if exist "%DIST%\resources\b9670-sycl\llama-server.exe" (echo   [OK] llama-server.exe) else (echo   [FAIL] llama-server.exe MISSING)

echo.
echo ========================================
echo   Build Complete!
echo   Output: dist\llama-gui\
echo   Launch: launch.bat
echo ========================================
echo.
pause
