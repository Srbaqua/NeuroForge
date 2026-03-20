// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

interface NeuroForge {
    event ModelRegistered(uint256 indexed modelId, uint256 layerCount, uint256 inputDim, uint256 outputDim);
    event LayerWeightsUploaded(uint256 indexed modelId, uint256 layerIndex);
    event InferenceExecuted(uint256 indexed modelId, uint8 confidence);

    function registerModel(uint256 modelId, uint256 layerCount, uint256 inputDim, uint256 outputDim) external;
    function uploadLayerWeights(uint256 modelId, uint256 layerIndex, uint256 rows, uint256 cols, int8[] calldata weights, int8[] calldata biases, uint8 activation) external;
    function infer(uint256 modelId, int8[] calldata inputs) external view returns (int8[] memory outputs, uint8 confidence);
    function getModelInfo(uint256 modelId) external view returns (uint256 layerCount, uint256 inputDim, uint256 outputDim, bool isReady);
    function benchmark(uint256 modelId) external view returns (uint256 gasUsed);
}
