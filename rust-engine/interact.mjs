// NeuroForge: register model, upload weights, run inference
import { ethers } from "ethers";

const RPC_URL     = "https://services.polkadothub-rpc.com/testnet";
const PRIVATE_KEY = "0x7706a6fde3dbd2fa6ace7950b424d30110afd82e9d53b9d5b2a8cf24df08bdf2";
const CHAIN_ID    = 420420417n;
const CONTRACT    = "0xeb3626d62D167F9e33C45D4B7E8967C8AdAAd175";

const ABI = [
  "function registerModel(uint256 modelId, uint256 layerCount, uint256 inputDim, uint256 outputDim) external",
  "function uploadLayerWeights(uint256 modelId, uint256 layerIndex, uint256 rows, uint256 cols, int8[] calldata weights, int8[] calldata biases, uint8 activation) external",
  "function infer(uint256 modelId, int8[] calldata inputs) external view returns (int8[] memory outputs, uint8 confidence)",
  "function getModelInfo(uint256 modelId) external view returns (uint256 layerCount, uint256 inputDim, uint256 outputDim, bool isReady)",
  "event ModelRegistered(uint256 indexed modelId, uint256 layerCount, uint256 inputDim, uint256 outputDim)",
  "event LayerWeightsUploaded(uint256 indexed modelId, uint256 layerIndex)",
  "event InferenceExecuted(uint256 indexed modelId, uint8 confidence)",
];

const network  = new ethers.Network("paseo-asset-hub", CHAIN_ID);
const provider = new ethers.JsonRpcProvider(RPC_URL, network, { staticNetwork: network });
const wallet   = new ethers.Wallet(PRIVATE_KEY, provider);
const contract = new ethers.Contract(CONTRACT, ABI, wallet);

async function sendTx(name, txPromise) {
  process.stdout.write(`${name}... `);
  const tx = await txPromise;
  const receipt = await tx.wait(1);
  const status = receipt.status === 1 ? "✓" : "FAILED";
  console.log(`${status} (block ${receipt.blockNumber}, gas ${receipt.gasUsed})`);
  return receipt;
}

// ── Model definition ────────────────────────────────────────────────────────
// 3-layer neural net: 4 inputs → 8 hidden → 4 hidden → 2 outputs
// Task: classify XOR-like pattern (demo)
const MODEL_ID    = 1n;
const LAYER_COUNT = 3n;
const INPUT_DIM   = 4n;
const OUTPUT_DIM  = 2n;

// Activation codes: 0=linear, 1=relu, 2=sigmoid, 3=softmax
const RELU    = 1;
const SOFTMAX = 3;

// Layer 0: 4→8  (ReLU)
const W0 = [
   32,  16, -24,  40,  12, -32,  20,  28,
  -16,  32,  24, -12,  40,  16, -28,  24,
   24, -16,  40,  20, -24,  32,  16, -40,
  -32,  24, -16,  36, -20,  28, -12,  32,
];
const B0 = [8, -4, 12, -8, 4, 16, -8, 8];

// Layer 1: 8→4  (ReLU)
const W1 = [
   20, -32,  16, -24,
  -24,  20, -32,  16,
   32, -16,  24, -20,
  -16,  32, -20,  24,
   24, -24,  32, -16,
  -32,  16, -24,  32,
   16, -20,  16, -28,
  -20,  28, -16,  20,
];
const B1 = [4, -4, 8, -8];

// Layer 2: 4→2  (Softmax)
const W2 = [
   40, -40,
  -32,  32,
   28, -28,
  -20,  20,
];
const B2 = [0, 0];

console.log("=== NeuroForge On-Chain Inference Demo ===\n");
console.log(`Contract : ${CONTRACT}`);
console.log(`Wallet   : ${wallet.address}\n`);

// Step 1: Register model
await sendTx("1. Registering model", contract.registerModel(MODEL_ID, LAYER_COUNT, INPUT_DIM, OUTPUT_DIM));

// Step 2: Upload layer weights
await sendTx("2. Uploading layer 0 (4→8, ReLU)",
  contract.uploadLayerWeights(MODEL_ID, 0n, INPUT_DIM, 8n, W0, B0, RELU));

await sendTx("3. Uploading layer 1 (8→4, ReLU)",
  contract.uploadLayerWeights(MODEL_ID, 1n, 8n, 4n, W1, B1, RELU));

await sendTx("4. Uploading layer 2 (4→2, Softmax)",
  contract.uploadLayerWeights(MODEL_ID, 2n, 4n, OUTPUT_DIM, W2, B2, SOFTMAX));

// Step 3: Verify model is ready
const [layerCount, inputDim, outputDim, isReady] = await contract.getModelInfo(MODEL_ID);
console.log(`\nModel info: layers=${layerCount}, in=${inputDim}, out=${outputDim}, ready=${isReady}`);

if (!isReady) {
  console.error("Model not ready — check weight uploads");
  process.exit(1);
}

// Step 4: Run inference on test inputs
console.log("\n=== Running On-Chain Inference ===");
const testCases = [
  { input: [64, 0, 64, 0],    label: "Pattern A (high-low-high-low)" },
  { input: [0, 64, 0, 64],    label: "Pattern B (low-high-low-high)" },
  { input: [64, 64, 64, 64],  label: "Pattern C (all high)" },
  { input: [-64, 32, -32, 64], label: "Pattern D (mixed)" },
];

for (const { input, label } of testCases) {
  try {
    const [outputs, confidence] = await contract.infer(MODEL_ID, input);
    const outArr = outputs.map(v => Number(v));
    const confPct = (Number(confidence) / 255 * 100).toFixed(1);
    const cls = outArr[0] > outArr[1] ? "Class 0" : "Class 1";
    console.log(`  ${label}`);
    console.log(`  → outputs=[${outArr}], confidence=${confPct}%, prediction=${cls}\n`);
  } catch (e) {
    console.error(`  ${label} FAILED:`, e.message);
  }
}

console.log("=== Demo Complete ===");
console.log(`\nExplorer: https://blockscout-asset-hub.parity-testnet.parity.io/address/${CONTRACT}`);
