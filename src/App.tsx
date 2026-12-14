import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  RefreshCw,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { GrantsView } from './components/GrantsView';
import { PaymentTrailView } from './components/PaymentTrailView';
import { ProjectWithdrawalsView } from './components/ProjectWithdrawalsView';
import { ProposeGrantModal, type ProposeGrantInput } from './components/ProposeGrantModal';
import { SmartContractView } from './components/SmartContractView';
import { SubmitProofModal, type SubmitProofInput } from './components/SubmitProofModal';
import { UnfundedGrantsView } from './components/UnfundedGrantsView';
import { VerificationQueueView } from './components/VerificationQueueView';
import { ARBITRUM_SEPOLIA, DEFAULT_ESCROW_ADDRESS } from './contracts/grantEscrow';
import {
  DEMO_ACCOUNTS,
  INITIAL_DONOR_DEMO_USDC,
  SEED_EVENTS,
  SEED_GRANTS,
} from './data/seedGrants';
import {
  connectArbitrumWallet,
  deployEscrowContractOnArbitrumSepolia,
  disconnectArbitrumWallet,
  executeLiveApproveAndRelease,
  executeLiveFundGrant,
  executeLiveProposeGrant,
  executeLiveSubmitProof,
  executeLiveWithdrawFunds,
  fetchLatestArbitrumSepoliaBlock,
  fetchLiveContractSnapshot,
  generateDeterministicTxHash,
  getInjectedEthereum,
  readConnectedWalletState,
  switchArbitrumWalletAccount,
  switchToArbitrumSepolia,
  verifyContractDeployedOnArbitrumSepolia,
} from './services/arbitrumService';
import type {
  AccountRole,
  ActiveView,
  AppExperienceMode,
  Grant,
  Milestone,
  OnChainEvent,
  RoleWalletDirectory,
  WalletConnectionState,
} from './types/grant';
import { arbiscanAddressUrl, arbiscanTxUrl, formatUsdc, truncateAddress } from './utils/format';

const STORAGE_KEY = 'clearwater_arbitrum_sepolia_ledger_v4';
const LEGACY_V3_STORAGE_KEY = 'clearwater_arbitrum_sepolia_ledger_v3';

interface PersistedState {
  // Completely isolated Demo Sandbox (placeholder data)
  sandboxGrants: Grant[];
  sandboxEvents: OnChainEvent[];
  donorDemoUsdc: number;
  blockCounter: number;

  // Completely isolated Live Arbitrum Sepolia (blank until real on-chain txs)
  liveGrants: Grant[];
  liveEvents: OnChainEvent[];
  escrowAddress: string;
  isEscrowVerifiedLive: boolean;
  lastDeployTxHash: string | null;
  roleWallets: RoleWalletDirectory;
  walletDisconnected: boolean;

  executionMode: AppExperienceMode;
}

