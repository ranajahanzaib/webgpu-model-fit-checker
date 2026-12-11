"use client";
import { probeBrowser } from "@gpufit/browser-probe";
import {
  runMicrobenchmarks,
  type MicrobenchmarkResult,
} from "@gpufit/browser-probe/src/benchmarks";
import {
  decide,
  estimateMemoryBytes,
  type ModelRecord,
  type Profile,
} from "@gpufit/core";
import {
  parseReport,
  reportSchema,
  reportToMarkdown,
} from "@gpufit/report-schema";
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronDown,
  Cpu,
  Download,
  ExternalLink,
  Layers3,
  MemoryStick,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Wifi,
  Zap,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import catalog from "../../../../data/catalog/models.json";
const models = catalog.models as ModelRecord[];
const fmt = (v: number | null) =>
  v == null
    ? "Unknown"
    : v >= 1e9
      ? `${(v / 1e9).toFixed(1)}B`
      : v >= 1e6
        ? `${(v / 1e6).toFixed(0)}M`
        : String(v);
export default function Home() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(models[0].id);
  const [bits, setBits] = useState(4);
  const [context, setContext] = useState(4096);
  const [gpuMemory, setGpuMemory] = useState("");
  const [tab, setTab] = useState("Overview");
  const [bench, setBench] = useState<number | null>(null);
  const [benchmark, setBenchmark] = useState<MicrobenchmarkResult | null>(null);
  const [benchStage, setBenchStage] = useState("");
  const [benchRunning, setBenchRunning] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const benchAbort = useRef<AbortController | null>(null);
  const model = models.find((m) => m.id === selected)!;
  const estimate = estimateMemoryBytes(model.parameters, bits, context);
  const report = useMemo(
    () =>
      decide(
        profile,
        {
          contextTokens: context,
          outputTokens: 256,
          latencyTargetMs: 1500,
          preferOffline: false,
          knownGpuMemoryGiB: gpuMemory ? Number(gpuMemory) : null,
        },
        estimate,
      ),
    [profile, context, estimate, gpuMemory],
  );
  const reportData = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    profile,
    model,
    benchmark,
    workload: {
      context,
      bits,
      knownGpuMemoryGiB:
        gpuMemory && Number(gpuMemory) > 0 ? Number(gpuMemory) : null,
    },
    estimatedWeightBytes: estimate,
    verdict: report.verdict,
    reasons: report.reasons,
  };
  const download = () => {
    const blob = new Blob(
      [JSON.stringify(reportSchema.parse(reportData), null, 2)],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gpufit-report.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const downloadMarkdown = () => {
    const blob = new Blob([reportToMarkdown(reportSchema.parse(reportData))], {
      type: "text/markdown",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gpufit-report.md";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  async function importFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = parseReport(await file.text());
      if (!models.some((m) => m.id === imported.model.id))
        throw new Error(
          "This report references a model that is not in the current catalog.",
        );
      setProfile(imported.profile);
      setSelected(imported.model.id);
      setBits(imported.workload.bits);
      setContext(imported.workload.context);
      setGpuMemory(imported.workload.knownGpuMemoryGiB?.toString() ?? "");
      setBenchmark(imported.benchmark);
      setImportMessage(`Imported ${imported.model.name} report.`);
    } catch (error) {
      setImportMessage(
        error instanceof Error ? error.message : "Report import failed.",
      );
    } finally {
      e.target.value = "";
    }
  }
  async function check() {
    setBusy(true);
    try {
      setProfile(await probeBrowser());
    } finally {
      setBusy(false);
    }
  }
  async function quick() {
    await check();
    setBench(100);
  }
  async function runBenchmark() {
    const controller = new AbortController();
    benchAbort.current = controller;
    setBenchRunning(true);
    setBenchStage("Preparing browser benchmark");
    try {
      const result = await runMicrobenchmarks(controller.signal, setBenchStage);
      setBenchmark(result);
      setBench(null);
    } catch (e) {
      setBenchStage(e instanceof Error ? e.message : "Benchmark failed");
    } finally {
      setBenchRunning(false);
      benchAbort.current = null;
    }
  }
  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="#">
          <span className="brandIcon">
            <Zap size={17} fill="currentColor" />
          </span>
          <span>
            GPU<span className="brandAccent">Fit</span>
            <small>MODEL FIT CHECKER</small>
          </span>
        </a>
        <div className="workspace">
          <span className="workspaceDot" /> LOCAL WORKSPACE{" "}
          <ChevronDown size={13} />
        </div>
        <p className="navLabel">WORKSPACE</p>
        <nav>
          {[
            ["Overview", "▦"],
            ["Hardware Inspector", "◈"],
            ["Model Fit Matrix", "▤"],
            ["Benchmark Lab", "⌁"],
            ["Deployment Planner", "↗"],
          ].map(([label, icon]) => (
            <button
              key={label}
              className={`navItem ${tab === label ? "active" : ""}`}
              onClick={() => {
                setTab(label);
                document
                  .getElementById(
                    label === "Hardware Inspector"
                      ? "hardware"
                      : label === "Model Fit Matrix"
                        ? "matrix"
                        : label === "Deployment Planner"
                          ? "planner"
                          : label === "Benchmark Lab"
                            ? "benchmark"
                            : "top",
                  )
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <span>{icon}</span>
              {label}
              {label === "Overview" && <i />}
            </button>
          ))}
        </nav>
        <p className="navLabel toolsLabel">TOOLS</p>
        <button className="navItem" onClick={download}>
          <span>⇩</span>Export JSON report
        </button>
        <label className="navItem importLabel">
          <span>⇧</span>Import JSON report
          <input
            type="file"
            accept="application/json,.json"
            onChange={importFile}
          />
        </label>
        <div className="sidebarBottom">
          <div className="privacy">
            <ShieldCheck size={16} />
            <div>
              <b>Private by design</b>
              <small>All analysis stays on this device.</small>
            </div>
          </div>
          <div className="version">
            <span>
              GPUFit <b>v0.1.0</b>
            </span>
            <span className="online">
              <i /> LOCAL ONLY
            </span>
          </div>
        </div>
      </aside>
      <section className="content" id="top">
        <header>
          <div className="crumb">
            Workspace <span>/</span> <b>{tab}</b>
          </div>
          <div className="headerActions">
            <span className="saved">
              <i /> No data uploaded
            </span>
            <button className="avatar">RJ</button>
          </div>
        </header>
        <div className="page">
          <div className="eyebrow">
            <Sparkles size={12} /> BROWSER AI READINESS
          </div>
          {importMessage && (
            <div className="notice importNotice" role="status">
              {importMessage}
              <button
                aria-label="Dismiss import message"
                onClick={() => setImportMessage("")}
              >
                ×
              </button>
            </div>
          )}
          <div className="titleRow">
            <div>
              <h1>{tab === "Overview" ? "Model fit overview" : tab}</h1>
              <p className="subtitle">
                Evidence-backed deployment decisions for your current device.
              </p>
            </div>
            <div className="exportActions">
              <button className="button secondary" onClick={download}>
                <Download size={15} /> Export JSON
              </button>
              <button className="button secondary" onClick={downloadMarkdown}>
                <Download size={15} /> Export Markdown
              </button>
            </div>
          </div>
          <div className="decision">
            <div className="decisionTop">
              <div className="decisionIcon">
                <Activity size={18} />
              </div>
              <span className="decisionLabel">DEPLOYMENT VERDICT</span>
              <span className={`evidence ${profile?.compute ? "green" : ""}`}>
                <i />
                {profile?.compute
                  ? "LOCAL COMPUTE VALIDATED"
                  : "INSUFFICIENT EVIDENCE"}
              </span>
            </div>
            <h2>{report.verdict}</h2>
            <p>{report.reasons[0]}</p>
            <div className="decisionBottom">
              <span>
                <span className="mutedDot" />
                Recommendation confidence:{" "}
                <b>{profile?.compute ? "Moderate" : "Low"}</b>
              </span>
              <button
                className="textButton"
                onClick={() => setTab("Deployment Planner")}
              >
                View decision details <ArrowUpRight size={14} />
              </button>
            </div>
          </div>
          <div className="sectionHeading" id="hardware">
            <div>
              <h3>Device capability snapshot</h3>
              <p>
                Signals collected locally. Restricted values remain unknown.
              </p>
            </div>
            <button className="button primary" onClick={quick} disabled={busy}>
              {busy ? (
                <span className="spinner" />
              ) : (
                <Play size={14} fill="currentColor" />
              )}
              {busy ? "Checking…" : "Run quick check"}
            </button>
          </div>
          <div className="metrics">
            <Metric
              icon={<Cpu />}
              label="PROCESSOR"
              value={
                profile?.cpuCores
                  ? `${profile.cpuCores} logical cores`
                  : "Not detected"
              }
              hint={profile?.browser ?? "Run capability check"}
              tone="blue"
            />
            <Metric
              icon={<Layers3 />}
              label="WEBGPU STATUS"
              value={
                profile?.compute
                  ? "Compute validated"
                  : profile?.adapter
                    ? "Adapter found"
                    : "Not checked"
              }
              hint={profile?.webgpuApi ? "API available" : "Probe required"}
              tone="violet"
            />
            <Metric
              icon={<MemoryStick />}
              label="DEVICE MEMORY"
              value={
                profile?.deviceMemoryGiB
                  ? `~${profile.deviceMemoryGiB} GB class`
                  : "Unknown"
              }
              hint="Browser estimate · not VRAM"
              tone="amber"
            />
            <Metric
              icon={<Wifi />}
              label="WASM + SIMD"
              value={
                profile
                  ? profile.simd
                    ? "SIMD available"
                    : "WASM available"
                  : "Not checked"
              }
              hint={
                profile?.threads
                  ? "Threads available"
                  : "Threading not established"
              }
              tone="green"
            />
          </div>
          {profile && (
            <div
              className="profileDetails"
              aria-label="Additional browser capability evidence"
            >
              <span>
                <b>Operating system</b>
                {profile.os ?? "Unknown"}
              </span>
              <span>
                <b>Secure context</b>
                {profile.secureContext ? "Yes" : "No"}
              </span>
              <span>
                <b>Cross-origin isolated</b>
                {profile.crossOriginIsolated ? "Yes" : "No"}
              </span>
              <span>
                <b>Storage estimate</b>
                {profile.storageQuotaBytes == null
                  ? "Unknown"
                  : `${(profile.storageQuotaBytes / 1024 ** 3).toFixed(1)} GB quota`}
              </span>
              <span>
                <b>Network</b>
                {profile.network?.effectiveType ?? "Not exposed"}
              </span>
              <span>
                <b>Adapter features</b>
                {profile.adapterFeatures?.length
                  ? profile.adapterFeatures.slice(0, 4).join(", ")
                  : "Unknown"}
              </span>
            </div>
          )}
          <div className="grid">
            <section className="panel modelPanel" id="matrix">
              <div className="panelHead">
                <div>
                  <h3>Model fit matrix</h3>
                  <p>
                    Compare model footprint with this device’s available
                    evidence.
                  </p>
                </div>
                <button
                  className="iconButton"
                  title="Export report"
                  onClick={download}
                >
                  <Download size={15} />
                </button>
              </div>
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      <th>MODEL</th>
                      <th>PARAMETERS</th>
                      <th>SIZE / ESTIMATE*</th>
                      <th>FIT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((m) => {
                      const size = estimateMemoryBytes(
                        m.parameters,
                        bits,
                        context,
                      );
                      const gpuBytes = gpuMemory
                        ? Number(gpuMemory) * 1024 ** 3
                        : null;
                      const fit =
                        size != null && gpuBytes != null && size >= gpuBytes
                          ? "Exceeds capacity"
                          : m.id === selected && profile?.compute
                            ? "Unverified"
                            : "Unknown";
                      const variant =
                        bits === 4
                          ? m.variants.find(
                              (v) =>
                                v.quantization === "q4f16" &&
                                v.artifactMetadataVerified,
                            )
                          : undefined;
                      return (
                        <tr
                          key={m.id}
                          className={m.id === selected ? "selected" : ""}
                          onClick={() => setSelected(m.id)}
                        >
                          <td>
                            <span className="modelName">{m.name}</span>
                            <small>
                              {m.publisher} ·{" "}
                              <a
                                onClick={(e) => e.stopPropagation()}
                                href={m.source}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                source <ExternalLink size={10} />
                              </a>
                            </small>
                          </td>
                          <td>
                            {fmt(m.parameters)}
                            {m.effectiveParameters
                              ? ` / ${fmt(m.effectiveParameters)} eff.`
                              : ""}
                          </td>
                          <td>
                            {variant?.sizeBytes
                              ? `${(variant.sizeBytes / 1e6).toFixed(1)} MB`
                              : size == null
                                ? "Unknown"
                                : `${(size / 1024 ** 3).toFixed(2)} GB`}
                            <small>
                              {variant
                                ? `${variant.quantization} artifact · ${variant.revision?.slice(0, 7)} · runtime unverified`
                                : m.artifactBytes == null
                                  ? "weight lower bound · artifact unknown"
                                  : "verified artifact size"}
                            </small>
                          </td>
                          <td>
                            <span
                              className={`fit ${fit === "Exceeds capacity" ? "tooLarge" : ""}`}
                            >
                              <i />
                              {fit}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="tableFoot">
                * Verified rounded-size variant appears where available;
                otherwise values are weight-only lower bounds. Neither proves a
                model will run.
              </div>
            </section>
            <section className="panel configPanel">
              <div className="panelHead">
                <div>
                  <h3>Workload configuration</h3>
                  <p>Set the deployment constraints to evaluate.</p>
                </div>
                <button
                  className="reset"
                  onClick={() => {
                    if (models[0]) setSelected(models[0].id);
                    setBits(4);
                    setContext(4096);
                    setGpuMemory("");
                  }}
                >
                  Reset
                </button>
              </div>
              <label className="fieldLabel" htmlFor="model">
                MODEL
              </label>
              <select
                id="model"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <div className="fieldRow">
                <label className="fieldLabel">
                  WEIGHT FORMAT{" "}
                  <select
                    value={bits}
                    onChange={(e) => setBits(Number(e.target.value))}
                  >
                    <option value="4">4-bit (assumption)</option>
                    <option value="8">8-bit (assumption)</option>
                    <option value="16">16-bit (assumption)</option>
                  </select>
                </label>
                <label className="fieldLabel">
                  CONTEXT LENGTH{" "}
                  <select
                    value={context}
                    onChange={(e) => setContext(Number(e.target.value))}
                  >
                    {[2048, 4096, 8192, 16384, 32768].map((n) => (
                      <option key={n} value={n}>
                        {n.toLocaleString()} tokens
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="fieldLabel manualMemory">
                KNOWN GPU MEMORY <span>optional · user-provided</span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  placeholder="Leave blank if unknown"
                  value={gpuMemory}
                  onChange={(e) => setGpuMemory(e.target.value)}
                />
              </label>
              <div className="estimate">
                <div>
                  <span>ESTIMATED WEIGHTS</span>
                  <b>
                    {estimate == null
                      ? "Unknown"
                      : `${(estimate / 1024 ** 3).toFixed(2)} GB`}
                  </b>
                </div>
                <span className="assumption">
                  {bits}-bit assumption · arithmetic lower bound
                </span>
              </div>
              <div className="sourceNote">
                <ShieldCheck size={14} />
                <span>
                  {model.variants.some(
                    (v) => v.artifactMetadataVerified && bits === 4,
                  )
                    ? "A q4f16 file size and immutable revision are verified. Runtime execution remains unverified."
                    : "Catalog source is linked; exact artifact revision, quantization files, and download size remain unknown."}
                </span>
              </div>
              <button
                className="button secondary full"
                onClick={async () => {
                  await check();
                  setBench(Date.now());
                }}
              >
                <Activity size={14} /> Run local validation{" "}
                <ArrowUpRight size={14} />
              </button>
              {bench !== null && (
                <div className="notice">
                  <Check size={13} /> Capability probe completed. No model was
                  downloaded; real-model latency remains unknown.
                </div>
              )}
            </section>
          </div>
          <section className="panel benchmarkPanel" id="benchmark">
            <div className="panelHead">
              <div>
                <h3>Benchmark lab</h3>
                <p>
                  Bounded local microbenchmarks; no models or weights are
                  downloaded.
                </p>
              </div>
              <span className={`pill ${benchmark ? "" : "pending"}`}>
                {benchmark ? "MEASURED LOCALLY" : "OPT-IN"}
              </span>
            </div>
            <div className="benchmarkBody">
              <div className="benchmarkExplain">
                <Activity size={15} />
                <span>
                  Measures synchronized WebGPU dispatch and a scalar WebAssembly
                  FP32 loop. This is a microbenchmark, not model tokens per
                  second.
                </span>
              </div>
              <div className="benchmarkActions">
                {benchRunning ? (
                  <button
                    className="button secondary"
                    onClick={() => benchAbort.current?.abort()}
                  >
                    <Square size={13} fill="currentColor" /> Cancel benchmark
                  </button>
                ) : (
                  <button className="button secondary" onClick={runBenchmark}>
                    <Activity size={14} /> Run standard microbenchmark
                  </button>
                )}
                {benchRunning && (
                  <span className="benchStage" aria-live="polite">
                    {benchStage}
                  </span>
                )}
              </div>
              {benchmark && (
                <div className="benchResults">
                  {benchmark.gpu ? (
                    <BenchResult
                      label="WebGPU · FP32 vector update"
                      p50={benchmark.gpu.p50Ms}
                      p90={benchmark.gpu.p90Ms}
                      detail={benchmark.gpu.timing}
                    />
                  ) : (
                    <BenchResult
                      label="WebGPU"
                      p50={null}
                      p90={null}
                      detail="No WebGPU adapter was available; no GPU timing reported."
                    />
                  )}
                  <BenchResult
                    label="WebAssembly · FP32 scalar loop"
                    p50={benchmark.wasm.p50Ms}
                    p90={benchmark.wasm.p90Ms}
                    detail={benchmark.wasm.operation}
                  />
                </div>
              )}
            </div>
          </section>
          <div className="lower">
            <section className="panel evidencePanel">
              <div className="panelHead">
                <div>
                  <h3>Evidence &amp; constraints</h3>
                  <p>What this recommendation is based on.</p>
                </div>
                <span className="pill">
                  {profile ? "LIVE DEVICE" : "AWAITING PROBE"}
                </span>
              </div>
              <div className="evidenceRows">
                <div>
                  <span className="checkCircle">
                    {profile?.compute ? <Check size={12} /> : <span />}
                  </span>
                  <div>
                    <b>WebGPU compute</b>
                    <small>
                      {profile?.compute
                        ? "A WGSL operation executed and returned a validated value."
                        : "Not yet tested on this device."}
                    </small>
                  </div>
                  <em>{profile?.compute ? "Measured locally" : "Unknown"}</em>
                </div>
                <div>
                  <span className="checkCircle neutral">
                    <MemoryStick size={12} />
                  </span>
                  <div>
                    <b>Model artifact size</b>
                    <small>
                      Exact quantized artifact file inventory is not catalogued.
                    </small>
                  </div>
                  <em>Unknown</em>
                </div>
                <div>
                  <span className="checkCircle neutral">
                    <Activity size={12} />
                  </span>
                  <div>
                    <b>Tokens per second</b>
                    <small>
                      Requires explicit model download and inference validation.
                    </small>
                  </div>
                  <em>Not measured</em>
                </div>
              </div>
            </section>
            <aside className="insight">
              <div className="insightIcon">
                <Sparkles size={16} />
              </div>
              <div>
                <h3>Why this verdict?</h3>
                <p>{report.reasons.join(" ")}</p>
                <button onClick={() => setTab("Deployment Planner")}>
                  Explore decision rationale <ArrowUpRight size={13} />
                </button>
              </div>
            </aside>
          </div>
          <footer>
            GPUFit makes local measurements only when you ask. Browser-reported
            memory is a rough system class, never a GPU memory guarantee.
            <span>
              Methodology <ArrowUpRight size={11} />
            </span>
          </footer>
        </div>
      </section>
    </main>
  );
}
function BenchResult({
  label,
  p50,
  p90,
  detail,
}: {
  label: string;
  p50: number | null;
  p90: number | null;
  detail: string;
}) {
  return (
    <div className="benchResult">
      <b>{label}</b>
      <div>
        <span>
          p50 <strong>{p50 == null ? "—" : `${p50} ms`}</strong>
        </span>
        <span>
          p90 <strong>{p90 == null ? "—" : `${p90} ms`}</strong>
        </span>
      </div>
      <small>{detail}</small>
    </div>
  );
}
function Metric({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: string;
}) {
  return (
    <div className="metric">
      <span className={`metricIcon ${tone}`}>{icon}</span>
      <div>
        <span className="metricLabel">{label}</span>
        <b>{value}</b>
        <small>{hint}</small>
      </div>
    </div>
  );
}
