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

export { GRANT_ESCROW_BYTECODE } from './grantEscrowBytecode';

export const GRANT_ESCROW_ABI = [
  'constructor(address _usdc)',
  'event GrantProposed(uint256 indexed grantId, address indexed projectAdmin, address verifier, uint256 totalAmount, string metadataUri)',
  'event GrantFunded(uint256 indexed grantId, address indexed donor, address indexed projectAdmin, uint256 totalAmount)',
  'event ProofSubmitted(uint256 indexed grantId, uint256 indexed milestoneIndex, address indexed projectAdmin, string proofUri, string summary)',
  'event TrancheReleased(uint256 indexed grantId, uint256 indexed milestoneIndex, address indexed verifier, address projectAdmin, uint256 amount)',
  'event FundsWithdrawn(uint256 indexed grantId, address indexed projectAdmin, address recipient, uint256 amount)',
  'function usdc() view returns (address)',
  'function grantCount() view returns (uint256)',
  'function grants(uint256) view returns (address donor, address projectAdmin, address verifier, uint256 totalAmount, uint256 releasedAmount, uint256 withdrawnAmount, bool funded, string metadataUri, uint256 milestoneCount)',
  'function milestones(uint256, uint256) view returns (string title, uint256 amount, uint8 status, string proofUri, string proofSummary, uint256 releasedAt)',
  'function proposeGrant(address verifier, string calldata metadataUri, string[] calldata milestoneTitles, uint256[] calldata milestoneAmounts) external returns (uint256 grantId)',
  'function fundGrant(uint256 grantId) external',
  'function createGrant(address projectAdmin, address verifier, string calldata metadataUri, string[] calldata milestoneTitles, uint256[] calldata milestoneAmounts) external returns (uint256 grantId)',
  'function submitProof(uint256 grantId, uint256 milestoneIndex, string calldata proofUri, string calldata summary) external',
  'function approveAndRelease(uint256 grantId, uint256 milestoneIndex) external',
  'function withdrawFunds(uint256 grantId) external',
];

export const GRANT_ESCROW_SOLIDITY = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

/**
 * @title ImpacTrailGrantEscrow
 * @notice Milestone-based philanthropic grant escrow on Arbitrum Sepolia.
 *         Deploy with official Arbitrum Sepolia USDC:
 *         0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d (6 decimals)
 */
