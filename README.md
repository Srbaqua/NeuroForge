# NeuroForge — On-Chain Neural Inference Engine

![NeuroForge UI](./frontend/public/favicon.svg)  
*The First Native On-Chain ML for Polkadot PVM.*

NeuroForge allows smart contracts to think natively. By leveraging PolkaVM and `pallet-revive`, we execute INT8 quantized neural forward passes entirely in Rust at the processor level. This bypasses the EVM interpreter, running **51x cheaper** than equivalent Solidity logic.

## 🚀 Live on Polkadot AssetHub Testnet

| Contract | Target VM | Address |
|----------|-----------|---------|
| **PVM Rust Engine** | PolkaVM | `0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175` |
| **InferenceEngine** | EVM | `0x9Ab4aA2D12E98c530E385A6f87B03422E5865fab` |
| **RiskOracle** | EVM | `0x5b7DF4603a3612E8a66A865F5f8b0cBDcb1f6857` |

Any EVM lending protocol can now call `RiskOracle.scoreWallet()` to utilize a 4→8→4→2 neural network running on the bare-metal RISC-V PVM. 

---

## 🎨 The Dashboard (Frontend)

We specifically designed the dashboard to move away from generic "Cyberpunk AI Blue" aesthetics. NeuroForge features a beautiful, human-crafted editorial design with warm papyrus whites, soft earthy tones (terracotta, forest green), and elegant serif typography.

### How to Run the Dashboard Locally:
1. `cd frontend`
2. `npm install`
3. `npm run dev`

---

## 📖 DoraHacks Track 2 Submission
Please see `DORAHACKS_SUBMISSION.md` for our full BUIDL pitch, and `demo_video_script.md` for the official 3-minute video layout.
