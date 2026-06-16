@echo off
chcp 65001 >nul
title llama.cpp Chat (A770 SYCL)

set LLAMA_DIR=%~dp0
set MODEL_DIR=D:\models

if "%1"=="" (
    echo Usage: Drag a GGUF model file onto this batch file, or
    echo        run-llama-chat.bat "D:\models\path\to\model.gguf"
    pause
    exit /b
)

"%LLAMA_DIR%b9670-sycl\llama-cli.exe" -m "%~1" -ngl 99 --no-mmap -i -p "You are a helpful assistant."
pause
