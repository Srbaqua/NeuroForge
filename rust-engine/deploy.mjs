// NeuroForge PVM contract deployment script
import { ethers } from "ethers";
import { readFileSync } from "fs";

const RPC_URL     = "https://services.polkadothub-rpc.com/testnet";
const PRIVATE_KEY = "0x7706a6fde3dbd2fa6ace7950b424d30110afd82e9d53b9d5b2a8cf24df08bdf2";
const CHAIN_ID    = 420420417n;

const network = new ethers.Network("paseo-asset-hub", CHAIN_ID);
const provider = new ethers.JsonRpcProvider(RPC_URL, network, {
  staticNetwork: network,
});

const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
console.log("Deploying from:", wallet.address);

const bytecodeRaw = readFileSync("target/neuroforge.release.polkavm");
const bytecode = "0x" + bytecodeRaw.toString("hex");
console.log(`Bytecode: ${bytecodeRaw.length} bytes`);

try {
  const nonce = await provider.getTransactionCount(wallet.address, "latest");
  const feeData = await provider.getFeeData();
  console.log("Nonce:", nonce);
  console.log("Gas price:", feeData.gasPrice?.toString());

  // Estimate gas
  let gasLimit;
  try {
    const est = await provider.estimateGas({ from: wallet.address, data: bytecode });
    gasLimit = est * 130n / 100n; // +30% buffer
    console.log("Gas estimate:", est.toString(), "→ using:", gasLimit.toString());
  } catch (e) {
    gasLimit = 10_000_000n;
    console.log("Gas estimate failed, using default:", gasLimit.toString());
  }

  const tx = await wallet.sendTransaction({
    data: bytecode,
    gasLimit,
    gasPrice: feeData.gasPrice,
    chainId: CHAIN_ID,
  });

  console.log("\nTransaction sent!");
  console.log("Tx hash:", tx.hash);
  console.log("Waiting for confirmation...");

  const receipt = await tx.wait(1);

  console.log("\n=== DEPLOYMENT SUCCESS ===");
  console.log("Contract Address:", receipt.contractAddress);
  console.log("Block number:    ", receipt.blockNumber);
  console.log("Gas used:        ", receipt.gasUsed.toString());
  console.log("Status:          ", receipt.status === 1 ? "Success" : "FAILED");

} catch (err) {
  console.error("\nDeployment failed:", err.message);
  if (err.data) console.error("Error data:", err.data);
  process.exit(1);
}
