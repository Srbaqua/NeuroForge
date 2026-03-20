import { useState, useEffect, useRef, useCallback } from "react";

// ── Contract addresses ────────────────────────────────────────────────────────
const CONTRACTS = {
  pvmEngine:       "0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175",
  inferenceEngine: "0x9Ab4aA2D12E98c530E385A6f87B03422E5865fab",
  riskOracle:      "0x5b7DF4603a3612E8a66A865F5f8b0cBDcb1f6857",
};
const RPC      = "https://services.polkadothub-rpc.com/testnet";
const CHAIN_ID = "0x18FE8E41"; // 420420417
const EXPLORER = "https://blockscout-asset-hub.parity-testnet.parity.io";
const MODEL_ID = 1;

// ── Colors ────────────────────────────────────────────────────────────────────
const C = {
  bg:        "#0e0c0a",
  surface:   "#181410",
  surfaceUp: "#201c17",
  border:    "#2c241c",
  borderHi:  "#3d3228",
  text:      "#d4c9bb",
  muted:     "#6b5f54",
  dim:       "#3d3228",
  rust:      "#c8673a",   // primary — terracotta
  rustDim:   "#7a3e22",
  sage:      "#607d47",   // secondary — forest green
  sageDim:   "#39502a",
  amber:     "#b08930",   // highlight
  amberDim:  "#6b5218",
  brick:     "#9e3c30",   // danger
  cream:     "#e8dfd3",
};

// ── ABI helpers (no external deps) ───────────────────────────────────────────
const SEL = {
  infer:        "0x299b2806", // infer(uint256,int8[])
  getModelInfo: "0xefb66ee8", // getModelInfo(uint256)
};

function encodeU256(n) {
  return BigInt(n).toString(16).padStart(64, "0");
}

function encodeInferCall(modelId, inputs) {
  const offset = encodeU256(64);
  const len    = encodeU256(inputs.length);
  const vals   = inputs.map(v => {
    const b = v < 0 ? (BigInt(2) ** BigInt(256)) + BigInt(v) : BigInt(v);
    return b.toString(16).padStart(64, "0");
  }).join("");
  return SEL.infer + encodeU256(modelId) + offset + len + vals;
}

function encodeGetModelInfoCall(modelId) {
  return SEL.getModelInfo + encodeU256(modelId);
}

function decodeInferResult(hex) {
  const d = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (d.length < 192) throw new Error("Response too short");
  const confidence = parseInt(d.slice(64, 128), 16);
  const arrLen     = parseInt(d.slice(128, 192), 16);
  const outputs    = [];
  for (let i = 0; i < arrLen; i++) {
    const raw = parseInt(d.slice(192 + i * 64 + 62, 192 + i * 64 + 64), 16);
    outputs.push(raw >= 128 ? raw - 256 : raw);
  }
  return { outputs, confidence };
}

function decodeModelInfo(hex) {
  const d = hex.startsWith("0x") ? hex.slice(2) : hex;
  return {
    layerCount: parseInt(d.slice(0,   64),  16),
    inputDim:   parseInt(d.slice(64,  128), 16),
    outputDim:  parseInt(d.slice(128, 192), 16),
    isReady:    parseInt(d.slice(192, 256), 16) === 1,
  };
}

async function ethCall(to, calldata) {
  const res = await fetch(RPC, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "eth_call",
      params:  [{ to, data: calldata }, "latest"],
    }),
  });
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

// ── Wallet helpers ────────────────────────────────────────────────────────────
async function requestWallet() {
  if (!window.ethereum) throw new Error("No wallet found. Install MetaMask.");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  const chainId = await window.ethereum.request({ method: "eth_chainId" });
  if (chainId !== CHAIN_ID) {
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: CHAIN_ID,
        chainName: "Polkadot AssetHub Testnet",
        nativeCurrency: { name: "DOT", symbol: "DOT", decimals: 18 },
        rpcUrls: [RPC],
      }],
    });
  }
  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  return accounts[0];
}