contract ImpacTrailGrantEscrow {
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
        address projectAdmin;
        address verifier;
        uint256 totalAmount;
        uint256 releasedAmount;
        uint256 withdrawnAmount;
        bool funded;
        string metadataUri;
        uint256 milestoneCount;
    }

    IERC20 public immutable usdc;
    uint256 public grantCount;
    bool private locked;

    mapping(uint256 => Grant) public grants;
    mapping(uint256 => mapping(uint256 => Milestone)) public milestones;

    event GrantProposed(
        uint256 indexed grantId,
        address indexed projectAdmin,
        address verifier,
        uint256 totalAmount,
        string metadataUri
    );

    event GrantFunded(
        uint256 indexed grantId,
        address indexed donor,
        address indexed projectAdmin,
        uint256 totalAmount
    );

    event ProofSubmitted(
        uint256 indexed grantId,
        uint256 indexed milestoneIndex,
        address indexed projectAdmin,
        string proofUri,
        string summary
    );

    event TrancheReleased(
        uint256 indexed grantId,
        uint256 indexed milestoneIndex,
        address indexed verifier,
        address projectAdmin,
        uint256 amount
    );

    event FundsWithdrawn(
        uint256 indexed grantId,
        address indexed projectAdmin,
        address recipient,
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

    /// @notice Project Admin proposes an unfunded grant request with milestone tranches.
    function proposeGrant(
        address verifier,
        string calldata metadataUri,
        string[] calldata milestoneTitles,
        uint256[] calldata milestoneAmounts
    ) external returns (uint256 grantId) {
        require(verifier != address(0), "Zero verifier");
        require(
            milestoneTitles.length > 0 && milestoneTitles.length == milestoneAmounts.length,
            "Invalid milestones"
        );

        uint256 totalAmount = 0;
        for (uint256 i = 0; i < milestoneAmounts.length; i++) {
            require(milestoneAmounts[i] > 0, "Zero tranche");
            totalAmount += milestoneAmounts[i];
        }

        grantId = ++grantCount;
        grants[grantId] = Grant({
            donor: address(0),
            projectAdmin: msg.sender,
            verifier: verifier,
            totalAmount: totalAmount,
            releasedAmount: 0,
            withdrawnAmount: 0,
            funded: false,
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

        emit GrantProposed(grantId, msg.sender, verifier, totalAmount, metadataUri);
    }

    /// @notice Donor commits USDC into escrow to fund an existing grant proposal.
    function fundGrant(uint256 grantId) external nonReentrant {
        Grant storage g = grants[grantId];
        require(g.projectAdmin != address(0), "Grant not found");
        require(!g.funded, "Already funded");

        require(usdc.transferFrom(msg.sender, address(this), g.totalAmount), "USDC transfer failed");
        g.donor = msg.sender;
        g.funded = true;

        emit GrantFunded(grantId, msg.sender, g.projectAdmin, g.totalAmount);
    }

    /// @notice Donor creates and immediately funds a grant in a single transaction.
    function createGrant(
        address projectAdmin,
        address verifier,
        string calldata metadataUri,
        string[] calldata milestoneTitles,
        uint256[] calldata milestoneAmounts
    ) external nonReentrant returns (uint256 grantId) {
        require(projectAdmin != address(0) && verifier != address(0), "Zero address");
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
            projectAdmin: projectAdmin,
            verifier: verifier,
            totalAmount: totalAmount,
            releasedAmount: 0,
            withdrawnAmount: 0,
            funded: true,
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

        emit GrantFunded(grantId, msg.sender, projectAdmin, totalAmount);
    }

    /// @notice Project Admin submits completion evidence for a pending milestone.
    function submitProof(
        uint256 grantId,
        uint256 milestoneIndex,
        string calldata proofUri,
        string calldata summary
    ) external {
        Grant storage g = grants[grantId];
        require(g.funded, "Grant not funded");
        require(msg.sender == g.projectAdmin, "Only project admin");
        require(milestoneIndex < g.milestoneCount, "Invalid milestone");

        Milestone storage m = milestones[grantId][milestoneIndex];
        require(m.status == MilestoneStatus.Pending, "Milestone not pending");
        require(bytes(proofUri).length > 0, "Proof URI required");

        m.proofUri = proofUri;
        m.proofSummary = summary;
        m.status = MilestoneStatus.ProofSubmitted;

        emit ProofSubmitted(grantId, milestoneIndex, msg.sender, proofUri, summary);
    }

    /// @notice Verifier approves proof and unlocks tranche for Project Admin withdrawal.
    function approveAndRelease(uint256 grantId, uint256 milestoneIndex) external nonReentrant {
        Grant storage g = grants[grantId];
        require(g.funded, "Grant not funded");
        require(msg.sender == g.verifier, "Only assigned verifier");
        require(milestoneIndex < g.milestoneCount, "Invalid milestone");

        Milestone storage m = milestones[grantId][milestoneIndex];
        require(m.status == MilestoneStatus.ProofSubmitted, "Proof not submitted");

        m.status = MilestoneStatus.Released;
        m.releasedAt = block.timestamp;
        g.releasedAmount += m.amount;

        emit TrancheReleased(grantId, milestoneIndex, msg.sender, g.projectAdmin, m.amount);
    }

    /// @notice Project Admin withdraws unlocked USDC tranches to their connected wallet.
    function withdrawFunds(uint256 grantId) external nonReentrant {
        Grant storage g = grants[grantId];
        require(msg.sender == g.projectAdmin, "Only project admin");

        uint256 available = g.releasedAmount - g.withdrawnAmount;
        require(available > 0, "No withdrawable funds");

        g.withdrawnAmount += available;
        require(usdc.transfer(msg.sender, available), "USDC withdraw failed");

        emit FundsWithdrawn(grantId, msg.sender, msg.sender, available);
    }
}
`;
