const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// ── GGUF Metadata Parser ────────────────────────────────
// Reads GGUF header to extract: params, layers, architecture, context length
function parseGgufMeta(filePath) {
    try {
        const fd = fs.openSync(filePath, 'r');
        const header = Buffer.alloc(48);
        fs.readSync(fd, header, 0, 48, 0);
        fs.closeSync(fd);

        if (header.toString('utf8', 0, 4) !== 'GGUF') return null;
        const version = header.readUInt32LE(4);
        const tensorCount = Number(header.readBigUInt64LE(8));
        const metaCount = Number(header.readBigUInt64LE(16));
        
        // Read metadata
        const data = fs.readFileSync(filePath);
        let offset = 24 + 8; // header + padding (version 3 has different layout)
        // Actually, read properly: after the 24-byte header + 8 byte we have metadata
        
        // Re-read properly
        let pos = version >= 3 ? 24 + 8 : 24 + 4;
        const meta = {};
        
        for (let i = 0; i < metaCount; i++) {
            // Key: string (length-prefixed)
            const keyLen = data.readBigUInt64LE(pos); pos += 8;
            const key = data.toString('utf8', Number(pos), Number(pos) + Number(keyLen)); pos += Number(keyLen);
            // Value type: uint32
            const valType = data.readUInt32LE(pos); pos += 4;
            
            let val;
            switch (valType) {
                case 0: val = data.readUInt8(pos); pos += 1; break;              // u8
                case 1: val = data.readInt8(pos); pos += 1; break;               // i8
                case 2: val = data.readUInt16LE(pos); pos += 2; break;           // u16
                case 3: val = data.readInt16LE(pos); pos += 2; break;            // i16
                case 4: val = data.readUInt32LE(pos); pos += 4; break;           // u32
                case 5: val = data.readInt32LE(pos); pos += 4; break;            // i32
                case 6: val = data.readFloatLE(pos); pos += 4; break;            // f32
                case 7: val = data.readUInt32LE(pos) !== 0; pos += 1; break;     // bool
                case 8: { // string
                    const slen = Number(data.readBigUInt64LE(pos)); pos += 8;
                    val = data.toString('utf8', pos, pos + slen); pos += slen;
                    break;
                }
                case 9: { // array
                    const atype = data.readUInt32LE(pos); pos += 4;
                    const alen = Number(data.readUInt32LE(pos)); pos += 4;
                    val = []; // skip reading array values, too complex
                    pos += alen * (atype <= 5 ? (atype <= 3 ? (atype <= 1 ? 1 : 2) : 4) : 8);
                    break;
                }
                case 10: val = Number(data.readBigUInt64LE(pos)); pos += 8; break; // u64
                case 11: val = Number(data.readBigInt64LE(pos)); pos += 8; break;  // i64
                case 12: val = data.readDoubleLE(pos); pos += 8; break;            // f64
                default: return meta; // unknown type, stop
            }
            meta[key] = val;
        }
        return meta;
    } catch (e) {
        return null;
    }
}

function extractModelInfo(meta, fileSizeBytes) {
    if (!meta) return null;
    const arch = meta['general.architecture'] || '?';
    const paramCount = meta['general.parameter_count'] || 0;
    const blocks = meta[`${arch}.block_count`] || 0;
    const ctxLen = meta[`${arch}.context_length`] || 0;
    const embedLen = meta[`${arch}.embedding_length`] || 0;
    const headCount = meta[`${arch}.attention.head_count`] || 0;
    const headCountKv = meta[`${arch}.attention.head_count_kv`] || 0;
    const ffnLen = meta[`${arch}.feed_forward_length`] || 0;
    const fileType = meta['general.file_type'] || 0;
    const quantNames = ['?','F32','F16','Q4_0','Q4_1','?','?','Q8_0','Q8_1',
        'Q2_K','Q3_K_S','Q3_K_M','Q3_K_L','Q4_K_S','Q4_K_M','Q5_K_S','Q5_K_M',
        'Q6_K','Q8_K','IQ2_XXS','IQ2_XS','IQ3_XXS','IQ1_S','IQ4_NL','IQ3_S',
        'IQ3_M','IQ2_S','IQ2_M','IQ4_XS','IQ1_M','BF16','?','Q4_0_4_4','Q4_0_4_8','Q4_0_8_8'];
    
    const paramsStr = paramCount > 1e9 ? (paramCount/1e9).toFixed(1)+'B'
        : paramCount > 1e6 ? (paramCount/1e6).toFixed(0)+'M'
        : paramCount > 0 ? String(paramCount) : '?';
    
    return {
        architecture: arch,
        parameters: paramsStr,
        paramCount: paramCount,
        numLayers: blocks,
        contextLength: ctxLen || 0,
        embeddingLength: embedLen,
        headCount: headCount,
        headCountKv: headCountKv,
        ffnLength: ffnLen,
        quantization: quantNames[fileType] || '?',
        fileType: fileType,
    };
}

