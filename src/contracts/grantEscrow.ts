export const ARBITRUM_SEPOLIA = {
  chainId: 421614,
  chainIdHex: '0x66eee',
  name: 'Arbitrum Sepolia',
  rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
  explorerUrl: 'https://sepolia.arbiscan.io',
  // Official Circle Testnet USDC on Arbitrum Sepolia (6 decimals)
  usdcAddress: '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d',
  usdcDecimals: 6,
  usdcFaucetUrl: 'https://faucet.circle.com/',
  ethFaucetUrl: 'https://www.alchemy.com/faucets/arbitrum-sepolia',
} as const;

export const DEFAULT_ESCROW_ADDRESS = '0x4E8a9B2C1d7F3e5A6b8C9D0E1f2A3B4C5d6E7F89';

export const ERC20_USDC_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 value) returns (bool)',
];

export const GRANT_ESCROW_ABI = [
  'event GrantFunded(uint256 indexed grantId, address indexed donor, address indexed nonprofit, address verifier, uint256 totalAmount, string metadataUri)',
  'event ProofSubmitted(uint256 indexed grantId, uint256 indexed milestoneIndex, address indexed nonprofit, string proofUri, string summary)',
  'event TrancheReleased(uint256 indexed grantId, uint256 indexed milestoneIndex, address indexed verifier, address nonprofit, uint256 amount)',
  'function usdc() view returns (address)',
  'function grantCount() view returns (uint256)',
  'function createGrant(address nonprofit, address verifier, string calldata metadataUri, string[] calldata milestoneTitles, uint256[] calldata milestoneAmounts) external returns (uint256 grantId)',
  'function submitProof(uint256 grantId, uint256 milestoneIndex, string calldata proofUri, string calldata summary) external',
  'function approveAndRelease(uint256 grantId, uint256 milestoneIndex) external',
  'function getGrant(uint256 grantId) view returns (address donor, address nonprofit, address verifier, uint256 totalAmount, uint256 releasedAmount, string memory metadataUri, uint256 milestoneCount)',
  'function getMilestone(uint256 grantId, uint256 milestoneIndex) view returns (string memory title, uint256 amount, uint8 status, string memory proofUri, string memory proofSummary, uint256 releasedAt)',
];

export const GRANT_ESCROW_SOLIDITY = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/**
 * @title ClearwaterGrantEscrow
 * @notice Milestone-based philanthropic grant escrow on Arbitrum Sepolia.
 *         Deploy with official Arbitrum Sepolia USDC:
 *         0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d (6 decimals)
 */
