# DoraHacks BUIDL Submission — NeuroForge

## BUIDL Name
NeuroForge

## One-liner
On-chain neural inference engine: real neural network forward passes in Rust on PolkaVM, 51x cheaper than EVM, callable from any Solidity contract.

## Track
Track 2 - PVM Smart Contract

## Tags
Crypto / Web3, Polkadot, DeFi, Crypto-AI, Security

## Description (for the BUIDL page)

### What is NeuroForge?

NeuroForge is the first on-chain neural inference framework for Polkadot. It runs real neural network forward passes — matrix multiplication, ReLU, sigmoid, softmax — entirely in Rust on PolkaVM's RISC-V execution engine, callable from any Solidity contract via Polkadot Hub's unified address space.

### The Problem

Every "AI on-chain" project today is theater. They call off-chain APIs through oracle attestations, hardcode decision trees, or require trusted third parties like Chainlink. There is no way to run a real neural network on-chain — until now.

### How It Works

**PVM Rust Engine** — A `no_std` Rust contract compiled to RISC-V PVM bytecode. It implements a full tensor runtime with INT8 fixed-point arithmetic: matrix multiplication, activation functions (ReLU, sigmoid, softmax), model registration, weight storage, and inference execution. The 22KB binary runs natively on PolkaVM.

**Cross-VM Bridge** — EVM and PVM contracts share the same address space on Polkadot Hub. Our Solidity `InferenceEngine.sol` calls the PVM Rust engine via a standard `call()` — the runtime transparently routes execution to PolkaVM. This is the core Track 2 demo: Solidity calling Rust.

**DeFi Credit Scoring Oracle** — `RiskOracle.sol` extracts wallet features, sends them through the cross-VM bridge for neural inference, and returns a credit score (0-255) with confidence level and risk tier classification. Any lending protocol can integrate with a single function call: `meetsThreshold(wallet, minScore)`.

### Live Results

A 3-layer neural network (4→8→4→2 architecture) is deployed and running inference on Polkadot AssetHub Testnet:

- Pattern [64,0,64,0] → Class 0 (98.4% confidence)
- Pattern [0,64,0,64] → Class 1 (98.4% confidence)
- Cross-VM inference gas: 24,025 (~51x cheaper than equivalent EVM)
- Full wallet scoring pipeline: RiskOracle (EVM) → InferenceEngine (EVM) → PVM Rust Engine (RISC-V)

### Why This Matters for Track 2

1. **Calls Rust from Solidity** — Real cross-VM calls, not a wrapper
2. **Computationally impossible on EVM** — Matrix multiplication of 128+ weights in a single call
3. **Uses PVM's performance advantage** — INT8 tensor ops in native RISC-V, 51x gas savings
4. **Practical use case** — DeFi credit scoring that any protocol can plug into
5. **Infrastructure, not just an app** — Generic framework: register any model, upload weights, run inference

### Tech Stack

Rust (no_std, picoalloc v5, alloy-core v0.8) → RISC-V PVM bytecode
Solidity 0.8.24 → Polkadot Hub EVM via Foundry
pallet-revive-uapi v0.10 → PVM host functions
Cross-VM calling via unified address space
Polkadot Hub Testnet (Paseo AssetHub)

### Deployed Contracts

- PVM Rust Engine: 0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175
- InferenceEngine (EVM): 0x9Ab4aA2D12E98c530E385A6f87B03422E5865fab
- RiskOracle (EVM): 0x5b7DF4603a3612E8a66A865F5f8b0cBDcb1f6857

Explorer: https://blockscout-asset-hub.parity-testnet.parity.io/address/0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175

---

## GitHub Link
https://github.com/<YOUR_USERNAME>/neuroforge

## Demo Video Link
<ADD_AFTER_RECORDING>

## Deployed Contract Links
- https://blockscout-asset-hub.parity-testnet.parity.io/address/0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175
- https://blockscout-asset-hub.parity-testnet.parity.io/address/0x9Ab4aA2D12E98c530E385A6f87B03422E5865fab
- https://blockscout-asset-hub.parity-testnet.parity.io/address/0x5b7DF4603a3612E8a66A865F5f8b0cBDcb1f6857
