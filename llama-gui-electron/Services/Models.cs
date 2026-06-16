using System.Text.Json.Serialization;

namespace llama_gui.Services;

public class ModelMeta
{
    [JsonPropertyName("architecture")] public string Architecture { get; set; } = "";
    [JsonPropertyName("parameters")] public string Parameters { get; set; } = "";
    [JsonPropertyName("paramCount")] public long ParamCount { get; set; }
    [JsonPropertyName("numLayers")] public int NumLayers { get; set; }
    [JsonPropertyName("contextLength")] public int ContextLength { get; set; }
    [JsonPropertyName("quantization")] public string Quantization { get; set; } = "";
    [JsonPropertyName("headCount")] public int HeadCount { get; set; }
    [JsonPropertyName("headCountKv")] public int HeadCountKv { get; set; }
}

public class GgufModel
{
    [JsonPropertyName("name")] public string Name { get; set; } = "";
    [JsonPropertyName("fullPath")] public string FullPath { get; set; } = "";
    [JsonPropertyName("relativePath")] public string RelativePath { get; set; } = "";
    [JsonPropertyName("fileSizeBytes")] public long FileSizeBytes { get; set; }
    [JsonPropertyName("fileSizeFormatted")] public string FileSizeFormatted { get; set; } = "";
    [JsonPropertyName("mmprojPath")] public string? MmprojPath { get; set; }
    [JsonPropertyName("meta")] public ModelMeta? Meta { get; set; }

    public string EstimatedVram
    {
        get
        {
            var gb = FileSizeBytes / (1024.0 * 1024 * 1024);
            var nameL = Name.ToLower();
            double factor = nameL.Contains("q8_0") || nameL.Contains("q8_k") ? 1.8
                : nameL.Contains("q6_k") ? 1.4 : nameL.Contains("q5_") ? 1.2
                : nameL.Contains("q4_") ? 1.05 : nameL.Contains("q3_") ? 0.9
                : nameL.Contains("q2_") ? 0.7
                : nameL.Contains("f16") || nameL.Contains("fp16") ? 3.5
                : nameL.Contains("f32") || nameL.Contains("fp32") ? 7.0 : 1.1;
            return $"~{gb * factor:F1} GB";
        }
    }
}

public class ServerStatus
{
    [JsonPropertyName("running")] public bool Running { get; set; }
    [JsonPropertyName("logs")] public List<string> Logs { get; set; } = [];
}

public class ChatMessage
{
    public string Role { get; set; } = "user";
    public string Content { get; set; } = "";
}

public class ServerConfig
{
    public int GpuLayers { get; set; } = 99;
    public int MainGpu { get; set; } = 0;
    public string SplitMode { get; set; } = "layer";
    public bool KvOffload { get; set; } = true;
    public bool OpOffload { get; set; } = true;
    public int CtxSize { get; set; } = 0;
    public int BatchSize { get; set; } = 2048;
    public int UbatchSize { get; set; } = 512;
    public int Threads { get; set; } = 14;
    public int ThreadsBatch { get; set; } = 14;
    public string FlashAttn { get; set; } = "auto";
    public string CacheTypeK { get; set; } = "f16";
    public string CacheTypeV { get; set; } = "f16";
    public bool Mlock { get; set; } = false;
    public bool NoMmap { get; set; } = true;
    public string Host { get; set; } = "0.0.0.0";
    public int Port { get; set; } = 8080;
    public int Parallel { get; set; } = 4;
    public float Temperature { get; set; } = 0.8f;
    public bool SpeculativeEnabled { get; set; } = false;
    public string? DraftModelPath { get; set; }
    public int DraftThreads { get; set; } = 4;
    public int DraftThreadsBatch { get; set; } = 4;
    public string DraftCacheTypeK { get; set; } = "f16";
    public string DraftCacheTypeV { get; set; } = "f16";
    public int DraftGpuLayers { get; set; } = 99;

    // ── Sampling ──
    public float TopP { get; set; } = 0.9f;
    public float TopK { get; set; } = 40;
    public int MaxTokens { get; set; } = 512;
    public float RepeatPenalty { get; set; } = 1.1f;

    [JsonIgnore] public string ModelPath { get; set; } = "";
    [JsonIgnore] public string? MmprojPath { get; set; }
}

public static class ConfigSuggester
{
    private const double GpuVramGb = 15.5;
    private const double MmprojEstimateGb = 2.0;

    public static (int gpuLayers, int ctxSize, string cacheK, string cacheV) Suggest(GgufModel model)
    {
        var fileGb = model.FileSizeBytes / (1024.0 * 1024 * 1024);
        var nameL = model.Name.ToLower();

        double quantFactor = nameL.Contains("q8_0") || nameL.Contains("q8_k") ? 1.8
            : nameL.Contains("q6_k") ? 1.4 : nameL.Contains("q5_") ? 1.2
            : nameL.Contains("q4_") ? 1.05 : nameL.Contains("q3_") ? 0.9
            : nameL.Contains("q2_") ? 0.7
            : nameL.Contains("f16") || nameL.Contains("fp16") ? 3.5
            : nameL.Contains("f32") || nameL.Contains("fp32") ? 7.0 : 1.1;

        double modelVramGb = fileGb * quantFactor;
        double mmprojGb = model.MmprojPath != null ? MmprojEstimateGb : 0;
        double kvBaseGb = 0.5 + modelVramGb * 0.04;

        double usableGb = GpuVramGb - mmprojGb - kvBaseGb;
        int suggestedNgl;
        if (modelVramGb <= usableGb) suggestedNgl = 99;
        else suggestedNgl = (int)Math.Min(99, Math.Floor(usableGb / modelVramGb * 99));

        double vramAfterModel = GpuVramGb - mmprojGb - (modelVramGb * suggestedNgl / 99.0);
        string cacheK = "f16", cacheV = "f16";
        if (vramAfterModel < 2.0 && modelVramGb > 10) { cacheK = "q8_0"; cacheV = "q8_0"; }
        else if (vramAfterModel < 1.0) { cacheK = "q4_0"; cacheV = "q4_0"; }

        double kvPer4k = kvBaseGb * (cacheK == "q8_0" ? 0.5 : cacheK == "q4_0" ? 0.25 : 1.0);
        int suggestedCtx = (int)Math.Floor(vramAfterModel / kvPer4k) * 4096;
        suggestedCtx = Math.Clamp(suggestedCtx, 2048, 65536);
        int[] commonCtx = [2048, 4096, 8192, 16384, 32768, 65536];
        suggestedCtx = commonCtx.LastOrDefault(c => c <= suggestedCtx, 2048);

        return (suggestedNgl, suggestedCtx, cacheK, cacheV);
    }
}