interface ToastNotice {
  title: string;
  detail: string;
  txHash?: string;
  isLiveTx?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

function getDefaultViewForRole(role: AccountRole): ActiveView {
  if (role === 'donor') return 'donor_grants';
  if (role === 'project_admin') return 'project_workspace';
  return 'verifier_grants';
}

function getNavItemsForRole(role: AccountRole): Array<{ id: ActiveView; label: string }> {
  if (role === 'donor') {
    return [
      { id: 'donor_grants', label: 'My Grants' },
      { id: 'donor_unfunded', label: 'Unfunded Grants' },
      { id: 'donor_ledger', label: 'Payment Trail' },
    ];
  }
  if (role === 'project_admin') {
    return [
      { id: 'project_workspace', label: 'My Projects' },
      { id: 'project_withdrawals', label: 'Withdrawals' },
    ];
  }
  return [
    { id: 'verifier_grants', label: 'All Grants' },
    { id: 'verifier_queue', label: 'Verification Queue' },
    { id: 'verifier_ledger', label: 'Payment Trail' },
  ];
}

function getRoleDisplayLabel(role: AccountRole): string {
  if (role === 'donor') return 'Donor';
  if (role === 'project_admin') return 'Project Admin';
  return 'Verifier';
}

function loadPersistedState(): PersistedState {
  try {
    const rawV4 = localStorage.getItem(STORAGE_KEY);
    if (rawV4) {
      const parsed = JSON.parse(rawV4) as Partial<PersistedState>;
      return {
        sandboxGrants: Array.isArray(parsed.sandboxGrants) ? parsed.sandboxGrants : SEED_GRANTS,
        sandboxEvents: Array.isArray(parsed.sandboxEvents) ? parsed.sandboxEvents : SEED_EVENTS,
        donorDemoUsdc:
          typeof parsed.donorDemoUsdc === 'number'
            ? parsed.donorDemoUsdc
            : INITIAL_DONOR_DEMO_USDC,
        blockCounter: typeof parsed.blockCounter === 'number' ? parsed.blockCounter : 99124800,
        liveGrants: Array.isArray(parsed.liveGrants)
          ? parsed.liveGrants.filter((g) => !g.isPlaceholder)
          : [],
        liveEvents: Array.isArray(parsed.liveEvents)
          ? parsed.liveEvents.filter((e) => !e.isPlaceholder)
          : [],
        escrowAddress:
          parsed.escrowAddress && parsed.escrowAddress !== DEFAULT_ESCROW_ADDRESS
            ? parsed.escrowAddress
            : '',
        isEscrowVerifiedLive: Boolean(parsed.isEscrowVerifiedLive),
        lastDeployTxHash: parsed.lastDeployTxHash ?? null,
        roleWallets: {
          donor: parsed.roleWallets?.donor ?? null,
          project_admin: parsed.roleWallets?.project_admin ?? null,
          verifier: parsed.roleWallets?.verifier ?? null,
        },
        walletDisconnected: Boolean(parsed.walletDisconnected),
        executionMode: parsed.executionMode === 'live' ? 'live' : 'sandbox',
      };
    }

    // Seamlessly migrate previously deployed contract & live records from v3 storage
    const rawV3 = localStorage.getItem(LEGACY_V3_STORAGE_KEY);
    if (rawV3) {
      const legacy = JSON.parse(rawV3) as {
        grants?: Grant[];
        events?: OnChainEvent[];
        donorDemoUsdc?: number;
        escrowAddress?: string;
        isEscrowVerifiedLive?: boolean;
        lastDeployTxHash?: string | null;
        executionMode?: AppExperienceMode;
        blockCounter?: number;
      };
      const migratedEscrow =
        legacy.escrowAddress && legacy.escrowAddress !== DEFAULT_ESCROW_ADDRESS
          ? legacy.escrowAddress
          : '';
      const migratedLiveGrants = Array.isArray(legacy.grants)
        ? legacy.grants.filter((g) => !g.isPlaceholder)
        : [];
      const migratedLiveEvents = Array.isArray(legacy.events)
        ? legacy.events.filter((e) => !e.isPlaceholder)
        : [];
      const migratedSandboxGrants = Array.isArray(legacy.grants)
        ? legacy.grants.filter((g) => g.isPlaceholder)
        : SEED_GRANTS;
      const migratedSandboxEvents = Array.isArray(legacy.events)
        ? legacy.events.filter((e) => e.isPlaceholder)
        : SEED_EVENTS;

      return {
        sandboxGrants: migratedSandboxGrants.length > 0 ? migratedSandboxGrants : SEED_GRANTS,
        sandboxEvents: migratedSandboxEvents.length > 0 ? migratedSandboxEvents : SEED_EVENTS,
        donorDemoUsdc:
          typeof legacy.donorDemoUsdc === 'number'
            ? legacy.donorDemoUsdc
            : INITIAL_DONOR_DEMO_USDC,
        blockCounter: typeof legacy.blockCounter === 'number' ? legacy.blockCounter : 99124800,
        liveGrants: migratedLiveGrants,
        liveEvents: migratedLiveEvents,
        escrowAddress: migratedEscrow,
        isEscrowVerifiedLive: Boolean(legacy.isEscrowVerifiedLive && migratedEscrow),
        lastDeployTxHash: legacy.lastDeployTxHash ?? null,
        roleWallets: {
          donor: null,
          project_admin: null,
          verifier: null,
        },
        walletDisconnected: false,
        executionMode:
          legacy.executionMode === 'live' || (legacy.isEscrowVerifiedLive && migratedEscrow)
            ? 'live'
            : 'sandbox',
      };
    }
  } catch {
    // Fallback to clean defaults if storage is unavailable
  }

  return {
    sandboxGrants: SEED_GRANTS,
    sandboxEvents: SEED_EVENTS,
    donorDemoUsdc: INITIAL_DONOR_DEMO_USDC,
    blockCounter: 99124800,
    liveGrants: [],
    liveEvents: [],
    escrowAddress: '',
    isEscrowVerifiedLive: false,
    lastDeployTxHash: null,
    roleWallets: {
      donor: null,
      project_admin: null,
      verifier: null,
    },
    walletDisconnected: false,
    executionMode: 'sandbox',
  };
}

export default function App() {
  const initial = loadPersistedState();

  // Isolated Demo Sandbox state
  const [sandboxGrants, setSandboxGrants] = useState<Grant[]>(initial.sandboxGrants);
  const [sandboxEvents, setSandboxEvents] = useState<OnChainEvent[]>(initial.sandboxEvents);
  const [donorDemoUsdc, setDonorDemoUsdc] = useState<number>(initial.donorDemoUsdc);
  const [blockCounter, setBlockCounter] = useState<number>(initial.blockCounter);

  // Isolated Live Arbitrum Sepolia state (100% blank until real contract transactions exist)
  const [liveGrants, setLiveGrants] = useState<Grant[]>(initial.liveGrants);
  const [liveEvents, setLiveEvents] = useState<OnChainEvent[]>(initial.liveEvents);
  const [escrowAddress, setEscrowAddress] = useState<string>(initial.escrowAddress);
  const [isEscrowVerifiedLive, setIsEscrowVerifiedLive] = useState<boolean>(
    initial.isEscrowVerifiedLive,
  );
  const [lastDeployTxHash, setLastDeployTxHash] = useState<string | null>(
    initial.lastDeployTxHash,
  );
  const [roleWallets, setRoleWallets] = useState<RoleWalletDirectory>(initial.roleWallets);
  const [walletDisconnected, setWalletDisconnected] = useState<boolean>(
    initial.walletDisconnected,
  );

  const [executionMode, setExecutionMode] = useState<AppExperienceMode>(initial.executionMode);
  const [latestLiveBlock, setLatestLiveBlock] = useState<number | null>(null);

  const [activeRole, setActiveRole] = useState<AccountRole>('donor');
  const [activeView, setActiveView] = useState<ActiveView>('donor_grants');
  const [selectedGrantId, setSelectedGrantId] = useState<string>(
    initial.executionMode === 'live'
      ? (initial.liveGrants[0]?.id ?? '')
      : (initial.sandboxGrants[0]?.id ?? 'grant-turkana-school'),
  );

  // Quick inline contract paste input for blank Live mode
  const [quickContractInput, setQuickContractInput] = useState(initial.escrowAddress);
  const [verifyingQuickContract, setVerifyingQuickContract] = useState(false);

  const [isProposeGrantOpen, setIsProposeGrantOpen] = useState(false);
  const [proofTarget, setProofTarget] = useState<{ grant: Grant; milestone: Milestone } | null>(
    null,
  );
  const [busyMilestoneId, setBusyMilestoneId] = useState<string | null>(null);
  const [busyGrantId, setBusyGrantId] = useState<string | null>(null);
  const [deployingContract, setDeployingContract] = useState(false);
  const [syncingGrants, setSyncingGrants] = useState(false);
  const [wipingLiveTestnet, setWipingLiveTestnet] = useState(false);
  const [confirmBarWipeOpen, setConfirmBarWipeOpen] = useState(false);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [wallet, setWallet] = useState<WalletConnectionState>({
    connected: false,
    address: null,
    chainId: null,
    ethBalance: null,
    usdcBalance: null,
    isArbitrumSepolia: false,
    error: null,
  });

  const isLiveMode = executionMode === 'live';

  // Persist both isolated workspaces cleanly
  useEffect(() => {
    try {
      const payload: PersistedState = {
        sandboxGrants,
        sandboxEvents,
        donorDemoUsdc,
        blockCounter,
        liveGrants,
        liveEvents,
        escrowAddress,
        isEscrowVerifiedLive,
        lastDeployTxHash,
        roleWallets,
        walletDisconnected,
        executionMode,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    sandboxGrants,
    sandboxEvents,
    donorDemoUsdc,
    blockCounter,
    liveGrants,
    liveEvents,
    escrowAddress,
    isEscrowVerifiedLive,
    lastDeployTxHash,
    roleWallets,
    walletDisconnected,
    executionMode,
  ]);

  const showToast = useCallback((notice: ToastNotice) => {
    setToast(notice);
  }, []);

  const syncFromArbitrumSepolia = useCallback(
    async (targetAddress: string, notify = false) => {
      if (!targetAddress || !/^0x[a-fA-F0-9]{40}$/.test(targetAddress)) return;
      setSyncingGrants(true);
      try {
        const snapshot = await fetchLiveContractSnapshot(targetAddress);
        setLiveGrants((prev) => {
          const prevMap = new Map(prev.map((g) => [g.id, g]));
          return snapshot.grants.map((cg) => {
            const existing = prevMap.get(cg.id);
            if (!existing) return cg;
            return {
              ...cg,
              proposedAt: cg.proposedAt || existing.proposedAt,
              fundedAt: cg.fundedAt ?? existing.fundedAt,
              creationTxHash: cg.creationTxHash || existing.creationTxHash,
              creationBlockNumber: cg.creationBlockNumber || existing.creationBlockNumber,
              milestones: cg.milestones.map((cm, idx) => {
                const em = existing.milestones[idx];
                if (!em) return cm;
                return {
                  ...cm,
                  proof: cm.proof
                    ? {
                        ...cm.proof,
                        txHash: cm.proof.txHash || em.proof?.txHash || '',
                        blockNumber: cm.proof.blockNumber || em.proof?.blockNumber || 0,
                        outcomeMetric:
                          em.proof?.outcomeMetric && em.proof.outcomeMetric !== 'Recorded on Arbitrum Sepolia'
                            ? em.proof.outcomeMetric
                            : cm.proof.outcomeMetric,
                        submittedAt: cm.proof.submittedAt || em.proof?.submittedAt || cm.proof.submittedAt,
                      }
                    : undefined,
                  releaseTxHash: cm.releaseTxHash || em.releaseTxHash,
                  releaseBlockNumber: cm.releaseBlockNumber || em.releaseBlockNumber,
                  withdrawTxHash: cm.withdrawTxHash || em.withdrawTxHash,
                  withdrawBlockNumber: cm.withdrawBlockNumber || em.withdrawBlockNumber,
                  withdrawnAt: cm.withdrawnAt || em.withdrawnAt,
                  withdrawnToAddress: cm.withdrawnToAddress || em.withdrawnToAddress,
                };
              }),
            };
          });
        });

        setLiveEvents((prev) => {
          const seenKeys = new Set<string>();
          const merged: OnChainEvent[] = [];
          for (const ev of [...snapshot.events, ...prev]) {
            const dedupeKey = `${ev.type}:${ev.txHash.toLowerCase()}:${ev.milestoneIndex ?? -1}`;
            if (!seenKeys.has(dedupeKey)) {
              seenKeys.add(dedupeKey);
              merged.push(ev);
            }
          }
          merged.sort((a, b) => b.blockNumber - a.blockNumber);
          return merged;
        });

        if (notify) {
          showToast({
            title: 'Synced Arbitrum Sepolia contract',
            detail: `Loaded ${snapshot.grants.length} live ${snapshot.grants.length === 1 ? 'grant' : 'grants'} from ${truncateAddress(targetAddress, 6, 4)}.`,
          });
        }
      } catch (err: unknown) {
        if (notify) {
          showToast({
            title: 'Sync failed',
            detail: err instanceof Error ? err.message : 'Unable to query Arbitrum Sepolia RPC.',
          });
        }
      } finally {
        setSyncingGrants(false);
      }
    },
    [showToast],
  );

  // Fetch latest Arbitrum Sepolia block and listen for MetaMask account/chain switches
  useEffect(() => {
    let active = true;
    fetchLatestArbitrumSepoliaBlock().then((blk) => {
      if (active && blk) {
        setLatestLiveBlock(blk);
        setBlockCounter((prev) => Math.max(prev, blk));
      }
    });

    if (!walletDisconnected) {
      readConnectedWalletState(false).then((state) => {
        if (active && state.connected) {
          setWallet(state);
        }
      });
    }

    const eth = getInjectedEthereum();
    if (eth?.on && eth?.removeListener) {
      const handleRefresh = () => {
        if (walletDisconnected) return;
        readConnectedWalletState(false).then((state) => {
          if (active) setWallet(state);
        });
      };
      eth.on('accountsChanged', handleRefresh);
      eth.on('chainChanged', handleRefresh);
      return () => {
        active = false;
        eth.removeListener?.('accountsChanged', handleRefresh);
        eth.removeListener?.('chainChanged', handleRefresh);
      };
    }

    return () => {
      active = false;
    };
  }, [walletDisconnected]);

  // Verify persisted escrow contract address & auto-sync live grants when verified
  useEffect(() => {
    if (!escrowAddress || escrowAddress === DEFAULT_ESCROW_ADDRESS) {
      setIsEscrowVerifiedLive(false);
      return;
    }
    let active = true;
    verifyContractDeployedOnArbitrumSepolia(escrowAddress).then((res) => {
      if (!active) return;
      setIsEscrowVerifiedLive(res.deployed);
      if (res.deployed) {
        syncFromArbitrumSepolia(escrowAddress, false);
      }
    });
    return () => {
      active = false;
    };
  }, [escrowAddress, syncFromArbitrumSepolia]);

  const refreshWalletBalances = async () => {
    const updated = await readConnectedWalletState(false);
    setWallet(updated);
  };

  const handleRoleChange = (nextRole: AccountRole) => {
    setActiveRole(nextRole);
    setActiveView(getDefaultViewForRole(nextRole));
  };

  const handleExperienceModeChange = (nextMode: AppExperienceMode) => {
    setExecutionMode(nextMode);
    if (nextMode === 'live') {
      setSelectedGrantId(liveGrants[0]?.id ?? '');
      if (isEscrowVerifiedLive && escrowAddress) {
        syncFromArbitrumSepolia(escrowAddress, false);
      }
    } else {
      setSelectedGrantId(sandboxGrants[0]?.id ?? 'grant-turkana-school');
    }
  };

  const handleConnectWallet = async () => {
    const result = await connectArbitrumWallet();
    if (result.connected && result.address) {
      setWalletDisconnected(false);
      setWallet(result);
      showToast({
        title: result.isArbitrumSepolia
          ? 'MetaMask connected on Arbitrum Sepolia'
          : 'MetaMask connected',
        detail: `${truncateAddress(result.address, 6, 4)} · ${result.usdcBalance ?? '0.00'} USDC`,
      });
    } else {
      setWallet(result);
      if (result.error) {
        showToast({
          title: 'Wallet Notice',
          detail: result.error,
        });
      }
    }
  };

  const handleSwitchWalletAccount = async () => {
    const result = await switchArbitrumWalletAccount();
    if (result.connected && result.address) {
      setWalletDisconnected(false);
    }
    setWallet(result);
    if (result.connected && result.address && !result.error) {
      showToast({
        title: 'Switched MetaMask account',
        detail: `Active signer: ${truncateAddress(result.address, 6, 4)} · ${result.usdcBalance ?? '0.00'} USDC on Arbitrum Sepolia.`,
      });
    } else if (result.error) {
      showToast({
        title: 'Account Switch Notice',
        detail: result.error,
      });
    }
  };

  const handleWipeLiveTestnet = async () => {
    setWipingLiveTestnet(true);
    try {
      await disconnectArbitrumWallet();
      try {
        localStorage.removeItem(LEGACY_V3_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      setWalletDisconnected(true);
      setWallet({
        connected: false,
        address: null,
        chainId: null,
        ethBalance: null,
        usdcBalance: null,
        isArbitrumSepolia: false,
        error: null,
      });
      setLiveGrants([]);
      setLiveEvents([]);
      setEscrowAddress('');
      setQuickContractInput('');
      setIsEscrowVerifiedLive(false);
      setLastDeployTxHash(null);
      setRoleWallets({
        donor: null,
        project_admin: null,
        verifier: null,
      });
      setSelectedGrantId('');
      setExecutionMode('live');
      setConfirmBarWipeOpen(false);

      showToast({
        title: 'Live Testnet wiped',
        detail:
          'Wallets disconnected and contract unlinked. Reconnect MetaMask and deploy a fresh escrow contract to start clean.',
        actionLabel: 'Deploy New Contract',
        onAction: () => setActiveView('contract_reference'),
      });
    } finally {
      setWipingLiveTestnet(false);
    }
  };

  const handleSwitchNetwork = async () => {
    try {
      await switchToArbitrumSepolia();
      await refreshWalletBalances();
    } catch (err: unknown) {
      showToast({
        title: 'Network Switch Failed',
        detail: err instanceof Error ? err.message : 'Unable to switch to Arbitrum Sepolia.',
      });
    }
  };

  const handleAssignCurrentWalletToRole = (role: AccountRole) => {
    if (!wallet.connected || !wallet.address) return;
    setRoleWallets((prev) => ({
      ...prev,
      [role]: wallet.address,
    }));
    showToast({
      title: `Saved ${getRoleDisplayLabel(role)} wallet`,
      detail: `${truncateAddress(wallet.address, 6, 4)} is now associated with ${getRoleDisplayLabel(role)} in Live Testnet.`,
    });
  };

  const handleVerifyAndLinkContract = async (address: string) => {
    const trimmed = address.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
      showToast({
        title: 'Invalid contract address',
        detail: 'Enter a valid 42-character Arbitrum Sepolia address starting with 0x.',
      });
      return;
    }
    setVerifyingQuickContract(true);
    try {
      const check = await verifyContractDeployedOnArbitrumSepolia(trimmed);
      if (check.deployed) {
        const changed = trimmed.toLowerCase() !== escrowAddress.toLowerCase();
        if (changed) {
          setLiveGrants([]);
          setLiveEvents([]);
        }
        setEscrowAddress(trimmed);
        setQuickContractInput(trimmed);
        setIsEscrowVerifiedLive(true);
        setExecutionMode('live');
        await syncFromArbitrumSepolia(trimmed, true);
      } else {
        showToast({
          title: 'No contract bytecode found',
          detail: `No deployed contract exists at ${truncateAddress(trimmed, 6, 4)} on Arbitrum Sepolia.`,
        });
      }
    } finally {
      setVerifyingQuickContract(false);
    }
  };

  const handleDeployNewContract = async () => {
    setDeployingContract(true);
    try {
      const deployed = await deployEscrowContractOnArbitrumSepolia();
      setLiveGrants([]);
      setEscrowAddress(deployed.contractAddress);
      setQuickContractInput(deployed.contractAddress);
      setIsEscrowVerifiedLive(true);
      setLastDeployTxHash(deployed.txHash);
      setExecutionMode('live');

      const deployEvent: OnChainEvent = {
        id: `ev-deploy-${Date.now()}`,
        type: 'CONTRACT_DEPLOYED',
        grantId: 'contract-deployment',
        onChainGrantId: 0,
        grantTitle: `ImpacTrailGrantEscrow (${truncateAddress(deployed.contractAddress)})`,
        actorName: 'Contract Deployer',
        actorAddress: deployed.deployerAddress,
        txHash: deployed.txHash,
        blockNumber: deployed.blockNumber,
        timestamp: new Date().toISOString(),
        summary: `Deployed ImpacTrailGrantEscrow pointing to official Arbitrum Sepolia USDC.`,
        executionMode: 'live',
        isPlaceholder: false,
      };
      setLiveEvents([deployEvent]);
      await refreshWalletBalances();

      showToast({
        title: 'Escrow contract deployed on Arbitrum Sepolia',
        detail: `Live contract ${truncateAddress(deployed.contractAddress, 6, 4)} is active in the blank Live Testnet workspace.`,
        txHash: deployed.txHash,
        isLiveTx: true,
      });
    } catch (err: unknown) {
      showToast({
        title: 'Contract deployment failed',
        detail: err instanceof Error ? err.message : 'Unable to deploy contract.',
      });
    } finally {
      setDeployingContract(false);
    }
  };

  const nextSimulatedBlock = () => {
    const next =
      Math.max(blockCounter, latestLiveBlock ?? 99124800) +
      Math.floor(Math.random() * 14) +
      3;
    setBlockCounter(next);
    return next;
  };

  // Donor: commit USDC to fund an unfunded grant proposal
  const handleFundProposal = async (grant: Grant, onStatus?: (msg: string) => void) => {
    setBusyGrantId(grant.id);
    try {
      const nowIso = new Date().toISOString();

      if (isLiveMode) {
        if (!isEscrowVerifiedLive || !escrowAddress) {
          throw new Error('Link or deploy your ImpacTrailGrantEscrow contract first.');
        }
        const receipt = await executeLiveFundGrant({
          contractAddress: grant.contractAddress || escrowAddress,
          onChainGrantId: grant.onChainGrantId,
          totalAmountUsdc: grant.totalAmountUsdc,
          onStatus,
        });
        await refreshWalletBalances();

        const donorAddr = receipt.signerAddress;
        const donorDisplay = `Donor ${truncateAddress(donorAddr)}`;
        setRoleWallets((prev) => ({ ...prev, donor: donorAddr }));

        setLiveGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  fundingStatus: 'funded',
                  donorName: donorDisplay,
                  donorAddress: donorAddr,
                  fundedAt: nowIso,
                  creationTxHash: receipt.txHash,
                  creationBlockNumber: receipt.blockNumber,
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `live-fund-${receipt.txHash}`,
          type: 'GRANT_FUNDED',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          amountUsdc: grant.totalAmountUsdc,
          actorName: donorDisplay,
          actorAddress: donorAddr,
          recipientAddress: grant.nonprofitAddress,
          txHash: receipt.txHash,
          blockNumber: receipt.blockNumber,
          timestamp: nowIso,
          summary: `Committed ${formatUsdc(grant.totalAmountUsdc)} into Arbitrum Sepolia escrow for ${grant.nonprofitName}.`,
          executionMode: 'live',
          isPlaceholder: false,
        };
        setLiveEvents((prev) => [newEvent, ...prev]);
        setSelectedGrantId(grant.id);
        setActiveView('donor_grants');
        showToast({
          title: `Funded ${grant.title} on Arbitrum Sepolia`,
          detail: `${formatUsdc(grant.totalAmountUsdc)} transferred from Donor wallet ${truncateAddress(donorAddr)} into escrow.`,
          txHash: receipt.txHash,
          isLiveTx: true,
        });
      } else {
        await new Promise((r) => setTimeout(r, 240));
        const txHash = generateDeterministicTxHash();
        const blockNumber = nextSimulatedBlock();
        const donor = DEMO_ACCOUNTS.donor;

        setSandboxGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  fundingStatus: 'funded',
                  donorName: donor.organization,
                  donorAddress: donor.address,
                  fundedAt: nowIso,
                  creationTxHash: txHash,
                  creationBlockNumber: blockNumber,
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `sim-fund-${Date.now()}`,
          type: 'GRANT_FUNDED',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          amountUsdc: grant.totalAmountUsdc,
          actorName: donor.organization,
          actorAddress: donor.address,
          recipientAddress: grant.nonprofitAddress,
          txHash,
          blockNumber,
          timestamp: nowIso,
          summary: `Simulated funding of ${formatUsdc(grant.totalAmountUsdc)} for ${grant.nonprofitName}.`,
          executionMode: 'sandbox',
          isPlaceholder: true,
        };
        setSandboxEvents((prev) => [newEvent, ...prev]);
        setDonorDemoUsdc((prev) => Math.max(0, prev - grant.totalAmountUsdc));
        setSelectedGrantId(grant.id);
        setActiveView('donor_grants');
        showToast({
          title: `Simulated Funding: ${grant.title}`,
          detail: 'Placeholder demo grant funded locally (not broadcast on Arbitrum Sepolia).',
        });
      }
    } finally {
      setBusyGrantId(null);
    }
  };

  // Project Admin: propose a new unfunded grant request
  const handleProposeGrant = async (input: ProposeGrantInput) => {
    const totalAmountUsdc = input.milestones.reduce((sum, m) => sum + m.amountUsdc, 0);
    const nowIso = new Date().toISOString();

    if (isLiveMode) {
      if (!wallet.connected || !isEscrowVerifiedLive || !escrowAddress) {
        throw new Error(
          'Connect your Project Admin MetaMask wallet and link a verified ImpacTrailGrantEscrow contract on Arbitrum Sepolia first.',
        );
      }

      const metadataPayload = JSON.stringify({
        t: input.title,
        r: input.region,
        s: input.sector,
        d: input.summary,
        org: input.organizationName,
        ver: input.verifierName,
        mc: input.milestones.map((m) => m.criteria),
      });

      const receipt = await executeLiveProposeGrant({
        contractAddress: escrowAddress,
        verifierAddress: input.verifierAddress,
        metadataUri: metadataPayload,
        milestoneTitles: input.milestones.map((m) => m.title),
        milestoneAmountsUsdc: input.milestones.map((m) => m.amountUsdc),
      });
      await refreshWalletBalances();

      const adminAddr = receipt.signerAddress;
      setRoleWallets((prev) => ({
        ...prev,
        project_admin: adminAddr,
        verifier: prev.verifier ?? input.verifierAddress,
      }));

      const newGrantId = `live-${escrowAddress.slice(2, 8)}-${receipt.onChainGrantId}`;
      const newProposal: Grant = {
        id: newGrantId,
        onChainGrantId: receipt.onChainGrantId,
        fundingStatus: 'unfunded',
        isPlaceholder: false,
        contractAddress: escrowAddress,
        title: input.title,
        summary: input.summary,
        region: input.region,
        sector: input.sector,
        nonprofitName: input.organizationName,
        nonprofitAddress: adminAddr,
        verifierName: input.verifierName,
        verifierAddress: input.verifierAddress,
        tokenAddress: ARBITRUM_SEPOLIA.usdcAddress,
        totalAmountUsdc,
        releasedAmountUsdc: 0,
        withdrawnAmountUsdc: 0,
        proposedAt: nowIso,
        milestones: input.milestones.map((m, index) => ({
          id: `${newGrantId}-m-${index}`,
          index,
          title: m.title,
          criteria: m.criteria,
          amountUsdc: m.amountUsdc,
          status: 'pending',
        })),
      };

      const newEvent: OnChainEvent = {
        id: `live-prop-${receipt.txHash}`,
        type: 'GRANT_PROPOSED',
        grantId: newProposal.id,
        onChainGrantId: newProposal.onChainGrantId,
        grantTitle: newProposal.title,
        amountUsdc: totalAmountUsdc,
        actorName: input.organizationName,
        actorAddress: adminAddr,
        txHash: receipt.txHash,
        blockNumber: receipt.blockNumber,
        timestamp: nowIso,
        summary: `Proposed ${formatUsdc(totalAmountUsdc)} grant across ${newProposal.milestones.length} milestones.`,
        executionMode: 'live',
        isPlaceholder: false,
      };

      setLiveGrants((prev) => [newProposal, ...prev]);
      setLiveEvents((prev) => [newEvent, ...prev]);
      setSelectedGrantId(newProposal.id);
      setActiveView('project_workspace');
      showToast({
        title: `Live Proposal #${receipt.onChainGrantId} recorded on Arbitrum Sepolia`,
        detail: `Proposed by ${truncateAddress(adminAddr)}. Switch Role to Donor and connect your Donor MetaMask wallet to fund ${formatUsdc(totalAmountUsdc)}.`,
        txHash: receipt.txHash,
        isLiveTx: true,
      });
    } else {
      await new Promise((r) => setTimeout(r, 240));
      const txHash = generateDeterministicTxHash();
      const blockNumber = nextSimulatedBlock();
      const onChainGrantId =
        sandboxGrants.reduce((maxId, g) => Math.max(maxId, g.onChainGrantId), 0) + 1;
      const projectAdmin = DEMO_ACCOUNTS.project_admin;
      const newGrantId = `grant-${Date.now()}`;

      const newProposal: Grant = {
        id: newGrantId,
        onChainGrantId,
        fundingStatus: 'unfunded',
        isPlaceholder: true,
        title: input.title,
        summary: input.summary,
        region: input.region,
        sector: input.sector,
        nonprofitName: projectAdmin.organization,
        nonprofitAddress: projectAdmin.address,
        verifierName: input.verifierName,
        verifierAddress: input.verifierAddress,
        tokenAddress: ARBITRUM_SEPOLIA.usdcAddress,
        totalAmountUsdc,
        releasedAmountUsdc: 0,
        withdrawnAmountUsdc: 0,
        proposedAt: nowIso,
        milestones: input.milestones.map((m, index) => ({
          id: `${newGrantId}-m-${index}`,
          index,
          title: m.title,
          criteria: m.criteria,
          amountUsdc: m.amountUsdc,
          status: 'pending',
        })),
      };

      const newEvent: OnChainEvent = {
        id: `sim-prop-${Date.now()}`,
        type: 'GRANT_PROPOSED',
        grantId: newProposal.id,
        onChainGrantId: newProposal.onChainGrantId,
        grantTitle: newProposal.title,
        amountUsdc: totalAmountUsdc,
        actorName: projectAdmin.organization,
        actorAddress: projectAdmin.address,
        txHash,
        blockNumber,
        timestamp: nowIso,
        summary: `Simulated proposal of ${formatUsdc(totalAmountUsdc)} across ${newProposal.milestones.length} milestones.`,
        executionMode: 'sandbox',
        isPlaceholder: true,
      };

      setSandboxGrants((prev) => [newProposal, ...prev]);
      setSandboxEvents((prev) => [newEvent, ...prev]);
      setSelectedGrantId(newProposal.id);
      setActiveView('project_workspace');
      showToast({
        title: `Placeholder Proposal #${onChainGrantId} added locally`,
        detail: `Switch Demo Account to Donor → Unfunded Grants to simulate funding ${formatUsdc(totalAmountUsdc)}.`,
      });
    }
  };

  // Project Admin: submit proof for a pending milestone
  const handleSubmitProof = async (
    grant: Grant,
    milestone: Milestone,
    input: SubmitProofInput,
  ) => {
    setBusyMilestoneId(milestone.id);
    try {
      const nowIso = new Date().toISOString();

      if (isLiveMode) {
        const receipt = await executeLiveSubmitProof({
          contractAddress: grant.contractAddress || escrowAddress,
          onChainGrantId: grant.onChainGrantId,
          milestoneIndex: milestone.index,
          proofUri: input.evidenceUrl,
          summary: `${input.outcomeMetric} — ${input.summary}`,
          expectedProjectAdmin: grant.nonprofitAddress,
        });
        await refreshWalletBalances();
        setRoleWallets((prev) => ({ ...prev, project_admin: receipt.signerAddress }));

        setLiveGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  milestones: g.milestones.map((m) =>
                    m.id !== milestone.id
                      ? m
                      : {
                          ...m,
                          status: 'proof_submitted',
                          proof: {
                            summary: input.summary,
                            evidenceUrl: input.evidenceUrl,
                            ipfsCid: input.ipfsCid,
                            outcomeMetric: input.outcomeMetric,
                            submittedBy: receipt.signerAddress,
                            submittedAt: nowIso,
                            txHash: receipt.txHash,
                            blockNumber: receipt.blockNumber,
                            isPlaceholder: false,
                          },
                        },
                  ),
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `live-proof-${receipt.txHash}`,
          type: 'PROOF_SUBMITTED',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          milestoneIndex: milestone.index,
          milestoneTitle: milestone.title,
          amountUsdc: milestone.amountUsdc,
          actorName: grant.nonprofitName,
          actorAddress: receipt.signerAddress,
          txHash: receipt.txHash,
          blockNumber: receipt.blockNumber,
          timestamp: nowIso,
          summary: `Submitted proof for Milestone ${milestone.index + 1}: ${input.outcomeMetric}.`,
          executionMode: 'live',
          isPlaceholder: false,
        };
        setLiveEvents((prev) => [newEvent, ...prev]);
        showToast({
          title: `Milestone ${milestone.index + 1} proof confirmed on Arbitrum Sepolia`,
          detail: `Queued for Verifier (${truncateAddress(grant.verifierAddress)}) to unlock ${formatUsdc(milestone.amountUsdc)}.`,
          txHash: receipt.txHash,
          isLiveTx: true,
        });
      } else {
        await new Promise((r) => setTimeout(r, 240));
        const txHash = generateDeterministicTxHash();
        const blockNumber = nextSimulatedBlock();

        setSandboxGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  milestones: g.milestones.map((m) =>
                    m.id !== milestone.id
                      ? m
                      : {
                          ...m,
                          status: 'proof_submitted',
                          proof: {
                            summary: input.summary,
                            evidenceUrl: input.evidenceUrl,
                            ipfsCid: input.ipfsCid,
                            outcomeMetric: input.outcomeMetric,
                            submittedBy: grant.nonprofitAddress,
                            submittedAt: nowIso,
                            txHash,
                            blockNumber,
                            isPlaceholder: true,
                          },
                        },
                  ),
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `sim-proof-${Date.now()}`,
          type: 'PROOF_SUBMITTED',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          milestoneIndex: milestone.index,
          milestoneTitle: milestone.title,
          amountUsdc: milestone.amountUsdc,
          actorName: grant.nonprofitName,
          actorAddress: grant.nonprofitAddress,
          txHash,
          blockNumber,
          timestamp: nowIso,
          summary: `Simulated proof submission for Milestone ${milestone.index + 1}: ${input.outcomeMetric}.`,
          executionMode: 'sandbox',
          isPlaceholder: true,
        };
        setSandboxEvents((prev) => [newEvent, ...prev]);
        showToast({
          title: `Simulated Proof Submitted for Milestone ${milestone.index + 1}`,
          detail: `Queued for Verifier review in Demo Sandbox.`,
        });
      }
    } finally {
      setBusyMilestoneId(null);
    }
  };

