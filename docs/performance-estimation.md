# Performance estimation

GPUFit currently makes no tokens-per-second estimate. It does provide a small opt-in WebGPU dispatch and WebAssembly scalar microbenchmark. Adapter presence, theoretical peak throughput, device class and microbenchmarks are insufficient substitutes for runtime-specific model execution. Performance remains unknown until an exact model artifact, runtime, dtype and workload are validated locally.