const modelMetaCache = new Map();
function getModelMeta(filePath, fileSizeBytes) {
    if (modelMetaCache.has(filePath)) return modelMetaCache.get(filePath);
    const raw = parseGgufMeta(filePath);
    const info = extractModelInfo(raw, fileSizeBytes);
    modelMetaCache.set(filePath, info);
    return info;
}
// ── MUST be before app.whenReady() ────────────────────
protocol.registerSchemesAsPrivileged([
    { scheme: 'blazor-app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, bypassCSP: true } }
]);

let mainWindow;
let serverProcess = null;
let serverLogs = [];

const MODELS_ROOT = 'D:\\models';
const LLAMA_DIR = (() => {
    const packaged = path.join(process.resourcesPath || '', 'b9670-sycl');
    if (require('fs').existsSync(packaged)) return packaged;
    return path.join(__dirname, '..', 'b9670-sycl');
})();

// ── MIME types for Blazor WASM ─────────────────────────
const MIME = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.wasm': 'application/wasm',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.dat': 'application/octet-stream',
    '.dll': 'application/octet-stream',
    '.pdb': 'application/octet-stream',
    '.blat': 'application/octet-stream',
};

// ── Protocol handler: serve wwwroot with correct MIME ──
function serveFile(filePath, res) {
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    try {
        const data = fs.readFileSync(filePath);
        return new Response(data, { headers: { 'Content-Type': mime, 'Access-Control-Allow-Origin': '*' } });
    } catch {
        return new Response('Not Found', { status: 404 });
    }
}

// ── Window ──────────────────────────────────────────────
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 780,
        minWidth: 800,
        minHeight: 500,
        backgroundColor: '#eff1f5',
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    mainWindow.loadURL('blazor-app://index.html');
    // mainWindow.webContents.openDevTools(); // debug
}

