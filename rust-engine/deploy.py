#!/usr/bin/env python
"""Deploy NeuroForge PVM contract via raw JSON-RPC."""
import json, urllib.request, urllib.error

RPC_URL = "https://services.polkadothub-rpc.com/testnet"
PRIVATE_KEY = "0x7706a6fde3dbd2fa6ace7950b424d30110afd82e9d53b9d5b2a8cf24df08bdf2"
FROM_ADDR   = "0xcEC2BB889e4Ca48457b937e080b0a5a61717Eeaa"

def rpc(method, params):
    body = json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params}).encode()
    req  = urllib.request.Request(RPC_URL, data=body, headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())["result"]

# Read bytecode
with open("target/neuroforge.release.polkavm", "rb") as f:
    bytecode = "0x" + f.read().hex()

print(f"Bytecode size: {len(bytecode)//2 - 1} bytes")

# Get nonce
nonce = int(rpc("eth_getTransactionCount", [FROM_ADDR, "latest"]), 16)
print(f"Nonce: {nonce}")

# Get gas price
gas_price = int(rpc("eth_gasPrice", []), 16)
print(f"Gas price: {gas_price}")

# Estimate gas
try:
    gas_est = int(rpc("eth_estimateGas", [{"from": FROM_ADDR, "data": bytecode}]), 16)
    print(f"Gas estimate: {gas_est}")
    gas = int(gas_est * 1.3)
except Exception as e:
    print(f"Gas estimate failed ({e}), using 10_000_000")
    gas = 10_000_000

# Sign and send using eth_signTransaction isn't available on most nodes.
# Use Python eth_account if available, otherwise fallback to cast with file input.
try:
    from eth_account import Account
    signed = Account.sign_transaction({
        "from": FROM_ADDR,
        "nonce": nonce,
        "gas": gas,
        "gasPrice": gas_price,
        "data": bytecode,
        "chainId": 420420417,
    }, PRIVATE_KEY)
    raw_tx = signed.raw_transaction.hex()
    print(f"Signed tx length: {len(raw_tx)} chars")
    result = rpc("eth_sendRawTransaction", ["0x" + raw_tx])
    print(f"Transaction hash: {result}")

    # Wait for receipt
    import time
    print("Waiting for receipt...")
    for _ in range(30):
        time.sleep(3)
        try:
            receipt = rpc("eth_getTransactionReceipt", [result])
            if receipt:
                print(f"\n=== DEPLOYMENT SUCCESS ===")
                print(f"Contract Address: {receipt['contractAddress']}")
                print(f"Block: {int(receipt['blockNumber'], 16)}")
                print(f"Gas used: {int(receipt['gasUsed'], 16)}")
                break
        except:
            pass
    else:
        print("Receipt not found in 90s — check tx hash manually")

except ImportError:
    print("\neth_account not installed.")
    print("Writing signed tx via cast instead...")
    # Write tx params to file for cast to use
    import subprocess, os
    tx_file = "/tmp/neuroforge_tx_data.hex"
    with open(tx_file, "w") as f:
        f.write(bytecode)
    print(f"Bytecode written to {tx_file}")
    print(f"Nonce: {nonce}, Gas: {gas}, GasPrice: {gas_price}")
    print("\nRun this command in a PowerShell or CMD window:")
    print(f'  cast send --private-key {PRIVATE_KEY} --nonce {nonce} --gas-limit {gas} --gas-price {gas_price} --create --rpc-url {RPC_URL} $(cat {tx_file})')
