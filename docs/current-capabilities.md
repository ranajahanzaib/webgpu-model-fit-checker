# Current capabilities and limitations

GPUFit provides local browser capability checks, bounded GPU and WebAssembly microbenchmarks, conservative weight estimates, deployment guidance, and downloadable reports. The project is an early release and does not run language models in the browser.

## Available now

- Checks browser-exposed WebGPU, WASM, SIMD, CPU, memory-class, storage, network, and adapter information.
- Runs a small WebGPU compute validation and opt-in bounded microbenchmarks.
- Lists five model families with source links. One SmolLM2 quantized artifact has revision-pinned size metadata; its inference compatibility has not been tested.
- Estimates weight size from parameter counts and an assumed bit width. Unknown cache, activation, and runtime memory are not inferred.
- Produces conservative recommendations and locally downloadable JSON and Markdown reports.

## Not available yet

- Model loading, text generation, or tokens-per-second measurements.
- Architecture-specific memory estimates or validated model/runtime compatibility.
- Broad browser/device benchmark coverage, cross-browser end-to-end testing, and accessibility test automation.
- Catalog synchronization and complete artifact manifests for every listed model.
- The planned comparison, workload simulation, compatibility explorer, and deployment planner workflows.

GPUFit does not upload hardware profiles or benchmark results. Reports may include browser and device characteristics; review a report before sharing it. See the [privacy policy](privacy.md) and [methodology documentation](benchmark-methodology.md) for details.
