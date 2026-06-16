@echo off
title Push llama-gui to GitHub

echo.
echo ╔═══════════════════════════════════════╗
echo ║  Push llama-gui to GitHub           ║
echo ╚═══════════════════════════════════════╝
echo.

cd /d "%~dp0"

:: Check gh auth
"C:\Program Files\GitHub CLI\gh.exe" auth status >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [1/3] 登录 GitHub...
    echo 浏览器将打开，请授权 gh CLI 访问 GitHub。
    "C:\Program Files\GitHub CLI\gh.exe" auth login --web --hostname github.com -s repo -p https
    if %ERRORLEVEL% NEQ 0 (
        echo [FAIL] 登录失败，请手动运行:
        echo   gh auth login
        echo   然后用 git push origin master 推送
        pause
        exit /b 1
    )
)

echo [2/3] 创建/检查 GitHub 仓库 felixyangyicheng/llama-gui...
"C:\Program Files\GitHub CLI\gh.exe" repo view felixyangyicheng/llama-gui >nul 2>&1
if %ERRORLEVEL%==0 (
    echo   [OK] 仓库已存在
) else (
    echo   创建新仓库...
    "C:\Program Files\GitHub CLI\gh.exe" repo create felixyangyicheng/llama-gui --public --source=. --push
    if %ERRORLEVEL% EQU 0 (
        echo   [OK] 仓库已创建并推送!
        goto :done
    )
    echo   创建失败，尝试手动创建...
    "C:\Program Files\GitHub CLI\gh.exe" repo create felixyangyicheng/llama-gui --public
)

echo [3/3] 推送代码...
git push -u origin master 2>&1
if %ERRORLEVEL%==0 (
    echo   [OK] 推送成功!
) else (
    echo   [FAIL] 推送失败，请手动运行:
    echo   git push -u origin master
    pause
    exit /b 1
)

:done
echo.
echo ╔═══════════════════════════════════════╗
echo ║  Done!                             ║
echo ║  https://github.com/felixyangyicheng/llama-gui ║
echo ╚═══════════════════════════════════════╝
echo.
pause
