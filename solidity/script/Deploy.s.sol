// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import {InferenceEngine} from "../src/InferenceEngine.sol";
import {RiskOracle} from "../src/RiskOracle.sol";

contract DeployNeuroForge is Script {
    function run() external {
        address pvmEngine = vm.envAddress("PVM_ENGINE");
        vm.startBroadcast();
        InferenceEngine engine = new InferenceEngine(pvmEngine);
        console.log("InferenceEngine:", address(engine));
        RiskOracle oracle = new RiskOracle(address(engine), 1);
        console.log("RiskOracle:", address(oracle));
        vm.stopBroadcast();
    }
}
