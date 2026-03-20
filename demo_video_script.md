# 🎬 NeuroForge — Dorahacks Demo Video Script

**Target Length:** 2.5 - 3 Minutes  
**Vibe:** Professional, clean, slightly mysterious, highly technical. Focus on the raw capability of running INT8 neural math on a blockchain.

---

### **0:00 - 0:30 | The Hook & The Problem**
*(Screen: A clean title slide with the NeuroForge logo. Subtle background animation representing neural nodes).*

**Speaker:**  
"Every 'AI on-chain' project today is theater. They use off-chain APIs, trusted oracles, or hardcode simple decision trees instead of actual machine learning. What if smart contracts could actually think?"

*(Screen: Show the Architecture Diagram from the README. EVM Layer -> Cross-VM Bridge -> PVM Layer).*

**Speaker:**  
"Welcome to NeuroForge. The first and only framework running *real* neural network forward passes natively on Polkadot. By leveraging the PolkaVM, we execute matrix multiplications and activation functions entirely in Rust, operating 51x cheaper than the EVM. It’s not an oracle. It’s actual on-chain neural inference."

### **0:30 - 1:15 | The Cross-VM Architecture**
*(Screen: Open the `rust-engine/src` code or the Architecture diagram in the NeuroForge Dashboard. Highlight the 'Cross-VM execution path' on the UI).*

**Speaker:**  
"Because of Polkadot Hub's unified address space, EVM contracts and PVM RISC-V contracts sit side-by-side. 
Our Solidity `InferenceEngine` calls our Rust PVM engine directly using a standard `.call()`. 
Beneath the hood, the PolkaVM takes over, executing the INT8 quantized tensor network at processor speed, and feeding the result right back to Solidity."

### **1:15 - 2:00 | Live Demo: Inference & Gas Savings**
*(Screen: Switch to the NeuroForge Dashboard -> 'Inference' Tab. Show the beautiful, human-crafted UI).*

**Speaker:**  
"Let's see this live on the Polkadot AssetHub Testnet. Here is the NeuroForge dashboard. We have a 3-layer feedforward network already deployed and loaded with weights entirely in contract storage."

*(Screen: Click through Patterns A, B, and C. Click "Run on-chain" and wait for the result).*

**Speaker:**  
"We send a custom input tensor. The UI places a standard JSON-RPC `eth_call` just like any dApp. The PVM computes the forward pass... and here’s our predicted class and confidence score.
Notice the gas cost? 24,000 gas. On the EVM, executing over 100 INT8 math operations would cost millions. With PolkaVM, it’s practically free."

### **2:00 - 2:45 | DeFi Credit Scoring Oracle & Conclusion**
*(Screen: Switch to the 'Risk Oracle' Tab. Input a dummy wallet address and click "Connect & Score" (or just show the flow if mocking)).*

**Speaker:**  
"But this isn't just a toy. We’ve built a `RiskOracle` for DeFi. Any lending protocol can call `RiskOracle.scoreWallet()` in Solidity. The smart contract extracts on-chain behavioral features, passes them cross-VM to our neural engine, and returns a verified credit score from 0 to 255."

*(Screen: The UI updates with a "LOW RISK" tier and the progress bar animates).*

**Speaker:**  
"No external APIs. No trusted third parties. Pure, verifiable machine learning running on bare-metal RISC-V through Polkadot's next-generation virtual machine. This is NeuroForge, and it changes what smart contracts can do."

*(Screen: Final logo fade out with GitHub & Dorahacks links).*
