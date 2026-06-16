using Microsoft.JSInterop;

namespace llama_gui.Services;

public class ElectronBridge
{
    private readonly IJSRuntime _js;
    public ElectronBridge(IJSRuntime js) => _js = js;

    public async Task<List<GgufModel>> ScanModelsAsync()
    {
        var result = await _js.InvokeAsync<GgufModel[]>("electronAPI.scanModels");
        return [.. result];
    }

    public async Task<ServerStatus> GetServerStatusAsync()
        => await _js.InvokeAsync<ServerStatus>("electronAPI.getServerStatus");

    public async Task StartServerAsync(ServerConfig config)
    {
        await _js.InvokeVoidAsync("electronAPI.startServer", new
        {
            modelPath = config.ModelPath, mmprojPath = config.MmprojPath,
            gpuLayers = config.GpuLayers, mainGpu = config.MainGpu,
            splitMode = config.SplitMode, kvOffload = config.KvOffload,
            opOffload = config.OpOffload, ctxSize = config.CtxSize,
            batchSize = config.BatchSize, ubatchSize = config.UbatchSize,
            threads = config.Threads, threadsBatch = config.ThreadsBatch,
            flashAttn = config.FlashAttn, cacheTypeK = config.CacheTypeK,
            cacheTypeV = config.CacheTypeV, mlock = config.Mlock,
            noMmap = config.NoMmap, host = config.Host, port = config.Port,
            parallel = config.Parallel, temperature = config.Temperature,
            speculative = config.SpeculativeEnabled,
            draftModelPath = config.DraftModelPath, draftThreads = config.DraftThreads,
            draftThreadsBatch = config.DraftThreadsBatch,
            draftCacheTypeK = config.DraftCacheTypeK,
            draftCacheTypeV = config.DraftCacheTypeV,
            draftGpuLayers = config.DraftGpuLayers,
        });
    }

    public async Task StopServerAsync()
        => await _js.InvokeVoidAsync("electronAPI.stopServer");

    public async Task OnServerLogAsync(Action<string> callback)
        => await _js.InvokeVoidAsync("electronAPI.onServerLog", callback);

    public async Task OnServerStoppedAsync(Action callback)
        => await _js.InvokeVoidAsync("electronAPI.onServerStopped", callback);
}
