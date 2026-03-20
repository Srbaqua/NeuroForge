// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title NeuroForge Inference Engine
/// @notice EVM gateway that routes inference calls to the PVM Rust engine.
///         Demonstrates cross-VM calling: Solidity (EVM) -> Rust (PVM).
contract InferenceEngine {
    address public pvmEngine;
    address public owner;
    uint256 public totalInferences;

    event EngineUpdated(address indexed newEngine);
    event InferenceResult(uint256 indexed modelId, address indexed caller, uint8 confidence);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    constructor(address _pvmEngine) {
        pvmEngine = _pvmEngine;
        owner = msg.sender;
    }

    function setEngine(address _pvmEngine) external onlyOwner {
        pvmEngine = _pvmEngine;
        emit EngineUpdated(_pvmEngine);
    }

    /// @notice Cross-VM inference: EVM -> PVM
    function infer(uint256 modelId, int8[] calldata inputs)
        external
        returns (int8[] memory outputs, uint8 confidence)
    {
        (bool success, bytes memory result) = pvmEngine.call(
            abi.encodeWithSignature("infer(uint256,int8[])", modelId, inputs)
        );
        require(success, "PVM inference failed");
        (outputs, confidence) = abi.decode(result, (int8[], uint8));
        totalInferences++;
        emit InferenceResult(modelId, msg.sender, confidence);
    }

    /// @notice Cross-VM model info query
    function getModelInfo(uint256 modelId)
        external
        returns (uint256 layerCount, uint256 inputDim, uint256 outputDim, bool isReady)
    {
        (bool success, bytes memory result) = pvmEngine.call(
            abi.encodeWithSignature("getModelInfo(uint256)", modelId)
        );
        require(success, "PVM call failed");
        (layerCount, inputDim, outputDim, isReady) = abi.decode(result, (uint256, uint256, uint256, bool));
    }

    /// @notice Benchmark: measure gas for cross-VM inference
    function benchmark(uint256 modelId, int8[] calldata inputs)
        external
        returns (uint256 gasUsed, uint8 confidence)
    {
        uint256 gasBefore = gasleft();
        (, confidence) = this.infer(modelId, inputs);
        gasUsed = gasBefore - gasleft();
    }
}
