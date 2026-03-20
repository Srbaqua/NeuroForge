// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {InferenceEngine} from "./InferenceEngine.sol";

/// @title NeuroForge Risk Oracle
/// @notice DeFi credit scoring oracle powered by on-chain neural inference.
///         No off-chain oracles. No Chainlink. Pure on-chain ML.
contract RiskOracle {
    InferenceEngine public engine;
    uint256 public creditModelId;
    address public owner;

    enum RiskTier { HIGH_RISK, MEDIUM_RISK, LOW_RISK, MINIMAL_RISK }

    struct RiskScore {
        uint8 score;
        uint8 confidence;
        uint64 timestamp;
        RiskTier tier;
        bool exists;
    }

    mapping(address => RiskScore) public scores;
    uint256 public totalScored;

    event WalletScored(address indexed wallet, uint8 score, uint8 confidence, RiskTier tier);
    event ModelUpdated(uint256 newModelId);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    constructor(address _engine, uint256 _creditModelId) {
        engine = InferenceEngine(_engine);
        creditModelId = _creditModelId;
        owner = msg.sender;
    }

    function setModel(uint256 _modelId) external onlyOwner {
        creditModelId = _modelId;
        emit ModelUpdated(_modelId);
    }

    /// @notice Extract synthetic features from wallet address
    function extractFeatures(address wallet) public view returns (int8[] memory features) {
        features = new int8[](4);
        uint256 seed = uint256(keccak256(abi.encodePacked(wallet, block.chainid)));
        features[0] = int8(int256(uint256(seed % 128)));
        features[1] = int8(int256(uint256((seed >> 8) % 128)));
        features[2] = int8(int256(uint256((seed >> 16) % 128)));
        features[3] = int8(int256(uint256((seed >> 24) % 128)));
    }

    /// @notice Score a wallet using on-chain ML (EVM -> PVM cross-VM)
    function scoreWallet(address wallet)
        external
        returns (uint8 score, uint8 confidence, RiskTier tier)
    {
        int8[] memory features = extractFeatures(wallet);
        (int8[] memory outputs, uint8 conf) = engine.infer(creditModelId, features);

        int8 raw = outputs.length > 0 ? outputs[0] : int8(0);
        int16 scoreRaw = int16(127) + int16(raw);
        score = uint8(uint16(scoreRaw < 0 ? int16(0) : (scoreRaw > 255 ? int16(255) : scoreRaw)));
        confidence = conf;

        if (score < 64) tier = RiskTier.HIGH_RISK;
        else if (score < 128) tier = RiskTier.MEDIUM_RISK;
        else if (score < 192) tier = RiskTier.LOW_RISK;
        else tier = RiskTier.MINIMAL_RISK;

        scores[wallet] = RiskScore(score, confidence, uint64(block.timestamp), tier, true);
        totalScored++;

        emit WalletScored(wallet, score, confidence, tier);
    }

    /// @notice Get cached score
    function getCachedScore(address wallet)
        external view returns (uint8 score, uint8 confidence, uint64 timestamp, RiskTier tier)
    {
        RiskScore memory s = scores[wallet];
        require(s.exists, "Not scored");
        return (s.score, s.confidence, s.timestamp, s.tier);
    }

    /// @notice Check if wallet meets minimum credit threshold (for lending protocols)
    function meetsThreshold(address wallet, uint8 minScore) external view returns (bool) {
        RiskScore memory s = scores[wallet];
        return s.exists && s.score >= minScore;
    }
}