// ── Model Scanner ───────────────────────────────────────
function scanModels() {
    const models = [];
    if (!fs.existsSync(MODELS_ROOT)) return models;
    function walk(dir, relative) {
        try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                const relPath = relative ? `${relative}/${entry.name}` : entry.name;
                if (entry.isDirectory()) {
                    walk(fullPath, relPath);
                } else if (entry.name.endsWith('.gguf') && !entry.name.toLowerCase().includes('mmproj')) {
                    const stat = fs.statSync(fullPath);
                    let mmprojPath = null;
                    try {
                        const dirFiles = fs.readdirSync(dir);
                        const mmproj = dirFiles.find(f => f.toLowerCase().includes('mmproj'));
                        if (mmproj) mmprojPath = path.join(dir, mmproj);
                    } catch {}
                    const meta = getModelMeta(fullPath, stat.size);
                    models.push({
                        name: entry.name,
                        fullPath: fullPath,
                        relativePath: relPath,
                        fileSizeBytes: stat.size,
                        mmprojPath: mmprojPath,
                        meta: meta ? {
                            architecture: meta.architecture,
                            parameters: meta.parameters,
                            paramCount: meta.paramCount,
                            numLayers: meta.numLayers,
                            contextLength: meta.contextLength,
                            quantization: meta.quantization,
                            headCount: meta.headCount,
                            headCountKv: meta.headCountKv,
                        } : null,
                    });
                }
            }
        } catch {}
    }
    walk(MODELS_ROOT, '');
    models.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    return models;
}

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// ── Server Process ──────────────────────────────────────
function startServer(cfg) {
    if (serverProcess) stopServer();

    const args = [`-m`, cfg.modelPath, `--host`, cfg.host || `0.0.0.0`, `--port`, String(cfg.port || 8080)];

    // GPU
    args.push(`-ngl`, String(cfg.gpuLayers ?? 99));
    if (cfg.mainGpu > 0) args.push(`--main-gpu`, String(cfg.mainGpu));
    if (cfg.splitMode && cfg.splitMode !== 'layer') args.push(`--split-mode`, cfg.splitMode);
    if (cfg.kvOffload === false) args.push(`--no-kv-offload`);
    if (cfg.opOffload === false) args.push(`--no-op-offload`);

    // Context
    if (cfg.ctxSize > 0) args.push(`-c`, String(cfg.ctxSize));
    if (cfg.batchSize && cfg.batchSize !== 2048) args.push(`-b`, String(cfg.batchSize));
    if (cfg.ubatchSize && cfg.ubatchSize !== 512) args.push(`-ub`, String(cfg.ubatchSize));
    if (cfg.threads && cfg.threads !== -1) args.push(`-t`, String(cfg.threads));
    if (cfg.threadsBatch && cfg.threadsBatch !== cfg.threads) args.push(`-tb`, String(cfg.threadsBatch));

    // Attention
    if (cfg.flashAttn && cfg.flashAttn !== 'auto') args.push(`-fa`, cfg.flashAttn);
    if (cfg.cacheTypeK && cfg.cacheTypeK !== 'f16') args.push(`-ctk`, cfg.cacheTypeK);
    if (cfg.cacheTypeV && cfg.cacheTypeV !== 'f16') args.push(`-ctv`, cfg.cacheTypeV);

    // Memory
    if (cfg.mlock) args.push(`--mlock`);
    if (cfg.noMmap !== false) args.push(`--no-mmap`);

    // Server
    if (cfg.parallel && cfg.parallel !== 4) args.push(`--parallel`, String(cfg.parallel));

    // Vision mmproj
    if (cfg.mmprojPath) args.push(`--mmproj`, cfg.mmprojPath);

    // MTP / Speculative decoding
    if (cfg.speculative && cfg.draftModelPath) {
        args.push(`-md`, cfg.draftModelPath);
        args.push(`-ngld`, String(cfg.draftGpuLayers ?? 99));
        args.push(`-td`, String(cfg.draftThreads || 4));
        if (cfg.draftThreadsBatch) args.push(`-tbd`, String(cfg.draftThreadsBatch));
        if (cfg.draftCacheTypeK && cfg.draftCacheTypeK !== 'f16') args.push(`-ctkd`, cfg.draftCacheTypeK);
        if (cfg.draftCacheTypeV && cfg.draftCacheTypeV !== 'f16') args.push(`-ctvd`, cfg.draftCacheTypeV);
    }

    const exePath = path.join(LLAMA_DIR, 'llama-server.exe');
    serverProcess = spawn(exePath, args, { cwd: LLAMA_DIR, windowsHide: true });

    serverLogs = [];
    const ngl = cfg.gpuLayers ?? 99;
    const port = cfg.port || 8080;
    addLog(`已启动: llama-server.exe -m ${path.basename(cfg.modelPath)} -ngl ${ngl} -p ${port}`);
    if (cfg.speculative && cfg.draftModelPath) addLog(`  草稿模型: ${path.basename(cfg.draftModelPath)}`);

    serverProcess.stdout.on('data', (data) => {
        for (const line of data.toString().split('\n').filter(Boolean)) addLog(line);
    });
    serverProcess.stderr.on('data', (data) => {
        for (const line of data.toString().split('\n').filter(Boolean)) addLog(line);
    });
    serverProcess.on('exit', (code) => {
        addLog(`进程退出 (代码: ${code})`);
        serverProcess = null;
        if (mainWindow) mainWindow.webContents.send('server-stopped');
    });
    serverProcess.on('error', (err) => {
        addLog(`Error: ${err.message}`);
        serverProcess = null;
    });
}

function stopServer() {
    if (serverProcess) { serverProcess.kill(); serverProcess = null; addLog('服务器已停止'); }
}

function addLog(line) {
    const timestamp = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const entry = `[${timestamp}] ${line}`;
    serverLogs.push(entry);
    if (serverLogs.length > 1000) serverLogs.splice(0, serverLogs.length - 1000);
    if (mainWindow) mainWindow.webContents.send('server-log', entry);
}

// ── IPC Handlers ────────────────────────────────────────
ipcMain.handle('scan-models', () => {
    const models = scanModels();
    return models.map(m => ({ ...m, fileSizeFormatted: formatSize(m.fileSizeBytes) }));
});
ipcMain.handle('get-server-status', () => ({ running: serverProcess !== null, logs: serverLogs }));
ipcMain.handle('start-server', (_, cfg) => {
    startServer(cfg);
    return { success: true };
});
ipcMain.handle('stop-server', () => { stopServer(); return { success: true }; });

// ── App Lifecycle ──────────────────────────────────────
app.whenReady().then(() => {
    protocol.handle('blazor-app', (request) => {
        const url = new URL(request.url);
        let reqPath = url.pathname.replace(/^\//, '');
        if (!reqPath || reqPath === '') reqPath = 'index.html';
        const filePath = path.join(__dirname, 'wwwroot', reqPath);
        return serveFile(filePath);
    });
    createWindow();
});

app.on('window-all-closed', () => { stopServer(); app.quit(); });
