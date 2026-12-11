# Hardware probing

The quick check requests the default WebGPU adapter, attempts device creation, runs a one-element WGSL storage-buffer compute operation, copies the result to mapped readback memory and checks for the expected value. Failures leave the corresponding stage false. Browser GPU adapter info is optional and can be redacted. Limits are recorded as adapter-supported limits and never interpreted as memory capacity.

WASM support is checked by API presence and SIMD by compiling a SIMD module. Worker availability and shared memory are exposed as capabilities, but thread execution has not yet been stress-tested. Browser family/version comes from user agent and is approximate. `navigator.deviceMemory` is reported as an approximate device class only.