  // Verifier: approve proof and unlock USDC tranche
  const handleApproveAndRelease = async (grant: Grant, milestone: Milestone) => {
    setBusyMilestoneId(milestone.id);
    try {
      const nowIso = new Date().toISOString();

      if (isLiveMode) {
        const receipt = await executeLiveApproveAndRelease({
          contractAddress: grant.contractAddress || escrowAddress,
          onChainGrantId: grant.onChainGrantId,
          milestoneIndex: milestone.index,
          expectedVerifier: grant.verifierAddress,
        });
        await refreshWalletBalances();
        setRoleWallets((prev) => ({ ...prev, verifier: receipt.signerAddress }));

        setLiveGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  releasedAmountUsdc: g.releasedAmountUsdc + milestone.amountUsdc,
                  milestones: g.milestones.map((m) =>
                    m.id !== milestone.id
                      ? m
                      : {
                          ...m,
                          status: 'released',
                          approvedBy: receipt.signerAddress,
                          releasedAt: nowIso,
                          releaseTxHash: receipt.txHash,
                          releaseBlockNumber: receipt.blockNumber,
                          releaseIsPlaceholder: false,
                          withdrawn: false,
                        },
                  ),
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `live-rel-${receipt.txHash}`,
          type: 'TRANCHE_RELEASED',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          milestoneIndex: milestone.index,
          milestoneTitle: milestone.title,
          amountUsdc: milestone.amountUsdc,
          actorName: grant.verifierName,
          actorAddress: receipt.signerAddress,
          recipientAddress: grant.nonprofitAddress,
          txHash: receipt.txHash,
          blockNumber: receipt.blockNumber,
          timestamp: nowIso,
          summary: `Approved Milestone ${milestone.index + 1} and unlocked ${formatUsdc(milestone.amountUsdc)} for project withdrawal.`,
          executionMode: 'live',
          isPlaceholder: false,
        };
        setLiveEvents((prev) => [newEvent, ...prev]);
        showToast({
          title: `Approved ${formatUsdc(milestone.amountUsdc)} on Arbitrum Sepolia`,
          detail: `Unlocked for Project Admin (${truncateAddress(grant.nonprofitAddress)}) to withdraw.`,
          txHash: receipt.txHash,
          isLiveTx: true,
        });
      } else {
        await new Promise((r) => setTimeout(r, 250));
        const txHash = generateDeterministicTxHash();
        const blockNumber = nextSimulatedBlock();

        setSandboxGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  releasedAmountUsdc: g.releasedAmountUsdc + milestone.amountUsdc,
                  milestones: g.milestones.map((m) =>
                    m.id !== milestone.id
                      ? m
                      : {
                          ...m,
                          status: 'released',
                          approvedBy: grant.verifierAddress,
                          releasedAt: nowIso,
                          releaseTxHash: txHash,
                          releaseBlockNumber: blockNumber,
                          releaseIsPlaceholder: true,
                          withdrawn: false,
                        },
                  ),
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `sim-rel-${Date.now()}`,
          type: 'TRANCHE_RELEASED',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          milestoneIndex: milestone.index,
          milestoneTitle: milestone.title,
          amountUsdc: milestone.amountUsdc,
          actorName: grant.verifierName,
          actorAddress: grant.verifierAddress,
          recipientAddress: grant.nonprofitAddress,
          txHash,
          blockNumber,
          timestamp: nowIso,
          summary: `Simulated approval of Milestone ${milestone.index + 1} (${formatUsdc(milestone.amountUsdc)}).`,
          executionMode: 'sandbox',
          isPlaceholder: true,
        };
        setSandboxEvents((prev) => [newEvent, ...prev]);
        showToast({
          title: `Simulated Approval: ${formatUsdc(milestone.amountUsdc)}`,
          detail: `Unlocked for ${grant.nonprofitName} in Demo Sandbox.`,
        });
      }
    } catch (err: unknown) {
      showToast({
        title: 'Approval failed',
        detail: err instanceof Error ? err.message : 'Unable to execute approve and release.',
      });
    } finally {
      setBusyMilestoneId(null);
    }
  };

  // Project Admin: withdraw unlocked USDC tranches to connected wallet
  const handleWithdrawGrantFunds = async (grant: Grant, destinationAddress: string) => {
    setBusyGrantId(grant.id);
    try {
      const claimableMilestones = grant.milestones.filter(
        (m) => m.status === 'released' && !m.withdrawn,
      );
      const claimableAmount = claimableMilestones.reduce((sum, m) => sum + m.amountUsdc, 0);
      if (claimableAmount <= 0) return;

      const nowIso = new Date().toISOString();

      if (isLiveMode) {
        const receipt = await executeLiveWithdrawFunds({
          contractAddress: grant.contractAddress || escrowAddress,
          onChainGrantId: grant.onChainGrantId,
          expectedProjectAdmin: grant.nonprofitAddress,
        });
        await refreshWalletBalances();
        setRoleWallets((prev) => ({ ...prev, project_admin: receipt.signerAddress }));

        setLiveGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  withdrawnAmountUsdc: g.withdrawnAmountUsdc + claimableAmount,
                  milestones: g.milestones.map((m) =>
                    m.status === 'released' && !m.withdrawn
                      ? {
                          ...m,
                          withdrawn: true,
                          withdrawnAt: nowIso,
                          withdrawTxHash: receipt.txHash,
                          withdrawBlockNumber: receipt.blockNumber,
                          withdrawnToAddress: receipt.signerAddress,
                          withdrawIsPlaceholder: false,
                        }
                      : m,
                  ),
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `live-wd-${receipt.txHash}`,
          type: 'FUNDS_WITHDRAWN',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          amountUsdc: claimableAmount,
          actorName: grant.nonprofitName,
          actorAddress: receipt.signerAddress,
          recipientAddress: receipt.signerAddress,
          txHash: receipt.txHash,
          blockNumber: receipt.blockNumber,
          timestamp: nowIso,
          summary: `Withdrew ${formatUsdc(claimableAmount)} to wallet ${truncateAddress(receipt.signerAddress)}.`,
          executionMode: 'live',
          isPlaceholder: false,
        };
        setLiveEvents((prev) => [newEvent, ...prev]);
        showToast({
          title: `Withdrew ${formatUsdc(claimableAmount)} on Arbitrum Sepolia`,
          detail: `Transferred from escrow to Project Admin wallet ${truncateAddress(receipt.signerAddress)}.`,
          txHash: receipt.txHash,
          isLiveTx: true,
        });
      } else {
        await new Promise((r) => setTimeout(r, 250));
        const txHash = generateDeterministicTxHash();
        const blockNumber = nextSimulatedBlock();

        setSandboxGrants((prev) =>
          prev.map((g) =>
            g.id !== grant.id
              ? g
              : {
                  ...g,
                  withdrawnAmountUsdc: g.withdrawnAmountUsdc + claimableAmount,
                  milestones: g.milestones.map((m) =>
                    m.status === 'released' && !m.withdrawn
                      ? {
                          ...m,
                          withdrawn: true,
                          withdrawnAt: nowIso,
                          withdrawTxHash: txHash,
                          withdrawBlockNumber: blockNumber,
                          withdrawnToAddress: destinationAddress,
                          withdrawIsPlaceholder: true,
                        }
                      : m,
                  ),
                },
          ),
        );

        const newEvent: OnChainEvent = {
          id: `sim-wd-${Date.now()}`,
          type: 'FUNDS_WITHDRAWN',
          grantId: grant.id,
          onChainGrantId: grant.onChainGrantId,
          grantTitle: grant.title,
          amountUsdc: claimableAmount,
          actorName: grant.nonprofitName,
          actorAddress: destinationAddress,
          recipientAddress: destinationAddress,
          txHash,
          blockNumber,
          timestamp: nowIso,
          summary: `Simulated withdrawal of ${formatUsdc(claimableAmount)} to ${truncateAddress(destinationAddress)}.`,
          executionMode: 'sandbox',
          isPlaceholder: true,
        };
        setSandboxEvents((prev) => [newEvent, ...prev]);
        showToast({
          title: `Simulated Withdrawal: ${formatUsdc(claimableAmount)}`,
          detail: `Transferred locally in Demo Sandbox.`,
        });
      }
    } catch (err: unknown) {
      showToast({
        title: 'Withdrawal failed',
        detail: err instanceof Error ? err.message : 'Unable to withdraw USDC funds.',
      });
    } finally {
      setBusyGrantId(null);
    }
  };

  const handleResetDemo = () => {
    setSandboxGrants(SEED_GRANTS);
    setSandboxEvents(SEED_EVENTS);
    setDonorDemoUsdc(INITIAL_DONOR_DEMO_USDC);
    setSelectedGrantId(SEED_GRANTS[0].id);
    showToast({
      title: 'Demo Sandbox restored',
      detail: 'Reset placeholder demo grants to their starting state.',
    });
  };

  // Strictly isolated datasets per experience mode
  const activeGrants = isLiveMode ? liveGrants : sandboxGrants;
  const activeEvents = isLiveMode ? liveEvents : sandboxEvents;

  const connectedAddr = wallet.address?.toLowerCase() ?? null;
  const demoDonorAddr = DEMO_ACCOUNTS.donor.address.toLowerCase();
  const demoProjectAddr = DEMO_ACCOUNTS.project_admin.address.toLowerCase();

  const allFundedGrants = activeGrants.filter((g) => g.fundingStatus === 'funded');
  const unfundedProposals = activeGrants.filter((g) => g.fundingStatus === 'unfunded');

  // Role-filtered views: in Live mode, strictly match the connected MetaMask wallet!
  const donorFundedGrants = isLiveMode
    ? connectedAddr
      ? allFundedGrants.filter((g) => g.donorAddress?.toLowerCase() === connectedAddr)
      : []
    : allFundedGrants.filter((g) => g.donorAddress?.toLowerCase() === demoDonorAddr);

  const otherDonorFundedGrants = isLiveMode
    ? allFundedGrants.filter(
        (g) => g.donorAddress && g.donorAddress.toLowerCase() !== connectedAddr,
      )
    : [];

  const projectAdminGrants = isLiveMode
    ? connectedAddr
      ? activeGrants.filter((g) => g.nonprofitAddress.toLowerCase() === connectedAddr)
      : []
    : activeGrants.filter((g) => g.nonprofitAddress.toLowerCase() === demoProjectAddr);

  const otherProjectAdminGrants = isLiveMode
    ? activeGrants.filter((g) => g.nonprofitAddress.toLowerCase() !== connectedAddr)
    : [];

  const donorGrantIds = new Set(donorFundedGrants.map((g) => g.id));
  const donorEvents = isLiveMode
    ? activeEvents.filter(
        (ev) =>
          donorGrantIds.has(ev.grantId) ||
          (connectedAddr && ev.actorAddress.toLowerCase() === connectedAddr),
      )
    : activeEvents.filter((ev) => donorGrantIds.has(ev.grantId));

  const projectAvailableToWithdraw = projectAdminGrants.reduce(
    (sum, g) => sum + (g.releasedAmountUsdc - g.withdrawnAmountUsdc),
    0,
  );
  const verifierPendingCount = activeGrants.reduce(
    (sum, g) =>
      g.fundingStatus === 'funded'
        ? sum + g.milestones.filter((m) => m.status === 'proof_submitted').length
        : sum,
    0,
  );

  const navItems = getNavItemsForRole(activeRole);
  const demoAccount = DEMO_ACCOUNTS[activeRole];

  // Check if connected MetaMask wallet differs from the user's saved wallet for the active role
  const savedWalletForActiveRole = roleWallets[activeRole];
  const isRoleWalletMismatch =
    isLiveMode &&
    wallet.connected &&
    Boolean(savedWalletForActiveRole) &&
    savedWalletForActiveRole!.toLowerCase() !== connectedAddr;

  // Check if connected wallet is saved under a DIFFERENT role (e.g., user switched to Donor while MetaMask is still Project Admin)
  const matchedOtherRole: AccountRole | null =
    isLiveMode && wallet.connected && connectedAddr
      ? (['donor', 'project_admin', 'verifier'] as AccountRole[]).find(
          (r) => r !== activeRole && roleWallets[r]?.toLowerCase() === connectedAddr,
        ) ?? null
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8FA] text-[#0B2239]">
      {/* Top Environment & Role Bar — sits cleanly ABOVE the application header */}
      <div className="bg-[#041B2E] text-[#D4E5F2] border-b border-white/10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Experience Mode Switch: Completely Separate Demo Sandbox vs Blank Live Testnet */}
            <div
              role="tablist"
              aria-label="Workspace environment"
              className="inline-flex items-center p-0.5 bg-[#031322] border border-white/15 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isLiveMode}
                onClick={() => handleExperienceModeChange('sandbox')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isLiveMode
                    ? 'bg-white text-[#072B47]'
                    : 'text-[#94B4CA] hover:text-white'
                }`}
              >
                Demo Sandbox
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isLiveMode}
                onClick={() => handleExperienceModeChange('live')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isLiveMode
                    ? 'bg-[#07825E] text-white'
                    : 'text-[#94B4CA] hover:text-white'
                }`}
              >
                Live Testnet
              </button>
            </div>

            {/* Role Dropdown */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="account-role-select"
                className="text-[#94B4CA] font-medium whitespace-nowrap"
              >
                {isLiveMode ? 'Active View' : 'Demo Account'}
              </label>
              <div className="relative">
                <select
                  id="account-role-select"
                  value={activeRole}
                  onChange={(e) => handleRoleChange(e.target.value as AccountRole)}
                  className="appearance-none bg-[#0A2D4A] hover:bg-[#103D61] text-white font-semibold text-xs pl-3 pr-8 py-1.5 rounded-lg border border-white/15 focus:outline-none focus:ring-2 focus:ring-[#7CD3F7]/50 transition-colors cursor-pointer"
                >
                  {isLiveMode ? (
                    <>
                      <option value="donor">
                        Donor{roleWallets.donor ? ` (${truncateAddress(roleWallets.donor)})` : ''}
                      </option>
                      <option value="project_admin">
                        Project Admin
                        {roleWallets.project_admin
                          ? ` (${truncateAddress(roleWallets.project_admin)})`
                          : ''}
                      </option>
                      <option value="verifier">
                        Verifier
                        {roleWallets.verifier ? ` (${truncateAddress(roleWallets.verifier)})` : ''}
                      </option>
                    </>
                  ) : (
                    <>
                      <option value="donor">Donor — Mercer Family Foundation</option>
                      <option value="project_admin">
                        Project Admin — Rift Valley Education Trust
                      </option>
                      <option value="verifier">Verifier — Global Impact Audit Council</option>
                    </>
                  )}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-[#94B4CA] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Mode-Specific Summary Context */}
            {!isLiveMode && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#94B4CA]">
                <span className="font-mono text-[#D4E5F2]">
                  {truncateAddress(demoAccount.address)}
                </span>
                <span aria-hidden="true">·</span>
                {activeRole === 'donor' && (
                  <span className="font-mono tabular-nums text-[#5EEAD4]">
                    Placeholder USDC: {formatUsdc(donorDemoUsdc)}
                  </span>
                )}
                {activeRole === 'project_admin' && (
                  <span className="font-mono tabular-nums text-[#5EEAD4]">
                    Withdrawable: {formatUsdc(projectAvailableToWithdraw)}
                  </span>
                )}
                {activeRole === 'verifier' && (
                  <span className="font-mono tabular-nums text-[#7CD3F7]">
                    {verifierPendingCount}{' '}
                    {verifierPendingCount === 1
                      ? 'proof awaiting review'
                      : 'proofs awaiting review'}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Side of Top Environment Bar */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 whitespace-nowrap">
            {isLiveMode ? (
              <>
                {wallet.connected && wallet.address ? (
                  <>
                    <span className="font-mono text-white">
                      MetaMask {truncateAddress(wallet.address, 6, 4)}
                    </span>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[#5EEAD4]">
                      {wallet.usdcBalance ?? '0.00'} USDC
                    </span>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={handleSwitchWalletAccount}
                      className="inline-flex items-center gap-1 font-semibold text-[#7CD3F7] hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3 h-3" aria-hidden="true" />
                      Switch Account
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectWallet}
                    className="inline-flex items-center gap-1 font-semibold text-[#7CD3F7] hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    <Wallet className="w-3 h-3" aria-hidden="true" />
                    Connect MetaMask
                  </button>
                )}

                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>

                {isEscrowVerifiedLive && escrowAddress ? (
                  <a
                    href={arbiscanAddressUrl(escrowAddress)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[#D4E5F2] hover:text-white inline-flex items-center gap-0.5"
                  >
                    Contract {truncateAddress(escrowAddress, 6, 4)}
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveView('contract_reference')}
                    className="font-semibold text-white hover:text-[#7CD3F7] underline underline-offset-4 cursor-pointer"
                  >
                    Link Deployed Contract
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="text-[#7CD3F7] font-medium">
                  Placeholder Demo Data · Not on Arbitrum Sepolia
                </span>
                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => handleExperienceModeChange('live')}
                  className="font-semibold text-white hover:text-[#7CD3F7] underline underline-offset-4 cursor-pointer"
                >
                  Open Blank Live Testnet
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Narmi-Aligned Top Bar — Strict 3-Zone Contract */}
      <header className="bg-white border-b border-[#D6E3EC] sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-8">
          {/* Zone 1: ImpacTrail Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveView(getDefaultViewForRole(activeRole))}
            aria-label="ImpacTrail home"
            className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#072B47]/30 rounded-md"
          >
            {logoLoadFailed ? (
              <span className="text-xl font-extrabold tracking-tight">
                <span className="text-[#072B47]">Impac</span>
                <span className="text-[#089E72]">Trail</span>
              </span>
            ) : (
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-09_at_15.01.37_8af36d79.jpeg"
                alt="ImpacTrail"
                referrerPolicy="no-referrer"
                onError={() => setLogoLoadFailed(true)}
                className="h-10 sm:h-11 w-auto object-contain mix-blend-multiply select-none"
              />
            )}
          </button>

          {/* Zone 2: Role-scoped single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm font-semibold"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-6 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === item.id
                    ? 'border-[#089E72] text-[#072B47]'
                    : 'border-transparent text-[#4B667D] hover:text-[#072B47]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single contextual primary CTA */}
          <div className="flex items-center shrink-0">
            {activeRole === 'donor' && (
              <button
                type="button"
                onClick={wallet.connected ? handleSwitchWalletAccount : handleConnectWallet}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  wallet.connected
                    ? 'text-[#072B47] bg-[#E8F2F8] hover:bg-[#D9E9F2] border border-[#BDD2E0]'
                    : 'text-white bg-[#07825E] hover:bg-[#056B4D]'
                }`}
              >
                {wallet.connected ? (
                  <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {wallet.connected && wallet.address
                  ? `${truncateAddress(wallet.address)} · ${wallet.usdcBalance ?? '0.00'} USDC`
                  : 'Connect Wallet'}
              </button>
            )}

            {activeRole === 'project_admin' && (
              <button
                type="button"
                onClick={() => setIsProposeGrantOpen(true)}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Propose Grant
              </button>
            )}

            {activeRole === 'verifier' && (
              <button
                type="button"
                onClick={() => setActiveView('verifier_queue')}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Review Queue ({verifierPendingCount})
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Role-Scoped Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden bg-white border-b border-[#D6E3EC] px-4 flex items-center gap-5 overflow-x-auto"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveView(item.id)}
            className={`py-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === item.id
                ? 'border-[#089E72] text-[#072B47]'
                : 'border-transparent text-[#4B667D]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Live Testnet Multi-Account & Contract Readiness Strip (Live Mode Only) */}
      {isLiveMode && activeView !== 'contract_reference' && (
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          {!isEscrowVerifiedLive ? (
            <div className="bg-white border border-[#D6E3EC] rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#072B47]">
                  Live Arbitrum Sepolia Testnet · Link Your Deployed Contract
                </div>
                <p className="text-xs text-[#476278]">
                  Paste the <span className="font-mono">ImpacTrailGrantEscrow</span> contract address you deployed on Arbitrum Sepolia, or open Smart Contract Setup to deploy a new one.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVerifyAndLinkContract(quickContractInput);
                }}
                className="flex flex-wrap items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={quickContractInput}
                  onChange={(e) => setQuickContractInput(e.target.value)}
                  placeholder="0x... deployed escrow contract"
                  aria-label="Deployed Arbitrum Sepolia escrow contract address"
                  className="px-3 py-2 text-xs font-mono bg-[#F4F8FA] border border-[#C0D3E0] rounded-lg text-[#0B2239] w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-[#072B47]/20 focus:border-[#072B47]"
                />
                <button
                  type="submit"
                  disabled={verifyingQuickContract}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {verifyingQuickContract ? 'Verifying...' : 'Verify & Link'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('contract_reference')}
                  className="px-3.5 py-2 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] hover:bg-[#EFF6FA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Deploy New
                </button>
              </form>
            </div>
          ) : !wallet.connected ? (
            <div className="bg-white border border-[#D6E3EC] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-[#375268]">
                <strong className="font-bold text-[#072B47]">
                  Live Arbitrum Sepolia Workspace
                </strong>
                <span className="mx-2 text-[#C2D3DF]" aria-hidden="true">
                  ·
                </span>
                Connect MetaMask to sign real transactions as{' '}
                <strong className="font-semibold text-[#0B2239]">
                  {getRoleDisplayLabel(activeRole)}
                </strong>
                . You can connect different MetaMask accounts for Donor, Project Admin, and Verifier.
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleConnectWallet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                  Connect MetaMask
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBarWipeOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#991B1B] hover:bg-red-50 bg-white border border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Wipe Testnet
                </button>
              </div>
            </div>
          ) : !wallet.isArbitrumSepolia ? (
            <div className="bg-white border border-[#F0D5B8] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-[#B45309]">
                <strong className="font-bold">Wrong Network:</strong> MetaMask is connected to Chain ID{' '}
                <span className="font-mono">{wallet.chainId}</span>. Switch to Arbitrum Sepolia (421614) to transact.
              </div>
              <button
                type="button"
                onClick={handleSwitchNetwork}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Switch to Arbitrum Sepolia
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#D6E3EC] rounded-xl px-5 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[#476278]">
                <span className="font-bold text-[#072B47]">Live Testnet Wallets</span>
                <span className="text-[#C2D3DF]" aria-hidden="true">
                  ·
                </span>
                <span>
                  Active MetaMask:{' '}
                  <strong className="font-mono text-[#0B2239]">
                    {truncateAddress(wallet.address!, 6, 4)}
                  </strong>{' '}
                  <span className="font-mono tabular-nums text-[#065F73]">
                    ({wallet.usdcBalance ?? '0.00'} USDC · {wallet.ethBalance ?? '0.0000'} ETH)
                  </span>
                </span>
                <span className="text-[#C2D3DF]" aria-hidden="true">
                  ·
                </span>
                <span>
                  Donor:{' '}
                  <span className="font-mono text-[#0B2239]">
                    {roleWallets.donor ? truncateAddress(roleWallets.donor) : 'Unassigned'}
                  </span>
                </span>
                <span className="text-[#C2D3DF]" aria-hidden="true">
                  ·
                </span>
                <span>
                  Project Admin:{' '}
                  <span className="font-mono text-[#0B2239]">
                    {roleWallets.project_admin
                      ? truncateAddress(roleWallets.project_admin)
                      : 'Unassigned'}
                  </span>
                </span>
                <span className="text-[#C2D3DF]" aria-hidden="true">
                  ·
                </span>
                <span>
                  Verifier:{' '}
                  <span className="font-mono text-[#0B2239]">
                    {roleWallets.verifier ? truncateAddress(roleWallets.verifier) : 'Unassigned'}
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {(isRoleWalletMismatch || matchedOtherRole) && (
                  <span className="font-semibold text-[#B45309]">
                    {isRoleWalletMismatch
                      ? `Saved ${getRoleDisplayLabel(activeRole)} is ${truncateAddress(savedWalletForActiveRole!)}`
                      : `Current wallet is saved as ${getRoleDisplayLabel(matchedOtherRole!)}`}
                  </span>
                )}
                {savedWalletForActiveRole?.toLowerCase() !== connectedAddr && (
                  <button
                    type="button"
                    onClick={() => handleAssignCurrentWalletToRole(activeRole)}
                    className="font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-4 whitespace-nowrap cursor-pointer"
                  >
                    Use as {getRoleDisplayLabel(activeRole)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSwitchWalletAccount}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#072B47] bg-[#E8F2F8] border border-[#BDD2E0] hover:bg-[#D9E9F2] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Switch MetaMask Account
                </button>
                <button
                  type="button"
                  onClick={() => syncFromArbitrumSepolia(escrowAddress, true)}
                  disabled={syncingGrants}
                  aria-label="Sync on-chain contract state"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#476278] hover:text-[#072B47] bg-white border border-[#D6E3EC] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingGrants ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Sync
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBarWipeOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-red-50 bg-white border border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Wipe Testnet
                </button>
              </div>
            </div>
          )}

          {confirmBarWipeOpen && (
            <div className="mt-3 bg-red-50 border border-red-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="text-red-900">
                <strong className="font-bold">Wipe Live Testnet?</strong> This disconnects MetaMask wallets, clears saved role addresses, and unlinks your contract so you must reconnect wallets and redeploy a fresh escrow contract.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleWipeLiveTestnet}
                  disabled={wipingLiveTestnet}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {wipingLiveTestnet ? 'Wiping...' : 'Confirm Wipe'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBarWipeOpen(false)}
                  disabled={wipingLiveTestnet}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] hover:bg-[#EFF6FA] rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inline Transaction Confirmation Notice */}
      {toast && (
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-white border border-[#072B47]/25 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="w-4 h-4 text-[#065F73] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs leading-relaxed">
                <span className="font-bold text-[#072B47]">{toast.title}</span>
                <span className="text-[#C2D3DF] mx-2" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#375268]">{toast.detail}</span>
                {toast.txHash && toast.isLiveTx && (
                  <>
                    <span className="text-[#C2D3DF] mx-2" aria-hidden="true">
                      ·
                    </span>
                    <a
                      href={arbiscanTxUrl(toast.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-mono font-semibold text-[#07825E] hover:text-[#056B4D] underline underline-offset-2"
                    >
                      Verify on Arbiscan {truncateAddress(toast.txHash, 6, 4)}
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </>
                )}
                {toast.actionLabel && toast.onAction && (
                  <>
                    <span className="text-[#C2D3DF] mx-2" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        toast.onAction?.();
                        setToast(null);
                      }}
                      className="font-semibold text-[#07825E] hover:text-[#056B4D] underline underline-offset-2 cursor-pointer"
                    >
                      {toast.actionLabel}
                    </button>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-[#567188] hover:text-[#072B47] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Role-Scoped Main Viewport */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* DONOR SCREENS */}
        {activeRole === 'donor' && activeView === 'donor_grants' && (
          <GrantsView
            roleScope="donor"
            isLiveMode={isLiveMode}
            isEscrowVerifiedLive={isEscrowVerifiedLive}
            wallet={wallet}
            grants={donorFundedGrants}
            unfundedCount={unfundedProposals.length}
            otherAccountGrantCount={otherDonorFundedGrants.length}
            otherAccountHintAddress={
              otherDonorFundedGrants[0]?.donorAddress ?? roleWallets.donor
            }
            events={donorEvents}
            selectedGrantId={selectedGrantId}
            onSelectGrant={setSelectedGrantId}
            onOpenPrimaryAction={() => setActiveView('donor_unfunded')}
            onOpenSubmitProof={() => {}}
            onApproveAndRelease={async () => {}}
            onNavigateSecondary={() => setActiveView('donor_unfunded')}
            onResetDemo={handleResetDemo}
            onSyncLiveGrants={() => syncFromArbitrumSepolia(escrowAddress, true)}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            onOpenContractSetup={() => setActiveView('contract_reference')}
            syncingGrants={syncingGrants}
            busyMilestoneId={busyMilestoneId}
          />
        )}

        {activeRole === 'donor' && activeView === 'donor_unfunded' && (
          <UnfundedGrantsView
            proposals={unfundedProposals}
            donorAvailableUsdc={donorDemoUsdc}
            wallet={wallet}
            isLiveMode={isLiveMode}
            isEscrowVerifiedLive={isEscrowVerifiedLive}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            onFundProposal={handleFundProposal}
            onOpenContractSetup={() => setActiveView('contract_reference')}
            busyGrantId={busyGrantId}
          />
        )}

        {activeRole === 'donor' && activeView === 'donor_ledger' && (
          <PaymentTrailView
            title="My Donation Payment Trail"
            description={
              isLiveMode
                ? 'Live Arbitrum Sepolia transaction trail for your connected Donor wallet. Every entry links directly to Arbiscan.'
                : 'Simulated Demo Sandbox payment trail using placeholder records (not recorded on Arbitrum Sepolia).'
            }
            events={donorEvents}
            isLiveMode={isLiveMode}
            onSelectGrantAndView={(grantId) => {
              setSelectedGrantId(grantId);
              setActiveView('donor_grants');
            }}
          />
        )}

        {/* PROJECT ADMIN SCREENS */}
        {activeRole === 'project_admin' && activeView === 'project_workspace' && (
          <GrantsView
            roleScope="project_admin"
            isLiveMode={isLiveMode}
            isEscrowVerifiedLive={isEscrowVerifiedLive}
            wallet={wallet}
            grants={projectAdminGrants}
            otherAccountGrantCount={otherProjectAdminGrants.length}
            otherAccountHintAddress={
              otherProjectAdminGrants[0]?.nonprofitAddress ?? roleWallets.project_admin
            }
            events={activeEvents}
            selectedGrantId={selectedGrantId}
            onSelectGrant={setSelectedGrantId}
            onOpenPrimaryAction={() => setIsProposeGrantOpen(true)}
            onOpenSubmitProof={(grant, milestone) => setProofTarget({ grant, milestone })}
            onApproveAndRelease={async () => {}}
            onNavigateSecondary={() => setActiveView('project_withdrawals')}
            onResetDemo={handleResetDemo}
            onSyncLiveGrants={() => syncFromArbitrumSepolia(escrowAddress, true)}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            onOpenContractSetup={() => setActiveView('contract_reference')}
            syncingGrants={syncingGrants}
            busyMilestoneId={busyMilestoneId}
          />
        )}

        {activeRole === 'project_admin' && activeView === 'project_withdrawals' && (
          <ProjectWithdrawalsView
            grants={projectAdminGrants}
            wallet={wallet}
            isLiveMode={isLiveMode}
            fallbackWalletAddress={DEMO_ACCOUNTS.project_admin.address}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            onWithdrawGrantFunds={handleWithdrawGrantFunds}
            busyGrantId={busyGrantId}
          />
        )}

        {/* VERIFIER SCREENS */}
        {activeRole === 'verifier' && activeView === 'verifier_grants' && (
          <GrantsView
            roleScope="verifier"
            isLiveMode={isLiveMode}
            isEscrowVerifiedLive={isEscrowVerifiedLive}
            wallet={wallet}
            grants={activeGrants}
            events={activeEvents}
            selectedGrantId={selectedGrantId}
            onSelectGrant={setSelectedGrantId}
            onOpenPrimaryAction={() => setActiveView('verifier_queue')}
            onOpenSubmitProof={() => {}}
            onApproveAndRelease={handleApproveAndRelease}
            onNavigateSecondary={() => setActiveView('verifier_queue')}
            onResetDemo={handleResetDemo}
            onSyncLiveGrants={() => syncFromArbitrumSepolia(escrowAddress, true)}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            onOpenContractSetup={() => setActiveView('contract_reference')}
            syncingGrants={syncingGrants}
            busyMilestoneId={busyMilestoneId}
          />
        )}

        {activeRole === 'verifier' && activeView === 'verifier_queue' && (
          <VerificationQueueView
            grants={activeGrants}
            isLiveMode={isLiveMode}
            wallet={wallet}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            onApproveAndRelease={handleApproveAndRelease}
            onSelectGrantAndView={(grantId) => {
              setSelectedGrantId(grantId);
              setActiveView('verifier_grants');
            }}
            busyMilestoneId={busyMilestoneId}
          />
        )}

        {activeRole === 'verifier' && activeView === 'verifier_ledger' && (
          <PaymentTrailView
            title="Platform Payment Trail"
            description={
              isLiveMode
                ? 'Live Arbitrum Sepolia audit log across all grants on your deployed escrow contract. Every entry links directly to Arbiscan.'
                : 'Simulated Demo Sandbox audit log using placeholder records (not recorded on Arbitrum Sepolia).'
            }
            events={activeEvents}
            isLiveMode={isLiveMode}
            onSelectGrantAndView={(grantId) => {
              setSelectedGrantId(grantId);
              setActiveView('verifier_grants');
            }}
          />
        )}

        {/* FOOTER-ONLY REFERENCE PAGE: SMART CONTRACT & LIVE DEPLOY */}
        {activeView === 'contract_reference' && (
          <SmartContractView
            executionMode={executionMode}
            onSetExecutionMode={handleExperienceModeChange}
            escrowAddress={escrowAddress}
            isEscrowVerifiedLive={isEscrowVerifiedLive}
            lastDeployTxHash={lastDeployTxHash}
            onUpdateEscrowAddress={(addr, verifiedLive) => {
              const changed = addr.toLowerCase() !== escrowAddress.toLowerCase();
              if (changed) {
                setLiveGrants([]);
                setLiveEvents([]);
              }
              setEscrowAddress(addr);
              setQuickContractInput(addr);
              setIsEscrowVerifiedLive(verifiedLive);
              if (verifiedLive) {
                setExecutionMode('live');
                syncFromArbitrumSepolia(addr, false);
              }
            }}
            onDeployNewContract={handleDeployNewContract}
            onSyncLiveGrants={() => syncFromArbitrumSepolia(escrowAddress, true)}
            onWipeLiveTestnet={handleWipeLiveTestnet}
            wallet={wallet}
            onConnectWallet={handleConnectWallet}
            onSwitchWallet={handleSwitchWalletAccount}
            latestBlock={latestLiveBlock}
            onBack={() => setActiveView(getDefaultViewForRole(activeRole))}
            deployingContract={deployingContract}
            syncingGrants={syncingGrants}
            wipingLiveTestnet={wipingLiveTestnet}
          />
        )}
      </main>

      {/* Quiet Narmi-Aligned Footer — Smart Contract Reference lives here */}
      <footer className="border-t border-[#D6E3EC] bg-white mt-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#476278]">
          <div>
            ImpacTrail Philanthropy Ledger · Arbitrum Sepolia Testnet (Chain ID 421614)
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <a
              href={`https://sepolia.arbiscan.io/token/${ARBITRUM_SEPOLIA.usdcAddress}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#072B47] transition-colors"
            >
              Official Testnet USDC
            </a>
            <button
              type="button"
              onClick={() => setActiveView('contract_reference')}
              className="font-semibold text-[#072B47] hover:text-[#07825E] transition-colors cursor-pointer"
            >
              Smart Contract Reference & Live Deploy
            </button>
          </div>
        </div>
      </footer>

      {/* Role-Specific Modals */}
      <ProposeGrantModal
        isOpen={isProposeGrantOpen}
        onClose={() => setIsProposeGrantOpen(false)}
        onSubmit={handleProposeGrant}
        organizationName={DEMO_ACCOUNTS.project_admin.organization}
        payoutAddress={isLiveMode ? wallet.address : DEMO_ACCOUNTS.project_admin.address}
        connectedWalletAddress={wallet.address}
        roleWallets={roleWallets}
        isLiveMode={isLiveMode}
      />

      <SubmitProofModal
        grant={proofTarget?.grant ?? null}
        milestone={proofTarget?.milestone ?? null}
        onClose={() => setProofTarget(null)}
        onSubmit={handleSubmitProof}
      />
    </div>
  );
}
