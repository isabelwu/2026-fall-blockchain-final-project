import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Wallet, X } from 'lucide-react';
import { CreateGrantModal, type CreateGrantInput } from './components/CreateGrantModal';
import { GrantsView } from './components/GrantsView';
import { PaymentTrailView } from './components/PaymentTrailView';
import { SmartContractView } from './components/SmartContractView';
import { SubmitProofModal, type SubmitProofInput } from './components/SubmitProofModal';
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
  executeLiveApproveAndRelease,
  executeLiveCreateGrant,
  executeLiveSubmitProof,
  fetchLatestArbitrumSepoliaBlock,
  generateDeterministicTxHash,
} from './services/arbitrumService';
import type {
  AccountRole,
  ActiveTab,
  Grant,
  Milestone,
  OnChainEvent,
  WalletConnectionState,
} from './types/grant';
import { arbiscanTxUrl, formatUsdc, truncateAddress } from './utils/format';

const STORAGE_KEY = 'clearwater_arbitrum_sepolia_ledger_v1';

interface PersistedLedger {
  grants: Grant[];
  events: OnChainEvent[];
  donorDemoUsdc: number;
  escrowAddress: string;
  blockCounter: number;
}

interface ToastNotice {
  title: string;
  detail: string;
  txHash?: string;
}

function loadPersistedLedger(): PersistedLedger {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedLedger>;
      if (Array.isArray(parsed.grants) && Array.isArray(parsed.events)) {
        return {
          grants: parsed.grants,
          events: parsed.events,
          donorDemoUsdc:
            typeof parsed.donorDemoUsdc === 'number'
              ? parsed.donorDemoUsdc
              : INITIAL_DONOR_DEMO_USDC,
          escrowAddress: parsed.escrowAddress || DEFAULT_ESCROW_ADDRESS,
          blockCounter: typeof parsed.blockCounter === 'number' ? parsed.blockCounter : 99124800,
        };
      }
    }
  } catch {
    // Fallback to seed state if storage unavailable
  }

  return {
    grants: SEED_GRANTS,
    events: SEED_EVENTS,
    donorDemoUsdc: INITIAL_DONOR_DEMO_USDC,
    escrowAddress: DEFAULT_ESCROW_ADDRESS,
    blockCounter: 99124800,
  };
}