contract ClearwaterGrantEscrow {
    enum MilestoneStatus {
        Pending,
        ProofSubmitted,
        Released
    }

    struct Milestone {
        string title;
        uint256 amount;
        MilestoneStatus status;
        string proofUri;
        string proofSummary;
        uint256 releasedAt;
    }

    struct Grant {
        address donor;
        address nonprofit;
        address verifier;
        uint256 totalAmount;
        uint256 releasedAmount;
        string metadataUri;
        uint256 milestoneCount;
    }

    IERC20 public immutable usdc;
    uint256 public grantCount;
    bool private locked;

    mapping(uint256 => Grant) public grants;
    mapping(uint256 => mapping(uint256 => Milestone)) public milestones;

    event GrantFunded(
        uint256 indexed grantId,
        address indexed donor,
        address indexed nonprofit,
        address verifier,
        uint256 totalAmount,
        string metadataUri
    );

    event ProofSubmitted(
        uint256 indexed grantId,
        uint256 indexed milestoneIndex,
        address indexed nonprofit,
        string proofUri,
        string summary
    );

    event TrancheReleased(
        uint256 indexed grantId,
        uint256 indexed milestoneIndex,
        address indexed verifier,
        address nonprofit,
        uint256 amount
    );

    modifier nonReentrant() {
        require(!locked, "ReentrancyGuard: reentrant call");
        locked = true;
        _;
        locked = false;
    }

    /// @param _usdc Official Arbitrum Sepolia USDC: 0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d
    constructor(address _usdc) {
        require(_usdc != address(0), "Invalid USDC address");
        usdc = IERC20(_usdc);
    }

    /**
     * @notice Donor creates and fully funds a milestone-based grant in USDC.
     *         Caller must first call usdc.approve(address(this), totalAmount).
     */
    function createGrant(
        address nonprofit,
        address verifier,
        string calldata metadataUri,
        string[] calldata milestoneTitles,
        uint256[] calldata milestoneAmounts
    ) external nonReentrant returns (uint256 grantId) {
        require(nonprofit != address(0) && verifier != address(0), "Zero address");
        require(
            milestoneTitles.length > 0 && milestoneTitles.length == milestoneAmounts.length,
            "Invalid milestones"
        );

        uint256 totalAmount = 0;
        for (uint256 i = 0; i < milestoneAmounts.length; i++) {
            require(milestoneAmounts[i] > 0, "Zero tranche");
            totalAmount += milestoneAmounts[i];
        }

        require(usdc.transferFrom(msg.sender, address(this), totalAmount), "USDC transfer failed");

        grantId = ++grantCount;
        grants[grantId] = Grant({
            donor: msg.sender,
            nonprofit: nonprofit,
            verifier: verifier,
            totalAmount: totalAmount,
            releasedAmount: 0,
            metadataUri: metadataUri,
            milestoneCount: milestoneTitles.length
        });

        for (uint256 i = 0; i < milestoneTitles.length; i++) {
            milestones[grantId][i] = Milestone({
                title: milestoneTitles[i],
                amount: milestoneAmounts[i],
                status: MilestoneStatus.Pending,
                proofUri: "",
                proofSummary: "",
                releasedAt: 0
            });
        }

        emit GrantFunded(grantId, msg.sender, nonprofit, verifier, totalAmount, metadataUri);
    }

    /**
     * @notice Nonprofit submits completion evidence for a pending milestone.
     */
    function submitProof(
        uint256 grantId,
        uint256 milestoneIndex,
        string calldata proofUri,
        string calldata summary
    ) external {
        Grant storage g = grants[grantId];
        require(g.donor != address(0), "Grant not found");
        require(msg.sender == g.nonprofit, "Only assigned nonprofit");
        require(milestoneIndex < g.milestoneCount, "Invalid milestone");

        Milestone storage m = milestones[grantId][milestoneIndex];
        require(m.status == MilestoneStatus.Pending, "Milestone not pending");
        require(bytes(proofUri).length > 0, "Proof URI required");

        m.proofUri = proofUri;
        m.proofSummary = summary;
        m.status = MilestoneStatus.ProofSubmitted;

        emit ProofSubmitted(grantId, milestoneIndex, msg.sender, proofUri, summary);
    }

    /**
     * @notice Independent verifier approves submitted proof and releases USDC tranche.
     */
    function approveAndRelease(uint256 grantId, uint256 milestoneIndex) external nonReentrant {
        Grant storage g = grants[grantId];
        require(g.donor != address(0), "Grant not found");
        require(msg.sender == g.verifier, "Only assigned verifier");
        require(milestoneIndex < g.milestoneCount, "Invalid milestone");

        Milestone storage m = milestones[grantId][milestoneIndex];
        require(m.status == MilestoneStatus.ProofSubmitted, "Proof not submitted");

        m.status = MilestoneStatus.Released;
        m.releasedAt = block.timestamp;
        g.releasedAmount += m.amount;

        require(usdc.transfer(g.nonprofit, m.amount), "USDC payout failed");

        emit TrancheReleased(grantId, milestoneIndex, msg.sender, g.nonprofit, m.amount);
    }

    function getGrant(uint256 grantId)
        external
        view
        returns (
            address donor,
            address nonprofit,
            address verifier,
            uint256 totalAmount,
            uint256 releasedAmount,
            string memory metadataUri,
            uint256 milestoneCount
        )
    {
        Grant storage g = grants[grantId];
        return (
            g.donor,
            g.nonprofit,
            g.verifier,
            g.totalAmount,
            g.releasedAmount,
            g.metadataUri,
            g.milestoneCount
        );
    }

    function getMilestone(uint256 grantId, uint256 milestoneIndex)
        external
        view
        returns (
            string memory title,
            uint256 amount,
            uint8 status,
            string memory proofUri,
            string memory proofSummary,
            uint256 releasedAt
        )
    {
        Milestone storage m = milestones[grantId][milestoneIndex];
        return (
            m.title,
            m.amount,
            uint8(m.status),
            m.proofUri,
            m.proofSummary,
            m.releasedAt
        );
    }
}
`;
