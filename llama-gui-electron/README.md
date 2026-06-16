# llama.cpp GUI — Intel Arc A770 (SYCL)

![Screenshot](screenshot.png)

## 一键安装

```batch
git clone https://github.com/felixyangyicheng/llama-gui.git
cd llama-gui\llama-gui-electron
setup.bat
```

`setup.bat` 自动完成：
1. 检测 Intel Arc GPU 驱动
2. 下载最新 llama.cpp SYCL 预编译版
3. 验证 SYCL GPU 识别
4. 配置 GGUF 模型路径（默认 `D:\models`，自动检测 LM Studio）
5. 安装 Electron + npm 依赖
6. 构建 Blazor WASM + 打包

## 手动安装

### 前提
- Windows 10/11 + Intel Arc A770 (或其他 Intel GPU)
- 已安装 [Intel GPU 驱动](https://www.intel.com/content/www/us/en/download/785597/intel-arc-iris-xe-graphics-windows.html)
- GGUF 模型文件（推荐 [LM Studio](https://lmstudio.ai/) 下载）

### 步骤

```batch
# 1. 克隆仓库
git clone https://github.com/felixyangyicheng/llama-gui.git
cd llama-gui

# 2. 下载 llama.cpp SYCL
# 从 https://github.com/ggml-org/llama.cpp/releases 下载
# llama-bXXXX-bin-win-sycl-x64.zip 解压到 ..\b9670-sycl\

# 3. 安装前端依赖
cd llama-gui-electron
npm install

# 4. 构建
build.bat
```

## 启动

```batch
run-llama-gui.bat
```

或双击 `dist-v2\llama-gui\launch.bat`

## 功能

| 功能 | 说明 |
|------|------|
| 📂 模型浏览 | 递归扫描 GGUF 模型，显示参数/架构/量化/VRAM 预估 |
| 🎛 LM Studio 风格配置 | GPU 卸载、上下文大小、Flash Attention、KV 缓存量化、MTP 投机解码 |
| 💬 流式对话 | SSE 流式输出，实时 tok/s 显示，停止生成 |
| 🧠 智能建议 | 根据模型大小自动推荐 GPU 层数和上下文 |
| 🌙 主题切换 | Catppuccin 亮色/暗色一键切换 |
| ⚙️ 服务器日志 | 实时滚动日志显示 |
| 🔍 模型搜索 | 文件名/架构名实时过滤 |

## 技术栈

- **前端**: Blazor WebAssembly (.NET 10) + Catppuccin CSS
- **桌面壳**: Electron 35
- **推理引擎**: llama.cpp b9670 (Intel SYCL/Level-Zero)
- **GPU**: Intel Arc A770 (16GB)
- **API**: OpenAI 兼容 `/v1/chat/completions`

## 截图

> TODO: add screenshot

## License

MIT