export default function App() {
  const initial = loadPersistedLedger();

  const [grants, setGrants] = useState<Grant[]>(initial.grants);
  const [events, setEvents] = useState<OnChainEvent[]>(initial.events);
  const [donorDemoUsdc, setDonorDemoUsdc] = useState<number>(initial.donorDemoUsdc);
  const [escrowAddress, setEscrowAddress] = useState<string>(initial.escrowAddress);
  const [blockCounter, setBlockCounter] = useState<number>(initial.blockCounter);
  const [latestLiveBlock, setLatestLiveBlock] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('grants');
  const [activeRole, setActiveRole] = useState<AccountRole>('philanthropist');
  const [executionMode, setExecutionMode] = useState<'sandbox' | 'live'>('sandbox');
  const [selectedGrantId, setSelectedGrantId] = useState<string>(
    initial.grants[0]?.id ?? 'grant-turkana-school',
  );

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [proofTarget, setProofTarget] = useState<{ grant: Grant; milestone: Milestone } | null>(
    null,
  );
  const [busyMilestoneId, setBusyMilestoneId] = useState<string | null>(null);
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

  useEffect(() => {
    try {
      const payload: PersistedLedger = {
        grants,
        events,
        donorDemoUsdc,
        escrowAddress,
        blockCounter,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [grants, events, donorDemoUsdc, escrowAddress, blockCounter]);

  useEffect(() => {
    let active = true;
    fetchLatestArbitrumSepoliaBlock().then((blk) => {
      if (active && blk) {
        setLatestLiveBlock(blk);
        setBlockCounter((prev) => Math.max(prev, blk));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = (notice: ToastNotice) => {
    setToast(notice);
  };

  const handleConnectWallet = async () => {
    const result = await connectArbitrumWallet();
    setWallet(result);
    if (result.connected && result.address) {
      showToast({
        title: result.isArbitrumSepolia
          ? 'Wallet connected on Arbitrum Sepolia'
          : 'Wallet connected',
        detail: `${truncateAddress(result.address, 6, 4)} · ${result.usdcBalance ?? '0.00'} USDC`,
      });
    } else if (result.error) {
      showToast({
        title: 'Wallet Notice',
        detail: result.error,
      });
    }
  };

  const nextSimulatedBlock = () => {
    const next = Math.max(blockCounter, latestLiveBlock ?? 99124800) + Math.floor(Math.random() * 14) + 3;
    setBlockCounter(next);
    return next;
  };

  const handleCreateGrant = async (input: CreateGrantInput) => {
    const totalAmountUsdc = input.milestones.reduce((sum, m) => sum + m.amountUsdc, 0);
    const nextOnChainId =
      grants.reduce((maxId, g) => Math.max(maxId, g.onChainGrantId), 0) + 1;
    const nowIso = new Date().toISOString();

    let txHash = generateDeterministicTxHash();
    let blockNumber = nextSimulatedBlock();

    if (executionMode === 'live') {
      const receipt = await executeLiveCreateGrant({
        contractAddress: escrowAddress,
        nonprofitAddress: input.nonprofitAddress,
        verifierAddress: input.verifierAddress,
        metadataUri: `ipfs://grant-${nextOnChainId}-${encodeURIComponent(input.title)}`,
        milestoneTitles: input.milestones.map((m) => m.title),
        milestoneAmountsUsdc: input.milestones.map((m) => m.amountUsdc),
      });
      txHash = receipt.txHash;
      blockNumber = receipt.blockNumber;
    } else {
      await new Promise((r) => setTimeout(r, 260));
    }

    const newGrantId = `grant-${Date.now()}`;
    const donor = DEMO_ACCOUNTS.philanthropist;

    const newGrant: Grant = {
      id: newGrantId,
      onChainGrantId: nextOnChainId,
      title: input.title,
      summary: input.summary,
      region: input.region,
      sector: input.sector,
      donorName: donor.organization,
      donorAddress: wallet.connected && executionMode === 'live' && wallet.address ? wallet.address : donor.address,
      nonprofitName: input.nonprofitName,
      nonprofitAddress: input.nonprofitAddress,
      verifierName: input.verifierName,
      verifierAddress: input.verifierAddress,
      tokenAddress: ARBITRUM_SEPOLIA.usdcAddress,
      totalAmountUsdc,
      releasedAmountUsdc: 0,
      createdAt: nowIso,
      creationTxHash: txHash,
      creationBlockNumber: blockNumber,
      milestones: input.milestones.map((m, index) => ({
        id: `${newGrantId}-m-${index + 1}`,
        index,
        title: m.title,
        criteria: m.criteria,
        amountUsdc: m.amountUsdc,
        status: 'pending',
      })),
    };

    const newEvent: OnChainEvent = {
      id: `ev-${Date.now()}`,
      type: 'GRANT_FUNDED',
      grantId: newGrant.id,
      onChainGrantId: newGrant.onChainGrantId,
      grantTitle: newGrant.title,
      amountUsdc: totalAmountUsdc,
      actorName: newGrant.donorName,
      actorAddress: newGrant.donorAddress,
      recipientAddress: newGrant.nonprofitAddress,
      txHash,
      blockNumber,
      timestamp: nowIso,
      summary: `Escrowed ${formatUsdc(totalAmountUsdc)} across ${newGrant.milestones.length} milestones.`,
      executionMode,
    };

    setGrants((prev) => [newGrant, ...prev]);
    setEvents((prev) => [newEvent, ...prev]);
    if (executionMode === 'sandbox') {
      setDonorDemoUsdc((prev) => Math.max(0, prev - totalAmountUsdc));
    }
    setSelectedGrantId(newGrant.id);
    setActiveTab('grants');
    showToast({
      title: `Grant #${newGrant.onChainGrantId} escrowed on Arbitrum Sepolia`,
      detail: `${formatUsdc(totalAmountUsdc)} locked in contract for ${newGrant.nonprofitName}.`,
      txHash,
    });
  };

  const handleSubmitProof = async (
    grant: Grant,
    milestone: Milestone,
    input: SubmitProofInput,
  ) => {
    setBusyMilestoneId(milestone.id);
    try {
      const nowIso = new Date().toISOString();
      let txHash = generateDeterministicTxHash();
      let blockNumber = nextSimulatedBlock();

      if (executionMode === 'live') {
        const receipt = await executeLiveSubmitProof({
          contractAddress: escrowAddress,
          onChainGrantId: grant.onChainGrantId,
          milestoneIndex: milestone.index,
          proofUri: input.evidenceUrl,
          summary: input.summary,
        });
        txHash = receipt.txHash;
        blockNumber = receipt.blockNumber;
      } else {
        await new Promise((r) => setTimeout(r, 240));
      }

      const submitterAddress =
        wallet.connected && executionMode === 'live' && wallet.address
          ? wallet.address
          : grant.nonprofitAddress;

      setGrants((prev) =>
        prev.map((g) => {
          if (g.id !== grant.id) return g;
          return {
            ...g,
            milestones: g.milestones.map((m) => {
              if (m.id !== milestone.id) return m;
              return {
                ...m,
                status: 'proof_submitted',
                proof: {
                  summary: input.summary,
                  evidenceUrl: input.evidenceUrl,
                  ipfsCid: input.ipfsCid,
                  outcomeMetric: input.outcomeMetric,
                  submittedBy: submitterAddress,
                  submittedAt: nowIso,
                  txHash,
                  blockNumber,
                },
              };
            }),
          };
        }),
      );

      const newEvent: OnChainEvent = {
        id: `ev-${Date.now()}`,
        type: 'PROOF_SUBMITTED',
        grantId: grant.id,
        onChainGrantId: grant.onChainGrantId,
        grantTitle: grant.title,
        milestoneIndex: milestone.index,
        milestoneTitle: milestone.title,
        amountUsdc: milestone.amountUsdc,
        actorName: grant.nonprofitName,
        actorAddress: submitterAddress,
        txHash,
        blockNumber,
        timestamp: nowIso,
        summary: `Submitted proof for Milestone ${milestone.index + 1}: ${input.outcomeMetric}.`,
        executionMode,
      };

      setEvents((prev) => [newEvent, ...prev]);
      showToast({
        title: `Milestone ${milestone.index + 1} proof recorded on-chain`,
        detail: `Ready for verifier sign-off to release ${formatUsdc(milestone.amountUsdc)}.`,
        txHash,
      });
    } finally {
      setBusyMilestoneId(null);
    }
  };

  const handleApproveAndRelease = async (grant: Grant, milestone: Milestone) => {
    setBusyMilestoneId(milestone.id);
    try {
      const nowIso = new Date().toISOString();
      let txHash = generateDeterministicTxHash();
      let blockNumber = nextSimulatedBlock();

      if (executionMode === 'live') {
        const receipt = await executeLiveApproveAndRelease({
          contractAddress: escrowAddress,
          onChainGrantId: grant.onChainGrantId,
          milestoneIndex: milestone.index,
        });
        txHash = receipt.txHash;
        blockNumber = receipt.blockNumber;
      } else {
        await new Promise((r) => setTimeout(r, 260));
      }

      const verifierAddress =
        wallet.connected && executionMode === 'live' && wallet.address
          ? wallet.address
          : grant.verifierAddress;

      setGrants((prev) =>
        prev.map((g) => {
          if (g.id !== grant.id) return g;
          return {
            ...g,
            releasedAmountUsdc: g.releasedAmountUsdc + milestone.amountUsdc,
            milestones: g.milestones.map((m) => {
              if (m.id !== milestone.id) return m;
              return {
                ...m,
                status: 'released',
                approvedBy: verifierAddress,
                releasedAt: nowIso,
                releaseTxHash: txHash,
                releaseBlockNumber: blockNumber,
              };
            }),
          };
        }),
      );

      const newEvent: OnChainEvent = {
        id: `ev-${Date.now()}`,
        type: 'TRANCHE_RELEASED',
        grantId: grant.id,
        onChainGrantId: grant.onChainGrantId,
        grantTitle: grant.title,
        milestoneIndex: milestone.index,
        milestoneTitle: milestone.title,
        amountUsdc: milestone.amountUsdc,
        actorName: grant.verifierName,
        actorAddress: verifierAddress,
        recipientAddress: grant.nonprofitAddress,
        txHash,
        blockNumber,
        timestamp: nowIso,
        summary: `Approved Milestone ${milestone.index + 1} and released ${formatUsdc(milestone.amountUsdc)} to ${grant.nonprofitName}.`,
        executionMode,
      };

      setEvents((prev) => [newEvent, ...prev]);
      showToast({
        title: `Released ${formatUsdc(milestone.amountUsdc)}`,
        detail: `Disbursed from escrow directly to ${grant.nonprofitName}.`,
        txHash,
      });
    } catch (err: unknown) {
      showToast({
        title: 'Transaction failed',
        detail: err instanceof Error ? err.message : 'Unable to execute approve and release.',
      });
    } finally {
      setBusyMilestoneId(null);
    }
  };

  const handleResetDemo = () => {
    setGrants(SEED_GRANTS);
    setEvents(SEED_EVENTS);
    setDonorDemoUsdc(INITIAL_DONOR_DEMO_USDC);
    setSelectedGrantId(SEED_GRANTS[0].id);
    showToast({
      title: 'Demo ledger restored',
      detail: 'Reset to initial Arbitrum Sepolia philanthropy grants and payment history.',
    });
  };

  const handlePrimaryCta = () => {
    if (activeRole !== 'philanthropist') {
      setActiveRole('philanthropist');
    }
    setIsCreateModalOpen(true);
  };

  const activeAccount = DEMO_ACCOUNTS[activeRole];
  const nonprofitReceivedUsdc = grants.reduce((sum, g) => sum + g.releasedAmountUsdc, 0);
  const pendingReviewCount = grants.reduce(
    (sum, g) => sum + g.milestones.filter((m) => m.status === 'proof_submitted').length,
    0,
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element display wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('grants')}
            className="font-serif text-xl font-medium tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clearwater
          </button>

          {/* Zone 2: 4 clean single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'grants', label: 'Grants' },
                { id: 'verifications', label: 'Verification Queue' },
                { id: 'ledger', label: 'Payment Trail' },
                { id: 'contract', label: 'Smart Contract' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.id
                    ? 'border-emerald-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create Grant
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Nav Bar (compact single-row scrollable) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden bg-white border-b border-slate-200 px-4 flex items-center gap-5 overflow-x-auto"
      >
        {(
          [
            { id: 'grants', label: 'Grants' },
            { id: 'verifications', label: 'Verification Queue' },
            { id: 'ledger', label: 'Payment Trail' },
            { id: 'contract', label: 'Smart Contract' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`py-3 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id
                ? 'border-emerald-900 text-slate-900'
                : 'border-transparent text-slate-500'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Workspace Toolbar: Demo Account Role Switcher & Arbitrum Sepolia Context */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Demo Account:
              </span>
              <div
                role="tablist"
                aria-label="Switch demo account role"
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
              >
                {(
                  [
                    { role: 'philanthropist', label: 'Philanthropist' },
                    { role: 'nonprofit', label: 'Nonprofit Admin' },
                    { role: 'verifier', label: 'Verifier' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.role}
                    type="button"
                    role="tab"
                    aria-selected={activeRole === item.role}
                    onClick={() => setActiveRole(item.role)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeRole === item.role
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Persona Quiet Metadata */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
              <span className="font-medium text-slate-900">{activeAccount.organization}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-500">
                {truncateAddress(activeAccount.address)}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              {activeRole === 'philanthropist' && (
                <span className="font-mono tabular-nums text-emerald-900 font-medium">
                  Available: {formatUsdc(donorDemoUsdc)}
                </span>
              )}
              {activeRole === 'nonprofit' && (
                <span className="font-mono tabular-nums text-emerald-900 font-medium">
                  Received: {formatUsdc(nonprofitReceivedUsdc)}
                </span>
              )}
              {activeRole === 'verifier' && (
                <span className="font-mono tabular-nums text-amber-800 font-medium">
                  {pendingReviewCount}{' '}
                  {pendingReviewCount === 1 ? 'proof awaiting approval' : 'proofs awaiting approval'}
                </span>
              )}
            </div>
          </div>

          {/* Right: Arbitrum Sepolia Settlement Context & Wallet Connect */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="font-medium text-slate-700">Arbitrum Sepolia</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <a
                href={`https://sepolia.arbiscan.io/token/${ARBITRUM_SEPOLIA.usdcAddress}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono hover:text-emerald-900 inline-flex items-center gap-0.5"
              >
                USDC {truncateAddress(ARBITRUM_SEPOLIA.usdcAddress, 6, 4)}
                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>

            <button
              type="button"
              onClick={handleConnectWallet}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              {wallet.connected && wallet.address
                ? `${truncateAddress(wallet.address)} (${wallet.usdcBalance ?? '0.00'} USDC)`
                : 'Connect Wallet'}
            </button>
          </div>
        </div>
      </div>

      {/* Inline Transaction Confirmation Notice */}
      {toast && (
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="bg-white border border-emerald-900/25 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs">
                <span className="font-semibold text-slate-900">{toast.title}</span>
                <span className="text-slate-300 mx-2" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600">{toast.detail}</span>
                {toast.txHash && (
                  <>
                    <span className="text-slate-300 mx-2" aria-hidden="true">
                      ·
                    </span>
                    <a
                      href={arbiscanTxUrl(toast.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-mono text-emerald-900 hover:underline underline-offset-2"
                    >
                      View Tx {truncateAddress(toast.txHash, 6, 4)}
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'grants' && (
          <GrantsView
            grants={grants}
            events={events}
            selectedGrantId={selectedGrantId}
            onSelectGrant={setSelectedGrantId}
            activeRole={activeRole}
            onSwitchRole={setActiveRole}
            onOpenCreateGrant={handlePrimaryCta}
            onOpenSubmitProof={(grant, milestone) => setProofTarget({ grant, milestone })}
            onApproveAndRelease={handleApproveAndRelease}
            onJumpToVerifications={() => setActiveTab('verifications')}
            onResetDemo={handleResetDemo}
            busyMilestoneId={busyMilestoneId}
          />
        )}

        {activeTab === 'verifications' && (
          <VerificationQueueView
            grants={grants}
            activeRole={activeRole}
            onSwitchRole={setActiveRole}
            onApproveAndRelease={handleApproveAndRelease}
            onSelectGrantAndView={(grantId) => {
              setSelectedGrantId(grantId);
              setActiveTab('grants');
            }}
            busyMilestoneId={busyMilestoneId}
          />
        )}

        {activeTab === 'ledger' && (
          <PaymentTrailView
            events={events}
            onSelectGrantAndView={(grantId) => {
              setSelectedGrantId(grantId);
              setActiveTab('grants');
            }}
          />
        )}

        {activeTab === 'contract' && (
          <SmartContractView
            executionMode={executionMode}
            onSetExecutionMode={setExecutionMode}
            escrowAddress={escrowAddress}
            onUpdateEscrowAddress={setEscrowAddress}
            wallet={wallet}
            onConnectWallet={handleConnectWallet}
            latestBlock={latestLiveBlock}
          />
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            Clearwater Philanthropy Ledger · Arbitrum Sepolia Testnet (Chain ID 421614)
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href={`https://sepolia.arbiscan.io/token/${ARBITRUM_SEPOLIA.usdcAddress}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 transition-colors"
            >
              Official Testnet USDC
            </a>
            <button
              type="button"
              onClick={() => setActiveTab('contract')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Escrow Solidity Source
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Public Audit Trail
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <CreateGrantModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateGrant}
        donorAvailableUsdc={donorDemoUsdc}
        executionMode={executionMode}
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
