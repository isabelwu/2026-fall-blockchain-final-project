export type AccountRole = 'donor' | 'project_admin' | 'verifier';

export interface DemoAccount {
  role: AccountRole;
  label: string;
  name: string;
  organization: string;
  address: string;
  roleSummary: string;
}

export type GrantFundingStatus = 'unfunded' | 'funded';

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
  isPlaceholder: boolean;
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
  releaseIsPlaceholder?: boolean;
  withdrawn?: boolean;
  withdrawnAt?: string;
  withdrawTxHash?: string;
  withdrawBlockNumber?: number;
  withdrawnToAddress?: string;
  withdrawIsPlaceholder?: boolean;
}

export interface Grant {
  id: string;
  onChainGrantId: number;
  fundingStatus: GrantFundingStatus;
  isPlaceholder: boolean;
  contractAddress?: string;
  title: string;
  summary: string;
  region: string;
  sector: string;
  coverImage?: string;
  donorName?: string;
  donorAddress?: string;
  nonprofitName: string;
  nonprofitAddress: string;
  verifierName: string;
  verifierAddress: string;
  tokenAddress: string;
  totalAmountUsdc: number;
  releasedAmountUsdc: number;
  withdrawnAmountUsdc: number;
  proposedAt: string;
  fundedAt?: string;
  creationTxHash?: string;
  creationBlockNumber?: number;
  milestones: Milestone[];
}

export type OnChainEventType =
  | 'CONTRACT_DEPLOYED'
  | 'GRANT_PROPOSED'
  | 'GRANT_FUNDED'
  | 'PROOF_SUBMITTED'
  | 'TRANCHE_RELEASED'
  | 'FUNDS_WITHDRAWN';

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
  isPlaceholder: boolean;
}

export type AppExperienceMode = 'sandbox' | 'live';

export interface RoleWalletDirectory {
  donor: string | null;
  project_admin: string | null;
  verifier: string | null;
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

export type ActiveView =
  | 'donor_grants'
  | 'donor_unfunded'
  | 'donor_ledger'
  | 'project_workspace'
  | 'project_withdrawals'
  | 'verifier_grants'
  | 'verifier_queue'
  | 'verifier_ledger'
  | 'contract_reference';
