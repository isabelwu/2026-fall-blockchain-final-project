export type AccountRole = 'philanthropist' | 'nonprofit' | 'verifier';

export interface DemoAccount {
  role: AccountRole;
  label: string;
  name: string;
  organization: string;
  address: string;
  roleSummary: string;
}

export type MilestoneStatus = 'pending' | 'proof_submitted' | 'released';

export interface MilestoneProof {
  summary: string;
  evidenceUrl: string;
  ipfsCid: string;
  outcomeMetric: string;
  submittedBy: string;
  submittedAt: string;
  txHash: string;
  blockNumber: number;
}

export interface Milestone {
  id: string;
  index: number;
  title: string;
  criteria: string;
  amountUsdc: number;
  status: MilestoneStatus;
  proof?: MilestoneProof;
  approvedBy?: string;
  releasedAt?: string;
  releaseTxHash?: string;
  releaseBlockNumber?: number;
}

export interface Grant {
  id: string;
  onChainGrantId: number;
  title: string;
  summary: string;
  region: string;
  sector: string;
  coverImage?: string;
  donorName: string;
  donorAddress: string;
  nonprofitName: string;
  nonprofitAddress: string;
  verifierName: string;
  verifierAddress: string;
  tokenAddress: string;
  totalAmountUsdc: number;
  releasedAmountUsdc: number;
  createdAt: string;
  creationTxHash: string;
  creationBlockNumber: number;
  milestones: Milestone[];
}

export type OnChainEventType = 'GRANT_FUNDED' | 'PROOF_SUBMITTED' | 'TRANCHE_RELEASED';

export interface OnChainEvent {
  id: string;
  type: OnChainEventType;
  grantId: string;
  onChainGrantId: number;
  grantTitle: string;
  milestoneIndex?: number;
  milestoneTitle?: string;
  amountUsdc?: number;
  actorName: string;
  actorAddress: string;
  recipientAddress?: string;
  txHash: string;
  blockNumber: number;
  timestamp: string;
  summary: string;
  executionMode: 'sandbox' | 'live';
}

export interface WalletConnectionState {
  connected: boolean;
  address: string | null;
  chainId: number | null;
  ethBalance: string | null;
  usdcBalance: string | null;
  isArbitrumSepolia: boolean;
  error: string | null;
}

export type ActiveTab = 'grants' | 'verifications' | 'ledger' | 'contract';
