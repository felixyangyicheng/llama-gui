@echo off
setlocal enabledelayedexpansion
title llama.cpp GUI Setup — Intel Arc A770

echo.
echo ╔══════════════════════════════════════════════════════╗
echo ║     llama.cpp GUI — Intel Arc A770 Setup           ║
echo ║     一键初始化：SYCL 环境 + 模型路径 + 依赖          ║
echo ╚══════════════════════════════════════════════════════╝
echo.

set "BASE=%~dp0"
set "BASE=%BASE:~0,-1%"
set "LLAMA_DIR=%BASE%\..\b9670-sycl"

:: ── Step 1: Check Intel GPU ────────────────────────────
echo [1/6] 检测 Intel Arc GPU...
set GPU_OK=0
for /f "tokens=*" %%i in ('where /R "%ProgramFiles%" "igfxcmrt64.dll" 2^>nul ^|^| echo NONE') do (
    if not "%%i"=="NONE" set GPU_OK=1
)
:: Also check via dxdiag-like approach
if %GPU_OK%==0 (
    echo   [WARN] 未检测到 Intel 显卡驱动，请确保已安装 Intel Arc 驱动
) else (
    echo   [OK] Intel GPU 驱动已安装
)

:: ── Step 2: Download llama.cpp SYCL ────────────────────
echo [2/6] 检查 llama.cpp SYCL 后端...
if exist "%LLAMA_DIR%\llama-server.exe" (
    echo   [OK] llama.cpp SYCL 已存在
    goto :skip_llama_dl
)

echo   正在从 GitHub 下载最新 SYCL 版本...
echo   这可能需要几分钟（~300MB）...

:: Get latest release tag
powershell -NoProfile -Command ^
    "$r=Invoke-RestMethod 'https://api.github.com/repos/ggml-org/llama.cpp/releases/latest';" ^
    "$tag=$r.tag_name;" ^
    "$url='https://github.com/ggml-org/llama.cpp/releases/download/'+$tag+'/llama-'+$tag+'-bin-win-sycl-x64.zip';" ^
    "Write-Host '  Downloading:' $url;" ^
    "Invoke-WebRequest -Uri $url -OutFile '%TEMP%\llama-sycl.zip';" ^
    "Write-Host '  Extracting...';" ^
    "Expand-Archive -Path '%TEMP%\llama-sycl.zip' -DestinationPath '%LLAMA_DIR%' -Force;" ^
    "Remove-Item '%TEMP%\llama-sycl.zip'"

if exist "%LLAMA_DIR%\llama-server.exe" (
    echo   [OK] llama.cpp SYCL 安装完成
) else (
    echo   [FAIL] 下载失败，请手动从 https://github.com/ggml-org/llama.cpp/releases 下载
    echo         解压到: %LLAMA_DIR%
    pause
)

:skip_llama_dl

:: ── Step 3: Verify SYCL GPU detection ──────────────────
echo [3/6] 验证 SYCL GPU 识别...
if exist "%LLAMA_DIR%\sycl-ls.exe" (
    "%LLAMA_DIR%\sycl-ls.exe" 2>&1 | findstr /C:"Arc" >nul
    if !ERRORLEVEL!==0 (
        echo   [OK] Intel Arc GPU 已识别
        "%LLAMA_DIR%\sycl-ls.exe" 2>&1 | findstr /C:"Arc"
    ) else (
        echo   [WARN] SYCL 未检测到 Arc GPU，请确保已安装 Intel GPU 驱动
    )
)

:: ── Step 4: Configure model path ───────────────────────
echo [4/6] 配置 GGUF 模型路径...

set "MODEL_PATH=D:\models"
if exist "D:\models" (
    echo   [OK] 模型路径: D:\models
) else if exist "%USERPROFILE%\.cache\lm-studio\models" (
    set "MODEL_PATH=%USERPROFILE%\.cache\lm-studio\models"
    echo   [OK] 检测到 LM Studio 模型: !MODEL_PATH!
) else (
    echo.
    echo   请输入 GGUF 模型存放目录（例如 D:\models）:
    set /p "MODEL_PATH="
    if "!MODEL_PATH!"=="" set "MODEL_PATH=D:\models"
    if not exist "!MODEL_PATH!" mkdir "!MODEL_PATH!"
    echo   [OK] 模型路径: !MODEL_PATH!
)

:: Update main.js with model path
powershell -NoProfile -Command ^
    "$f='%BASE%\main.js';" ^
    "$c=Get-Content $f -Raw;" ^
    "$c=$c -replace \"const MODELS_ROOT = .*\",\"const MODELS_ROOT = '%MODEL_PATH:\=\\%';\";" ^
    "Set-Content $f $c -NoNewline"

echo   [OK] main.js 模型路径已更新

:: ── Step 5: Install npm dependencies ───────────────────
echo [5/6] 安装 Electron 依赖...
cd /d "%BASE%"
if not exist "node_modules\electron\dist\electron.exe" (
    echo   运行 npm install（首次可能需要几分钟）...
    call npm install --no-audit --no-fund 2>&1
    if exist "node_modules\electron\dist\electron.exe" (
        echo   [OK] Electron 安装完成
    ) else (
        echo   [FAIL] npm install 失败，请手动运行: cd "%BASE%" ^&^& npm install
    )
) else (
    echo   [OK] Electron 已安装
)

:: ── Step 6: Build & verify ─────────────────────────────
echo [6/6] 构建应用...
cd /d "%BASE%"
echo   发布 Blazor WASM（约 30 秒）...
call build.bat >nul 2>&1
if exist "dist-v2\llama-gui\launch.bat" (
    echo   [OK] 构建完成!
) else if exist "dist\llama-gui\launch.bat" (
    echo   [OK] 构建完成! (dist\)
) else (
    echo   [WARN] 构建可能未完成，请手动运行 build.bat
)

echo.
echo ╔══════════════════════════════════════════════════════╗
echo ║  初始化完成!                                      ║
echo ║                                                    ║
echo ║  启动 GUI:  run-llama-gui.bat                      ║
echo ║  模型路径:  %MODEL_PATH%                           ║
echo ║  SYCL 后端: %LLAMA_DIR%                           ║
echo ╚══════════════════════════════════════════════════════╝
echo.
echo  提示: 首次启动 llama-server 会编译 SYCL 内核（~30秒）
echo        后续启动秒开。
echo.
pause
