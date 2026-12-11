# Memory estimation

`estimateMemory` returns separate weights, KV cache, runtime overhead, activation reserve, and total fields. The weight estimate is `parameters × assumed bits / 8`; it is not the ONNX file size and excludes graph constants, quantization metadata and other artifact structures. Runtime overhead is an explicitly configurable heuristic (20% by default). KV cache and activation reserve stay unknown unless architecture-specific cache bytes per token and an activation reserve are supplied. Therefore, the combined estimate remains unknown when those terms are unknown.

Effective and total parameters stay separate for Gemma E models. Missing artifact sizes remain unknown. Browser `deviceMemory` and WebGPU limits are never treated as available VRAM. A user-entered memory budget can reject a weight lower bound that exceeds it, but a lower bound below the budget does not prove a fit.

The estimates remain lower bounds until revision-pinned artifact manifests and architecture-specific state formulas are available for each supported model, runtime, and dtype.