// ── Demo patterns ─────────────────────────────────────────────────────────────
const PATTERNS = [
  { label: "A",  inputs: [64, 0, 64, 0],    note: "channels 0 and 2 active" },
  { label: "B",  inputs: [0, 64, 0, 64],    note: "channels 1 and 3 active" },
  { label: "C",  inputs: [64, 64, 64, 64],  note: "all channels at max" },
  { label: "D",  inputs: [-64, 32, -32, 64], note: "mixed polarity" },
];

const TIERS = [
  { name: "HIGH RISK",    range: "0 – 63",   color: C.brick },
  { name: "MEDIUM RISK",  range: "64 – 127",  color: C.amber },
  { name: "LOW RISK",     range: "128 – 191", color: C.sage  },
  { name: "MINIMAL RISK", range: "192 – 255", color: C.rust  },
];

// ── Small components ──────────────────────────────────────────────────────────
function Dot({ color, pulse }) {
  return (
    <span style={{
      display:       "inline-block",
      width:         7, height: 7,
      borderRadius:  "50%",
      background:    color,
      boxShadow:     pulse ? `0 0 0 3px ${color}30` : "none",
      flexShrink:    0,
    }} />
  );
}

function Tag({ children, color = C.muted }) {
  return (
    <span style={{
      fontSize:     10,
      padding:      "2px 7px",
      borderRadius: 3,
      border:       `1px solid ${color}55`,
      color,
      fontFamily:   "monospace",
      letterSpacing: "0.05em",
    }}>{children}</span>
  );
}

function Addr({ address, label }) {
  const short = `${address.slice(0, 8)}…${address.slice(-5)}`;
  return (
    <a
      href={`${EXPLORER}/address/${address}`}
      target="_blank" rel="noreferrer"
      style={{
        display:        "flex",
        alignItems:     "center",
        gap:            8,
        padding:        "7px 12px",
        borderRadius:   5,
        border:         `1px solid ${C.border}`,
        background:     C.surface,
        textDecoration: "none",
        transition:     "border-color 0.15s",
      }}
      onMouseEnter={e => e.currentTarget.style.borderColor = C.borderHi}
      onMouseLeave={e => e.currentTarget.style.borderColor = C.border}
    >
      <Dot color={C.sage} />
      <div>
        <div style={{ fontSize: 10, color: C.muted, fontFamily: "monospace", marginBottom: 1 }}>{label}</div>
        <div style={{ fontSize: 12, color: C.text,  fontFamily: "monospace" }}>{short}</div>
      </div>
    </a>
  );
}

function Stat({ label, value, note, color = C.rust }) {
  return (
    <div style={{
      padding:    "14px 18px",
      borderRadius: 6,
      border:     `1px solid ${C.border}`,
      background: C.surface,
    }}>
      <div style={{ fontSize: 10, color: C.muted, fontFamily: "monospace", textTransform: "uppercase",
        letterSpacing: "0.08em", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {note && <div style={{ fontSize: 10, color: C.dim, marginTop: 3, fontFamily: "monospace" }}>{note}</div>}
    </div>
  );
}

// ── Neural network visualisation (SVG, minimal and clean) ─────────────────────
function NetViz({ inputs, outputs, active }) {
  const layers = [
    { n: 4, label: "in",  vals: inputs  },
    { n: 8, label: "h1",  vals: null    },
    { n: 4, label: "h2",  vals: null    },
    { n: 2, label: "out", vals: outputs },
  ];
  const W = 480, H = 200;
  const xs = [50, 185, 320, 430];

  function yPos(layerIdx, nodeIdx) {
    const n   = layers[layerIdx].n;
    const gap = Math.min(28, (H - 30) / n);
    return H / 2 - ((n - 1) * gap) / 2 + nodeIdx * gap;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxHeight: 200, overflow: "visible" }}>
      {/* connections */}
      {layers.slice(0, -1).map((layer, li) =>
        Array.from({ length: layer.n }, (_, ni) =>
          Array.from({ length: layers[li + 1].n }, (_, nj) => (
            <line
              key={`${li}-${ni}-${nj}`}
              x1={xs[li]} y1={yPos(li, ni)}
              x2={xs[li + 1]} y2={yPos(li + 1, nj)}
              stroke={active ? C.rustDim : C.border}
              strokeWidth={active ? 0.8 : 0.5}
              opacity={active ? 0.4 : 0.25}
              style={{ transition: "all 0.5s" }}
            />
          ))
        )
      )}

      {/* nodes */}
      {layers.map((layer, li) =>
        Array.from({ length: layer.n }, (_, ni) => {
          const val       = layer.vals?.[ni] ?? 0;
          const intensity = layer.vals ? Math.abs(val) / 128 : 0;
          const isPos     = val >= 0;
          const nodeColor = layer.vals
            ? (isPos ? C.rust : C.brick)
            : (active ? C.border : C.dim);
          const fill = layer.vals && intensity > 0.1
            ? nodeColor + Math.round(30 + intensity * 100).toString(16)
            : C.surface;
          return (
            <g key={ni}>
              <circle
                cx={xs[li]} cy={yPos(li, ni)} r={6}
                fill={fill} stroke={nodeColor}
                strokeWidth={layer.vals && intensity > 0.1 ? 1.5 : 0.8}
                style={{ transition: "all 0.4s" }}
              />
              {layer.vals && (
                <text
                  x={xs[li] + (li === 3 ? 12 : -12)}
                  y={yPos(li, ni) + 4}
                  textAnchor={li === 3 ? "start" : "end"}
                  fontSize={9} fill={C.muted} fontFamily="monospace"
                >
                  {val}
                </text>
              )}
            </g>
          );
        })
      )}

      {/* layer labels */}
      {layers.map((layer, li) => (
        <text key={li} x={xs[li]} y={H - 6} textAnchor="middle"
          fontSize={9} fill={C.dim} fontFamily="monospace">{layer.label}</text>
      ))}
    </svg>
  );
}

