# Architecture

GPUFit separates browser-only detection (`@gpufit/browser-probe`) from platform-independent estimators and decision rules (`@gpufit/core`). The dashboard consumes both; the JSON report carries profile, assumptions and rationale. Static catalog and source metadata are served as files. No inference or hardware profile is sent to the Worker.

The browser probe performs a real compute dispatch with output validation. It does not load an inference runtime or model. Reports distinguish this capability check from model compatibility and inference performance, which remain unverified.
