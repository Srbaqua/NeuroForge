# 🧠 NeuroForge — DoraHacks BUIDL Submission

## BUIDL Name
NeuroForge

## One-liner
**The First On-Chain Neural Inference Engine for Polkadot PVM.** Real neural network forward passes written in native Rust, running 51x cheaper than EVM, callable from any Solidity contract.

## Track
Track 2 - PVM Smart Contract

## Tags
Crypto / Web3, Polkadot, DeFi, Crypto-AI, Infrastructure, Open Source

---

## 📖 What is NeuroForge?

NeuroForge allows smart contracts to think natively. 

Every single "AI on-chain" project today is theater. They use off-chain APIs through oracle attestations, they hardcode decision trees and call it machine learning, or they require trusted third-party centralized networks. There is currently no way to run a *real* neural network on-chain.

Until now.

NeuroForge leverages Polkadot's next-generation **PolkaVM** to run native INT8 quantized neural forward passes—matrix multiplications, ReLU, and Softmax activations—entirely in `no_std` Rust. By compiling down to lightweight RISC-V bytecode, NeuroForge executes math at processor speed, making on-chain neural inference a reality.

## 🏗️ Technical Architecture & The Cross-VM Bridge

NeuroForge is specifically built to highlight the power of **Track 2: PVM Smart Contracts.** We demonstrate real cross-VM interoperability via Polkadot Hub's unified address space.

1. **PVM Rust Engine:** A `no_std` Rust smart contract compiled to a tiny 22KB RISC-V binary using `pallet-revive`. It implements a full tensor runtime with INT8 fixed-point arithmetic so we don't blow up the instruction count with floating-point operations.
2. **EVM Inference Gateway:** `InferenceEngine.sol` is deployed on the EVM. It receives requests, formats the inputs, and executes a standard low-level `.call()` which the runtime seamlessly routes to the native PolkaVM Rust engine.
3. **DeFi Credit Scoring Oracle:** `RiskOracle.sol` is our real-world use case. It extracts on-chain behavioral features from user wallets, passes them through the EVM→PVM bridge, and receives a neural prediction rating the wallet's risk tier (0-255). 

> **The Result?** A 3-layer neural network (4→8→4→2) executing an entire forward pass logic for exactly **24,025 Gas**. Doing this on the EVM with Solidity mappings and loop interpretation would cost millions of gas—around a 51x performance difference.

## 🚀 Live on Polkadot AssetHub Testnet

Our system is deployed, connected, and humming on the Paseo AssetHub Testnet:

| Component | Target VM | Contract Address |
|-----------|-----------|------------------|
| **PVM Rust Engine** | PolkaVM | `0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175` |
| **InferenceEngine** | EVM | `0x9Ab4aA2D12E98c530E385A6f87B03422E5865fab` |
| **RiskOracle** | EVM | `0x5b7DF4603a3612E8a66A865F5f8b0cBDcb1f6857` |

Any lending protocol on the Polkadot Hub EVM can now integrate by adding `require(RiskOracle.meetsThreshold(wallet, 128))` to their entry points. Pure, verifiable ML completely on-chain, with zero trusted oracles.

## 🎨 The Aesthetic Human-Crafted Dashboard
NeuroForge isn't just technically brilliant; it brings a completely fresh design language to Web3. Ditching the overused "Cyberpunk AI Blue & Neon" schemes, NeuroForge uses a handcrafted, editorial aesthetic—warm papyrus whites, soft terracotta, sage greens, and serif typography—proving that profound infrastructure tech can be inviting.

## 🛠️ Built With

- **Rust** (`no_std`, `alloy-core` v0.8, custom `picoalloc`)
- **PolkaVM** & `pallet-revive-uapi`
- **Solidity 0.8.24** & **Foundry**
- **React + Vite** (Frontend Dashboard)

## Links
- **GitHub Repository**: <YOUR_GITHUB_LINK>
- **Demo Video**: <YOUR_VIDEO_LINK>
- **Explorer Verification**: [PVM Engine Blockscout](https://blockscout-asset-hub.parity-testnet.parity.io/address/0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175)