// ── Confidence bar ────────────────────────────────────────────────────────────
function ConfBar({ value, color = C.rust }) {
  const pct = ((value / 255) * 100).toFixed(1);
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ fontSize: 10, color: C.muted, fontFamily: "monospace" }}>confidence</span>
        <span style={{ fontSize: 10, color, fontFamily: "monospace", fontWeight: 600 }}>{pct}%</span>
      </div>
      <div style={{ height: 4, background: C.border, borderRadius: 2, overflow: "hidden" }}>
        <div style={{
          height: "100%", width: `${pct}%`, borderRadius: 2,
          background: color, transition: "width 0.6s ease",
        }} />
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function NeuroForgeDashboard() {
  const [tab, setTab]           = useState("infer");
  const [modelInfo, setModelInfo] = useState(null);
  const [modelErr, setModelErr]   = useState(null);

  // inference tab
  const [selectedPat, setSelectedPat] = useState(0);
  const [customStr,   setCustomStr]   = useState("64,0,64,0");
  const [inferResult, setInferResult] = useState(null);
  const [inferring,   setInferring]   = useState(false);
  const [inferErr,    setInferErr]    = useState(null);

  // oracle tab
  const [walletAddr,  setWalletAddr]  = useState("0xcEC2BB889e4Ca48457b937e080b0a5a61717Eeaa");
  const [connectedWallet, setConnected] = useState(null);
  const [scoring,     setScoring]     = useState(false);
  const [scoreResult, setScoreResult] = useState(null);
  const [scoreErr,    setScoreErr]    = useState(null);

  // load model info once
  useEffect(() => {
    ethCall(CONTRACTS.pvmEngine, encodeGetModelInfoCall(MODEL_ID))
      .then(hex => setModelInfo(decodeModelInfo(hex)))
      .catch(e  => setModelErr(e.message));
  }, []);

  // Run inference (reads directly from PVM — view call, no wallet needed)
  const runInference = useCallback(async (inputs) => {
    setInferring(true);
    setInferErr(null);
    setInferResult(null);
    try {
      const hex    = await ethCall(CONTRACTS.pvmEngine, encodeInferCall(MODEL_ID, inputs));
      const result = decodeInferResult(hex);
      setInferResult({ ...result, inputs });
    } catch (e) {
      setInferErr(e.message);
    } finally {
      setInferring(false);
    }
  }, []);

  // Score wallet — requires signing a tx (calls RiskOracle which calls InferenceEngine → PVM)
  const connectAndScore = useCallback(async () => {
    setScoring(true);
    setScoreErr(null);
    setScoreResult(null);
    try {
      const account = await requestWallet();
      setConnected(account);

      // encode scoreWallet(address) call
      const selector = "0x69a43e20";
      const addrPadded = walletAddr.toLowerCase().replace("0x", "").padStart(64, "0");
      const data = selector + addrPadded;

      const txHash = await window.ethereum.request({
        method: "eth_sendTransaction",
        params: [{ from: account, to: CONTRACTS.riskOracle, data }],
      });

      // poll for receipt
      let receipt = null;
      for (let i = 0; i < 30 && !receipt; i++) {
        await new Promise(r => setTimeout(r, 3000));
        const res = await fetch(RPC, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc:"2.0", id:1, method:"eth_getTransactionReceipt", params:[txHash] }),
        });
        receipt = (await res.json()).result;
      }
      if (!receipt) throw new Error("Tx not confirmed after 90s");

      // decode WalletScored event: score, confidence, tier (from last log)
      const log = receipt.logs.find(l => l.address.toLowerCase() === CONTRACTS.riskOracle.toLowerCase());
      if (log) {
        const d     = log.data.slice(2);
        const score = parseInt(d.slice(0,  64), 16);
        const conf  = parseInt(d.slice(64, 128), 16);
        const tier  = parseInt(d.slice(128,192), 16);
        setScoreResult({ score, confidence: conf, tier, txHash, address: walletAddr });
      }
    } catch (e) {
      setScoreErr(e.message);
    } finally {
      setScoring(false);
    }
  }, [walletAddr]);

  const tabs = [
    { id: "infer",   label: "Inference" },
    { id: "oracle",  label: "Risk Oracle" },
    { id: "stack",   label: "How it works" },
  ];

  const currentInputs = PATTERNS[selectedPat].inputs;
  const inferOutputs  = inferResult?.outputs ?? [0, 0];
  const inferActive   = !!inferResult;

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text,
      fontFamily: "'Inter', system-ui, sans-serif" }}>

      {/* ── Header ── */}
      <div style={{ borderBottom: `1px solid ${C.border}`, padding: "18px 32px",
        display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 6, background: C.rust,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 15, fontWeight: 800, color: "#fff",
          }}>N</div>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: C.cream, letterSpacing: "-0.02em" }}>
              NeuroForge
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>
              on-chain neural inference · Polkadot AssetHub
            </div>
          </div>
          <Tag color={C.sage}>TESTNET LIVE</Tag>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Addr address={CONTRACTS.pvmEngine}       label="PVM Engine (Rust)" />
          <Addr address={CONTRACTS.inferenceEngine} label="InferenceEngine (EVM)" />
          <Addr address={CONTRACTS.riskOracle}      label="RiskOracle (EVM)" />
        </div>
      </div>

      <div style={{ maxWidth: 860, margin: "0 auto", padding: "28px 24px" }}>

        {/* ── Stats row ── */}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 28 }}>
          <Stat label="Model"          value="4 → 8 → 4 → 2"    note="3-layer FFN, INT8 weights" />
          <Stat label="Gas / call"     value="24,025"            note="~51× cheaper than EVM ML" color={C.sage} />
          <Stat label="Binary"         value="22 KB"             note="RISC-V PVM bytecode"      color={C.amber} />
          {modelInfo
            ? <Stat label="Model status" value={modelInfo.isReady ? "Ready" : "Loading"}
                note={`${modelInfo.layerCount} layers, ${modelInfo.inputDim}→${modelInfo.outputDim}`}
                color={modelInfo.isReady ? C.sage : C.muted} />
            : <Stat label="Model status" value={modelErr ? "Error" : "…"} note={modelErr ?? "fetching from chain"} color={C.muted} />
          }
        </div>

        {/* ── Tabs ── */}
        <div style={{ display: "flex", gap: 0, borderBottom: `1px solid ${C.border}`, marginBottom: 28 }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              padding:      "9px 20px",
              fontSize:     13, fontWeight: 500,
              background:   "none", border: "none", cursor: "pointer",
              color:        tab === t.id ? C.cream : C.muted,
              borderBottom: tab === t.id ? `2px solid ${C.rust}` : "2px solid transparent",
              marginBottom: -1, transition: "color 0.15s",
            }}>{t.label}</button>
          ))}
        </div>

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* TAB: INFERENCE                                                      */}
        {/* ────────────────────────────────────────────────────────────────── */}
        {tab === "infer" && (
          <div>
            <div style={{ color: C.muted, fontSize: 13, marginBottom: 20, lineHeight: 1.6 }}>
              Calls <code style={{ background: C.surface, padding: "1px 5px", borderRadius: 3,
                fontFamily: "monospace", fontSize: 12 }}>infer(uint256,int8[])</code> directly on
              the Rust PVM contract via <code style={{ background: C.surface, padding: "1px 5px",
                borderRadius: 3, fontFamily: "monospace", fontSize: 12 }}>eth_call</code> — no wallet, no gas.
            </div>

            {/* Net visualisation */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, padding: "18px 24px", marginBottom: 20 }}>
              <div style={{ fontSize: 11, color: C.muted, fontFamily: "monospace",
                marginBottom: 14, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Network state
              </div>
              <NetViz
                inputs={inferResult?.inputs ?? PATTERNS[selectedPat].inputs}
                outputs={inferOutputs}
                active={inferActive}
              />
              {inferResult && (
                <div style={{ marginTop: 16 }}>
                  <ConfBar value={inferResult.confidence} />
                </div>
              )}
            </div>

            {/* Pattern selector */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 16 }}>
              {PATTERNS.map((p, i) => (
                <button key={i} onClick={() => { setSelectedPat(i); setCustomStr(p.inputs.join(",")); }}
                  style={{
                    padding:    "11px 10px",
                    borderRadius: 6, cursor: "pointer", textAlign: "left",
                    border:     `1px solid ${selectedPat === i ? C.rust : C.border}`,
                    background: selectedPat === i ? `${C.rust}14` : C.surface,
                    transition: "all 0.15s",
                  }}>
                  <div style={{ fontSize: 12, fontWeight: 600,
                    color: selectedPat === i ? C.rust : C.text }}>
                    Pattern {p.label}
                  </div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 3, fontFamily: "monospace" }}>
                    [{p.inputs.join(", ")}]
                  </div>
                  <div style={{ fontSize: 10, color: C.dim, marginTop: 1 }}>{p.note}</div>
                </button>
              ))}
            </div>

            {/* Custom input + run */}
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
              <div style={{ flex: 1, position: "relative" }}>
                <input
                  value={customStr}
                  onChange={e => setCustomStr(e.target.value)}
                  placeholder="Custom inputs: 64,0,64,0"
                  style={{
                    width: "100%", boxSizing: "border-box",
                    padding:    "10px 14px",
                    borderRadius: 6, fontSize: 13,
                    border:     `1px solid ${C.border}`,
                    background: C.surface, color: C.text,
                    fontFamily: "monospace", outline: "none",
                    transition: "border-color 0.15s",
                  }}
                  onFocus={e => e.target.style.borderColor = C.rust}
                  onBlur={e  => e.target.style.borderColor = C.border}
                />
              </div>
              <button
                onClick={() => {
                  const parsed = customStr.split(",").map(Number);
                  if (parsed.length === 4 && parsed.every(n => !isNaN(n))) runInference(parsed);
                  else setInferErr("Need exactly 4 numbers: e.g. 64,0,64,0");
                }}
                disabled={inferring}
                style={{
                  padding:    "10px 24px", borderRadius: 6, border: "none",
                  cursor:     inferring ? "not-allowed" : "pointer",
                  background: inferring ? C.border : C.rust,
                  color:      inferring ? C.muted : "#fff",
                  fontWeight: 600, fontSize: 13, transition: "background 0.15s",
                  whiteSpace: "nowrap",
                }}>
                {inferring ? "calling chain…" : "Run on-chain"}
              </button>
            </div>

            {inferErr && (
              <div style={{ padding: "10px 14px", borderRadius: 6, background: `${C.brick}18`,
                border: `1px solid ${C.brick}44`, color: C.brick, fontSize: 12, fontFamily: "monospace",
                marginBottom: 16 }}>
                {inferErr}
              </div>
            )}

            {inferResult && (
              <div style={{ background: C.surface, border: `1px solid ${C.borderHi}`,
                borderRadius: 8, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between",
                  alignItems: "flex-start", marginBottom: 16 }}>
                  <div style={{ fontSize: 11, color: C.muted, fontFamily: "monospace",
                    textTransform: "uppercase", letterSpacing: "0.08em" }}>Result</div>
                  <Tag color={C.sage}>24,025 gas · live chain</Tag>
                </div>

                <div style={{ display: "flex", gap: 32, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 10, color: C.muted, marginBottom: 6 }}>Predicted class</div>
                    <div style={{ fontSize: 44, fontWeight: 800, color: C.rust, lineHeight: 1,
                      fontVariantNumeric: "tabular-nums" }}>
                      {inferResult.outputs[0] > inferResult.outputs[1] ? 0 : 1}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: C.muted, marginBottom: 6 }}>Raw outputs</div>
                    <div style={{ fontSize: 18, fontWeight: 600, color: C.text, fontFamily: "monospace" }}>
                      [{inferResult.outputs.join(", ")}]
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: C.muted, marginBottom: 6 }}>Confidence</div>
                    <div style={{ fontSize: 18, fontWeight: 600, color: C.sage }}>
                      {(inferResult.confidence / 255 * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* TAB: RISK ORACLE                                                    */}
        {/* ────────────────────────────────────────────────────────────────── */}
        {tab === "oracle" && (
          <div>
            <div style={{ color: C.muted, fontSize: 13, marginBottom: 20, lineHeight: 1.6 }}>
              Sends a transaction to <code style={{ background: C.surface, padding: "1px 5px",
                borderRadius: 3, fontFamily: "monospace", fontSize: 12 }}>RiskOracle.scoreWallet()</code>,
              which calls the InferenceEngine, which calls the Rust PVM — full cross-VM pipeline.
              Requires a wallet.
            </div>

            {/* Call chain diagram */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, padding: "14px 18px", marginBottom: 20,
              fontFamily: "monospace", fontSize: 11, color: C.muted }}>
              <span style={{ color: C.rust }}>RiskOracle.scoreWallet()</span>
              <span style={{ color: C.dim }}> → </span>
              <span style={{ color: C.amber }}>InferenceEngine.infer()</span>
              <span style={{ color: C.dim }}> → </span>
              <span style={{ color: C.sage }}>PVM Rust.infer()</span>
              <span style={{ color: C.dim }}> → </span>
              <span style={{ color: C.text }}>neural forward pass</span>
            </div>

            {/* Input */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, padding: 18, marginBottom: 16 }}>
              <label style={{ fontSize: 11, color: C.muted, fontFamily: "monospace",
                textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 8 }}>
                Wallet to score
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  value={walletAddr}
                  onChange={e => setWalletAddr(e.target.value)}
                  style={{
                    flex: 1, padding: "10px 14px", borderRadius: 6, fontSize: 12,
                    border: `1px solid ${C.border}`, background: C.surfaceUp,
                    color: C.text, outline: "none", fontFamily: "monospace",
                    transition: "border-color 0.15s",
                  }}
                  onFocus={e => e.target.style.borderColor = C.amber}
                  onBlur={e  => e.target.style.borderColor = C.border}
                />
                <button
                  onClick={connectAndScore}
                  disabled={scoring}
                  style={{
                    padding: "10px 22px", borderRadius: 6, border: "none",
                    cursor:  scoring ? "not-allowed" : "pointer",
                    background: scoring ? C.border : C.amber,
                    color:   scoring ? C.muted : "#fff",
                    fontWeight: 600, fontSize: 13, whiteSpace: "nowrap",
                    transition: "background 0.15s",
                  }}>
                  {scoring ? "submitting tx…" : connectedWallet ? "Score" : "Connect & Score"}
                </button>
              </div>
              {connectedWallet && (
                <div style={{ fontSize: 10, color: C.muted, fontFamily: "monospace", marginTop: 6 }}>
                  connected: {connectedWallet.slice(0, 10)}…{connectedWallet.slice(-4)}
                </div>
              )}
            </div>

            {scoreErr && (
              <div style={{ padding: "10px 14px", borderRadius: 6, background: `${C.brick}18`,
                border: `1px solid ${C.brick}44`, color: C.brick, fontSize: 12,
                fontFamily: "monospace", marginBottom: 16 }}>{scoreErr}</div>
            )}

            {scoreResult && (() => {
              const tier    = TIERS[scoreResult.tier] ?? TIERS[1];
              const scorePct = (scoreResult.score / 255 * 100).toFixed(1);
              return (
                <div style={{ background: C.surface, border: `1px solid ${C.borderHi}`,
                  borderRadius: 8, padding: 24 }}>
                  <div style={{ display: "flex", justifyContent: "space-between",
                    alignItems: "center", marginBottom: 20 }}>
                    <span style={{
                      fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 4,
                      background: `${tier.color}20`, color: tier.color,
                      fontFamily: "monospace", letterSpacing: "0.05em",
                    }}>{tier.name}</span>
                    <a href={`${EXPLORER}/tx/${scoreResult.txHash}`} target="_blank" rel="noreferrer"
                      style={{ fontSize: 10, color: C.muted, fontFamily: "monospace",
                        textDecoration: "none" }}>
                      tx ↗
                    </a>
                  </div>

                  <div style={{ display: "flex", gap: 32, flexWrap: "wrap", marginBottom: 20 }}>
                    <div>
                      <div style={{ fontSize: 10, color: C.muted, marginBottom: 4 }}>Credit score</div>
                      <div style={{ fontSize: 48, fontWeight: 800, color: tier.color,
                        lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                        {scoreResult.score}
                      </div>
                      <div style={{ fontSize: 10, color: C.dim, fontFamily: "monospace" }}>/255</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: C.muted, marginBottom: 4 }}>Confidence</div>
                      <div style={{ fontSize: 24, fontWeight: 700, color: C.text }}>
                        {(scoreResult.confidence / 255 * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontSize: 10, color: C.muted, marginBottom: 8 }}>Score bar</div>
                      <div style={{ height: 6, background: C.border, borderRadius: 3, overflow: "hidden" }}>
                        <div style={{
                          height: "100%", width: `${scorePct}%`, borderRadius: 3,
                          background: tier.color, transition: "width 0.7s ease",
                        }} />
                      </div>
                    </div>
                  </div>

                  <div style={{ padding: "8px 12px", background: C.surfaceUp, borderRadius: 5,
                    fontSize: 10, color: C.muted, fontFamily: "monospace" }}>
                    {scoreResult.address}
                  </div>
                </div>
              );
            })()}

            {/* Tier legend */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)",
              gap: 8, marginTop: 20 }}>
              {TIERS.map((t, i) => (
                <div key={i} style={{ padding: "10px 12px", borderRadius: 6,
                  border: `1px solid ${t.color}33`,
                  background: `${t.color}0a`, textAlign: "center" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: t.color,
                    fontFamily: "monospace" }}>{t.name}</div>
                  <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>{t.range}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* TAB: HOW IT WORKS                                                   */}
        {/* ────────────────────────────────────────────────────────────────── */}
        {tab === "stack" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            {/* Call flow */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, padding: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.cream, marginBottom: 16 }}>
                Cross-VM execution path
              </div>
              {[
                { step: "1", vm: "EVM", color: C.amber,
                  text: "User sends tx to RiskOracle.scoreWallet(address)" },
                { step: "2", vm: "EVM", color: C.amber,
                  text: "Oracle extracts 4 features from the wallet address via keccak256" },
                { step: "3", vm: "EVM", color: C.amber,
                  text: "Calls InferenceEngine.infer(modelId, features)" },
                { step: "4", vm: "PVM", color: C.rust,
                  text: "Engine issues a low-level cross-VM .call() to the Rust PVM contract" },
                { step: "5", vm: "RISC-V", color: C.sage,
                  text: "PVM runs the 3-layer forward pass: matmul + ReLU + Softmax in INT8" },
                { step: "6", vm: "→ EVM", color: C.text,
                  text: "Result propagates back through InferenceEngine → RiskOracle → event log" },
              ].map((s, i) => (
                <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start",
                  padding: "8px 0", borderBottom: i < 5 ? `1px solid ${C.border}` : "none" }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: "50%", flexShrink: 0, marginTop: 1,
                    background: `${s.color}18`, border: `1px solid ${s.color}44`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 10, fontWeight: 700, color: s.color, fontFamily: "monospace",
                  }}>{s.step}</div>
                  <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>{s.text}</div>
                  <Tag color={s.color}>{s.vm}</Tag>
                </div>
              ))}
            </div>

            {/* Two-column info */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div style={{ background: C.surface, border: `1px solid ${C.border}`,
                borderRadius: 8, padding: 18 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: C.rust, marginBottom: 10 }}>
                  Why Rust + PVM?
                </div>
                <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.8 }}>
                  The EVM interprets bytecode. PVM executes native RISC-V. Matrix multiply in Rust
                  with INT8 fixed-point arithmetic runs at processor speed — no interpreter overhead,
                  no floating point, 22 KB of compiled bytecode.
                </div>
              </div>
              <div style={{ background: C.surface, border: `1px solid ${C.border}`,
                borderRadius: 8, padding: 18 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: C.sage, marginBottom: 10 }}>
                  Zero oracles
                </div>
                <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.8 }}>
                  No Chainlink. No off-chain APIs. No TEE. The neural weights live in contract
                  storage, the forward pass runs on-chain, and every call is verifiable by
                  any full node. Results are deterministic.
                </div>
              </div>
            </div>

            {/* Tech tags */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, padding: 16 }}>
              <div style={{ fontSize: 11, color: C.muted, fontFamily: "monospace",
                marginBottom: 10 }}>stack</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {[
                  "Rust · no_std", "PolkaVM · RISC-V", "pallet-revive",
                  "alloy-sol-types", "picoalloc", "INT8 quantization",
                  "Solidity 0.8.24", "Foundry", "Cross-VM calls",
                  "Polkadot AssetHub testnet",
                ].map(t => (
                  <span key={t} style={{ padding: "3px 9px", borderRadius: 4,
                    border: `1px solid ${C.border}`, color: C.muted,
                    fontSize: 11, fontFamily: "monospace" }}>{t}</span>
                ))}
              </div>
            </div>

            {/* Contract table */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, overflow: "hidden" }}>
              <div style={{ padding: "12px 18px", borderBottom: `1px solid ${C.border}`,
                fontSize: 11, fontWeight: 600, color: C.muted, fontFamily: "monospace",
                textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Deployed contracts
              </div>
              {[
                { label: "PVM Engine",       addr: CONTRACTS.pvmEngine,       note: "Rust / RISC-V · 22 KB" },
                { label: "InferenceEngine",  addr: CONTRACTS.inferenceEngine,  note: "Solidity EVM · EVM→PVM bridge" },
                { label: "RiskOracle",       addr: CONTRACTS.riskOracle,       note: "Solidity EVM · DeFi credit scoring" },
              ].map((c, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between",
                  alignItems: "center", padding: "12px 18px",
                  borderBottom: i < 2 ? `1px solid ${C.border}` : "none" }}>
                  <div>
                    <div style={{ fontSize: 13, color: C.text, fontWeight: 500 }}>{c.label}</div>
                    <div style={{ fontSize: 10, color: C.muted, fontFamily: "monospace",
                      marginTop: 2 }}>{c.note}</div>
                  </div>
                  <a href={`${EXPLORER}/address/${c.addr}`} target="_blank" rel="noreferrer"
                    style={{ fontSize: 11, color: C.muted, fontFamily: "monospace",
                      textDecoration: "none" }}>
                    {c.addr.slice(0, 10)}…{c.addr.slice(-4)} ↗
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Footer ── */}
        <div style={{ marginTop: 40, paddingTop: 18, borderTop: `1px solid ${C.border}`,
          display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <span style={{ fontSize: 11, color: C.dim, fontFamily: "monospace" }}>
            Polkadot Solidity Hackathon 2026 · Track 2: PVM Smart Contracts
          </span>
          <div style={{ display: "flex", gap: 16 }}>
            <a href={`${EXPLORER}/address/${CONTRACTS.pvmEngine}`} target="_blank" rel="noreferrer"
              style={{ fontSize: 11, color: C.muted, textDecoration: "none", fontFamily: "monospace" }}>
              Explorer ↗
            </a>
            <a href="https://github.com" target="_blank" rel="noreferrer"
              style={{ fontSize: 11, color: C.muted, textDecoration: "none", fontFamily: "monospace" }}>
              GitHub ↗
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}
