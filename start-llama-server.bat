@echo off
chcp 65001 >nul
title llama.cpp SYCL Server (A770)

set LLAMA_DIR=%~dp0
set MODEL_DIR=D:\models

echo ========================================
echo  llama.cpp SYCL Server - Intel Arc A770
echo ========================================
echo.
echo Available models:
for /r "%MODEL_DIR%" %%f in (*.gguf) do (
    for %%a in (%%f) do set "size=%%~za"
    echo   %%~nxf
)
echo.

:: Pick a model - you can change this line
set MODEL=%MODEL_DIR%\unsloth\Qwen3.5-9B-MTP-GGUF\Qwen3.5-9B-Q4_K_S.gguf

if not exist "%MODEL%" (
    echo [ERROR] Model not found: %MODEL%
    echo Please edit this batch file and set MODEL to a valid GGUF path.
    pause
    exit /b 1
)

echo Model: %MODEL%
echo.
echo Starting llama-server on http://localhost:8080
echo.
"%LLAMA_DIR%b9670-sycl\llama-server.exe" -m "%MODEL%" --host 0.0.0.0 --port 8080 -ngl 99 --no-mmap
pause
