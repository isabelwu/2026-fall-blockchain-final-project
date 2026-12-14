import { useState } from 'react';
import {
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  FileText,
  Landmark,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
} from 'lucide-react';
import type {
  AccountRole,
  Grant,
  Milestone,
  OnChainEvent,
  WalletConnectionState,
} from '../types/grant';
import {
  arbiscanAddressUrl,
  arbiscanTxUrl,
  formatDateShort,
  formatDateTime,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface GrantsViewProps {
  roleScope: AccountRole;
  isLiveMode: boolean;
  isEscrowVerifiedLive: boolean;
  wallet: WalletConnectionState;
  grants: Grant[];
  unfundedCount?: number;
  otherAccountGrantCount?: number;
  otherAccountHintAddress?: string | null;
  events: OnChainEvent[];
  selectedGrantId: string;
  onSelectGrant: (grantId: string) => void;
  onOpenPrimaryAction: () => void;
  onOpenSubmitProof: (grant: Grant, milestone: Milestone) => void;
  onApproveAndRelease: (grant: Grant, milestone: Milestone) => Promise<void>;
  onNavigateSecondary: () => void;
  onResetDemo: () => void;
  onSyncLiveGrants: () => Promise<void>;
  onConnectWallet: () => Promise<void>;
  onSwitchWallet: () => Promise<void>;
  onOpenContractSetup: () => void;
  syncingGrants: boolean;
  busyMilestoneId: string | null;
}

type StatusFilter = 'all' | 'active' | 'unfunded' | 'completed';

export function GrantsView({
  roleScope,
  isLiveMode,
  isEscrowVerifiedLive,
  wallet,
  grants,
  unfundedCount = 0,
  otherAccountGrantCount = 0,
  otherAccountHintAddress = null,
  events,
  selectedGrantId,
  onSelectGrant,
  onOpenPrimaryAction,
  onOpenSubmitProof,
  onApproveAndRelease,
  onNavigateSecondary,
  onResetDemo,
  onSyncLiveGrants,
  onConnectWallet,
  onSwitchWallet,
  onOpenContractSetup,
  syncingGrants,
  busyMilestoneId,
}: GrantsViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const fundedGrants = grants.filter((g) => g.fundingStatus === 'funded');
  const unfundedGrants = grants.filter((g) => g.fundingStatus === 'unfunded');

  const totalEscrowed = fundedGrants.reduce((sum, g) => sum + g.totalAmountUsdc, 0);
  const totalReleased = fundedGrants.reduce((sum, g) => sum + g.releasedAmountUsdc, 0);
  const totalWithdrawn = fundedGrants.reduce((sum, g) => sum + g.withdrawnAmountUsdc, 0);
  const totalAvailableToWithdraw = totalReleased - totalWithdrawn;
  const totalRemainingEscrow = totalEscrowed - totalReleased;
  const awaitingVerificationCount = fundedGrants.reduce(
    (sum, g) => sum + g.milestones.filter((m) => m.status === 'proof_submitted').length,
    0,
  );
  const deployedPct =
    totalEscrowed > 0 ? Math.round((totalReleased / totalEscrowed) * 100) : 0;

  const filterTabs: Array<{ key: StatusFilter; label: string }> =
    roleScope === 'donor'
      ? [
          { key: 'all', label: 'All Funded' },
          { key: 'active', label: 'In Progress' },
          { key: 'completed', label: 'Fully Disbursed' },
        ]
      : roleScope === 'project_admin'
        ? [
            { key: 'all', label: 'All Projects' },
            { key: 'active', label: 'Funded Grants' },
            { key: 'unfunded', label: 'Submitted Proposals' },
          ]
        : [
            { key: 'all', label: 'All Grants' },
            { key: 'active', label: 'Active Funded' },
            { key: 'unfunded', label: 'Unfunded Proposals' },
            { key: 'completed', label: 'Completed' },
          ];

  const filteredGrants = grants.filter((grant) => {
    const isCompleted =
      grant.fundingStatus === 'funded' && grant.releasedAmountUsdc >= grant.totalAmountUsdc;

    if (filter === 'active') {
      if (roleScope === 'project_admin') {
        if (grant.fundingStatus !== 'funded') return false;
      } else {
        if (grant.fundingStatus !== 'funded' || isCompleted) return false;
      }
    }
    if (filter === 'unfunded' && grant.fundingStatus !== 'unfunded') return false;
    if (filter === 'completed' && !isCompleted) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        grant.title.toLowerCase().includes(q) ||
        grant.nonprofitName.toLowerCase().includes(q) ||
        grant.region.toLowerCase().includes(q) ||
        grant.sector.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selectedGrant =
    filteredGrants.find((g) => g.id === selectedGrantId) ??
    filteredGrants[0] ??
    null;

  const grantEvents = selectedGrant
    ? events.filter((ev) => ev.grantId === selectedGrant.id)
    : [];

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      setTimeout(() => setCopiedValue(null), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="space-y-8">
      {/* Narmi Forest Green Financial Hero Strip */}
      <section
        aria-label="Workspace Financial Overview"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-[#072B47] text-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/15"
      >
        {roleScope === 'donor' && (
          <>
            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Total Committed</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalEscrowed)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Across {fundedGrants.length} funded {fundedGrants.length === 1 ? 'grant' : 'grants'}
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Disbursed to Projects</div>
              <div className="mt-2 text-2xl font-bold text-[#5EEAD4] font-mono tabular-nums">
                {formatUsdc(totalReleased)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA] tabular-nums">
                {deployedPct}% verified and released
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Remaining in Escrow</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalRemainingEscrow)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Held in Arbitrum Sepolia USDC
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#B5CFE2]">Unfunded Proposals</div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-white font-mono tabular-nums">
                    {unfundedCount}
                  </span>
                  <button
                    type="button"
                    onClick={onNavigateSecondary}
                    className="text-xs font-semibold text-[#7CD3F7] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Explore proposals
                  </button>
                </div>
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Open requests seeking USDC backing
              </div>
            </div>
          </>
        )}

        {roleScope === 'project_admin' && (
          <>
            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Active Grant Funding</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalEscrowed)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Across {fundedGrants.length} funded {fundedGrants.length === 1 ? 'project' : 'projects'}
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#B5CFE2]">Available to Withdraw</div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-[#5EEAD4] font-mono tabular-nums">
                    {formatUsdc(totalAvailableToWithdraw)}
                  </span>
                  {totalAvailableToWithdraw > 0 && (
                    <button
                      type="button"
                      onClick={onNavigateSecondary}
                      className="text-xs font-semibold text-[#7CD3F7] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Withdraw now
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Approved tranches ready for wallet payout
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Withdrawn to Wallet</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalWithdrawn)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Settled directly to organization wallet
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Submitted Proposals</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {unfundedGrants.length}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Awaiting donor funding commitment
              </div>
            </div>
          </>
        )}

        {roleScope === 'verifier' && (
          <>
            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Total Platform Escrow</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalEscrowed)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                {fundedGrants.length} funded · {unfundedGrants.length} unfunded proposals
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Verified & Unlocked</div>
              <div className="mt-2 text-2xl font-bold text-[#5EEAD4] font-mono tabular-nums">
                {formatUsdc(totalReleased)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA] tabular-nums">
                {deployedPct}% of funded commitments approved
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B5CFE2]">Locked in Active Escrow</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalRemainingEscrow)}
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Awaiting milestone completion & audit
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#B5CFE2]">Proofs Awaiting Approval</div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-[#7CD3F7] font-mono tabular-nums">
                    {awaitingVerificationCount}
                  </span>
                  {awaitingVerificationCount > 0 && (
                    <button
                      type="button"
                      onClick={onNavigateSecondary}
                      className="text-xs font-semibold text-[#7CD3F7] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open queue
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1.5 text-xs text-[#94B4CA]">
                Approve and release unlocks tranche
              </div>
            </div>
          </>
        )}
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div
            role="tablist"
            aria-label="Filter grants"
            className="inline-flex items-center p-1 bg-[#E6EFF5] rounded-lg border border-[#D1DFEA]"
          >
            {filterTabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={filter === item.key}
                onClick={() => setFilter(item.key)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === item.key
                    ? 'bg-white text-[#072B47] shadow-xs'
                    : 'text-[#476278] hover:text-[#072B47]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#5B758C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search grant, organization, or region..."
              aria-label="Search grants"
              className="pl-10 pr-3.5 py-2 text-sm bg-white border border-[#CEDCE7] rounded-lg text-[#0B2239] placeholder:text-[#627C92] w-64 sm:w-72 focus:outline-none focus:ring-2 focus:ring-[#072B47]/20 focus:border-[#072B47]"
            />
          </div>
        </div>

        {isLiveMode ? (
          isEscrowVerifiedLive && (
            <button
              type="button"
              onClick={onSyncLiveGrants}
              disabled={syncingGrants}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#072B47] hover:text-[#07825E] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingGrants ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {syncingGrants ? 'Syncing Arbitrum Sepolia...' : 'Sync from Arbitrum Sepolia'}
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#476278] hover:text-[#072B47] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset placeholder data
          </button>
        )}
      </div>

      {/* Master-Detail Ledger */}
      {filteredGrants.length === 0 ? (
        <div className="bg-white border border-[#D6E3EC] rounded-xl p-12 text-center space-y-4">
          {isLiveMode && grants.length === 0 ? (
            <>
              <h3 className="text-xl font-bold text-[#072B47]">
                {!isEscrowVerifiedLive
                  ? 'Link your deployed Arbitrum Sepolia contract'
                  : !wallet.connected && roleScope !== 'verifier'
                    ? `Connect your ${roleScope === 'donor' ? 'Donor' : 'Project Admin'} MetaMask wallet`
                    : otherAccountGrantCount > 0
                      ? roleScope === 'donor'
                        ? 'No grants funded by this connected wallet yet'
                        : 'No projects proposed by this connected wallet yet'
                      : roleScope === 'donor'
                        ? 'No funded grants yet'
                        : roleScope === 'project_admin'
                          ? 'No grant proposals on your contract yet'
                          : 'No grants recorded on your contract yet'}
              </h3>

              <p className="text-sm text-[#476278] max-w-lg mx-auto leading-relaxed">
                {!isEscrowVerifiedLive
                  ? 'You are in the blank Live Testnet workspace. Link the ImpacTrailGrantEscrow address you already deployed on Arbitrum Sepolia (or deploy a fresh one) to start executing real transactions.'
                  : !wallet.connected && roleScope !== 'verifier'
                    ? `Live Testnet tracks grants strictly by MetaMask wallet address. Connect your ${roleScope === 'donor' ? 'Donor' : 'Project Admin'} account on Arbitrum Sepolia to see grants owned by that address.`
                    : otherAccountGrantCount > 0
                      ? `Connected wallet (${truncateAddress(wallet.address ?? '')}) has 0 matching grants here, while ${otherAccountGrantCount} live ${otherAccountGrantCount === 1 ? 'grant exists' : 'grants exist'} under ${otherAccountHintAddress ? truncateAddress(otherAccountHintAddress) : 'another wallet'}. Switch accounts in MetaMask to view them.`
                      : roleScope === 'donor'
                        ? unfundedCount > 0
                          ? `There ${unfundedCount === 1 ? 'is 1 live unfunded proposal' : `are ${unfundedCount} live unfunded proposals`} waiting on-chain. Open Unfunded Grants to commit Arbitrum Sepolia USDC from your Donor wallet.`
                          : 'Switch the Role dropdown above to Project Admin using your Project Admin MetaMask wallet and propose a small test grant (e.g. 1 USDC). Then switch back to Donor with your Donor wallet to fund it.'
                        : roleScope === 'project_admin'
                          ? 'Your Arbitrum Sepolia contract is connected and ready. Click Propose Grant to submit a live milestone grant (for example 1 USDC per milestone) from your Project Admin wallet.'
                          : 'Your Arbitrum Sepolia contract currently has 0 grants. Switch to Project Admin to propose a grant, fund it as Donor, and return here to audit and approve milestones.'}
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                {!isEscrowVerifiedLive ? (
                  <button
                    type="button"
                    onClick={onOpenContractSetup}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
                  >
                    Link Deployed Contract
                  </button>
                ) : !wallet.connected && roleScope !== 'verifier' ? (
                  <button
                    type="button"
                    onClick={onConnectWallet}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                    Connect MetaMask Wallet
                  </button>
                ) : (
                  <>
                    {otherAccountGrantCount > 0 && (
                      <button
                        type="button"
                        onClick={onSwitchWallet}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#072B47] bg-[#E8F2F8] border border-[#BDD2E0] hover:bg-[#D9E9F2] rounded-lg transition-colors cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        Switch MetaMask Account
                      </button>
                    )}
                    {roleScope === 'donor' && (
                      <button
                        type="button"
                        onClick={onNavigateSecondary}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
                      >
                        Explore Unfunded Grants ({unfundedCount})
                      </button>
                    )}
                    {roleScope === 'project_admin' && (
                      <button
                        type="button"
                        onClick={onOpenPrimaryAction}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
                      >
                        Propose Live Grant
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <h3 className="text-xl font-bold text-[#072B47]">
                No matching grants found
              </h3>
              <p className="text-sm text-[#476278] max-w-md mx-auto">
                {roleScope === 'project_admin'
                  ? 'Clear your search filter or submit a new grant proposal with milestones.'
                  : 'Clear your search filter to inspect all grants in this view.'}
              </p>
              <div className="pt-1 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 text-sm font-semibold text-[#072B47] bg-white border border-[#C0D3E0] rounded-lg hover:bg-[#EFF6FA] transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
                {roleScope === 'donor' && (
                  <button
                    type="button"
                    onClick={onNavigateSecondary}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
                  >
                    Explore Unfunded Grants
                  </button>
                )}
                {roleScope === 'project_admin' && (
                  <button
                    type="button"
                    onClick={onOpenPrimaryAction}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
                  >
                    Propose Grant
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Modular Narmi Registry Tile */}
          <aside className="lg:col-span-4 bg-white border border-[#D6E3EC] rounded-xl divide-y divide-[#E3EDF4] overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between bg-[#F8FBFC]">
              <h2 className="text-xs font-bold text-[#072B47]">
                {roleScope === 'donor'
                  ? 'My Funded Grants'
                  : roleScope === 'project_admin'
                    ? 'My Projects & Proposals'
                    : 'All Platform Grants'}
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#476278]">
                {filteredGrants.length} listed
              </span>
            </div>

            {filteredGrants.map((grant) => {
              const isSelected = selectedGrant?.id === grant.id;
              const isUnfunded = grant.fundingStatus === 'unfunded';
              const pct =
                !isUnfunded && grant.totalAmountUsdc > 0
                  ? Math.round((grant.releasedAmountUsdc / grant.totalAmountUsdc) * 100)
                  : 0;
              const pendingReviews = grant.milestones.filter(
                (m) => m.status === 'proof_submitted',
              ).length;
              const releasedCount = grant.milestones.filter(
                (m) => m.status === 'released',
              ).length;
              const unclaimedAmount = grant.releasedAmountUsdc - grant.withdrawnAmountUsdc;

              return (
                <button
                  key={grant.id}
                  type="button"
                  onClick={() => onSelectGrant(grant.id)}
                  className={`w-full text-left p-5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#072B47] ${
                    isSelected ? 'bg-[#E8F2F8]' : 'bg-white hover:bg-[#F3F8FB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#476278]">
                    <span className="font-mono font-medium tabular-nums text-[#072B47]">
                      {isUnfunded
                        ? `Proposal #${grant.onChainGrantId}`
                        : `Grant #${grant.onChainGrantId}`}
                    </span>
                    <span className="truncate">
                      {grant.isPlaceholder ? 'Placeholder Demo' : 'Live Arbitrum Sepolia'}
                    </span>
                  </div>

                  <h3
                    className={`mt-1.5 text-base leading-snug ${
                      isSelected ? 'text-[#072B47] font-bold' : 'text-[#0B2239] font-semibold'
                    }`}
                  >
                    {grant.title}
                  </h3>

                  <div className="mt-1 text-xs text-[#476278]">
                    {grant.nonprofitName} · {grant.region}
                  </div>

                  {isUnfunded ? (
                    <div className="mt-4 pt-3 border-t border-[#E3EDF4] flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-semibold text-[#0B2239]">
                        {formatUsdc(grant.totalAmountUsdc)} requested
                      </span>
                      <span className="font-semibold text-[#07825E]">Unfunded proposal</span>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <div className="flex items-baseline justify-between text-xs font-mono tabular-nums">
                        <span className="font-semibold text-[#072B47]">
                          {formatUsdc(grant.releasedAmountUsdc)}
                        </span>
                        <span className="text-[#476278]">
                          of {formatUsdc(grant.totalAmountUsdc)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-[#D5E2EC] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#065F73] to-[#089E72] rounded-full transition-transform duration-300 origin-left"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-[#476278] tabular-nums">
                          {releasedCount}/{grant.milestones.length} tranches unlocked
                        </span>
                        {roleScope === 'project_admin' && unclaimedAmount > 0 ? (
                          <span className="font-semibold text-[#07825E]">
                            {formatUsdc(unclaimedAmount)} ready
                          </span>
                        ) : pendingReviews > 0 ? (
                          <span className="font-semibold text-[#B45309]">
                            {pendingReviews} awaiting review
                          </span>
                        ) : pct === 100 ? (
                          <span className="font-semibold text-[#065F73]">Completed</span>
                        ) : (
                          <span className="text-[#476278]">In progress</span>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </aside>

          {/* Right Column: Selected Grant Dossier */}
          {selectedGrant && (
            <div className="lg:col-span-8 space-y-8">
              <article className="bg-white border border-[#D6E3EC] rounded-xl overflow-hidden">
                {/* Editorial Cover Image */}
                <div className="aspect-[16/7] w-full bg-[#EBF3F7] relative overflow-hidden border-b border-[#D6E3EC]">
                  {selectedGrant.coverImage && !failedImages[selectedGrant.id] ? (
                    <img
                      src={selectedGrant.coverImage}
                      alt={`${selectedGrant.title} project field documentation`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [selectedGrant.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#072B47] via-[#065F73] to-[#08788E] flex flex-col items-center justify-center p-6 text-center text-white">
                      <Landmark className="w-8 h-8 text-[#5EEAD4] mb-2" aria-hidden="true" />
                      <div className="text-xl font-bold">{selectedGrant.title}</div>
                      <div className="text-xs text-[#C8DFEE] mt-1">
                        {selectedGrant.region} · {selectedGrant.sector}
                      </div>
                    </div>
                  )}
                </div>

                {/* Grant Header & Provenance Notice */}
                <div className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#E3EDF4] text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#476278]">
                      <span className="font-mono font-semibold text-[#072B47]">
                        {selectedGrant.fundingStatus === 'unfunded'
                          ? `Proposal #${selectedGrant.onChainGrantId}`
                          : `Grant #${selectedGrant.onChainGrantId}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedGrant.region}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedGrant.sector}</span>
                      <span aria-hidden="true">·</span>
                      {selectedGrant.fundingStatus === 'funded' && selectedGrant.fundedAt ? (
                        <span>Funded {formatDateShort(selectedGrant.fundedAt)}</span>
                      ) : (
                        <span className="font-semibold text-[#07825E]">
                          Unfunded · Proposed {formatDateShort(selectedGrant.proposedAt)}
                        </span>
                      )}
                    </div>

                    {selectedGrant.isPlaceholder ? (
                      <span className="font-semibold text-[#B45309]">
                        Placeholder Demo Data · Not on Arbitrum Sepolia
                      </span>
                    ) : (
                      <a
                        href={arbiscanAddressUrl(
                          selectedGrant.contractAddress ?? selectedGrant.tokenAddress,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#065F73] hover:text-[#07825E] underline underline-offset-4"
                      >
                        Live on Arbitrum Sepolia · Arbiscan
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-bold text-[#072B47]">
                    {selectedGrant.title}
                  </h1>

                  <p className="mt-3 text-[15px] leading-relaxed text-[#375268] max-w-prose">
                    {selectedGrant.summary}
                  </p>

                  {/* Capital Progress Summary */}
                  <div className="mt-6 pt-6 border-t border-[#E3EDF4] grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div>
                      <div className="text-xs text-[#476278]">
                        {selectedGrant.fundingStatus === 'unfunded'
                          ? 'Requested Funding'
                          : 'Total Escrowed'}
                      </div>
                      <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0B2239]">
                        {formatUsdc(selectedGrant.totalAmountUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#476278]">Verified & Released</div>
                      <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#072B47]">
                        {formatUsdc(selectedGrant.releasedAmountUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#476278]">
                        {roleScope === 'project_admin'
                          ? 'Withdrawn to Wallet'
                          : 'Remaining in Escrow'}
                      </div>
                      <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0B2239]">
                        {roleScope === 'project_admin'
                          ? formatUsdc(selectedGrant.withdrawnAmountUsdc)
                          : selectedGrant.fundingStatus === 'unfunded'
                            ? formatUsdc(0)
                            : formatUsdc(
                                selectedGrant.totalAmountUsdc - selectedGrant.releasedAmountUsdc,
                              )}
                      </div>
                    </div>
                  </div>

                  {/* Narmi Transit-Line Milestone Wayfinding Track */}
                  <div className="mt-6 pt-6 border-t border-[#E3EDF4]">
                    <div className="text-xs font-semibold text-[#072B47] mb-4">
                      Disbursement Wayfinding Map
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {selectedGrant.milestones.map((m) => {
                        const isReleased = m.status === 'released';
                        const isSubmitted = m.status === 'proof_submitted';
                        return (
                          <div
                            key={`track-${m.id}`}
                            className="p-3.5 rounded-lg border border-[#E0ECF3] bg-[#F8FBFC]"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                                  isReleased
                                    ? 'bg-[#07825E] text-white'
                                    : isSubmitted
                                      ? 'bg-[#065F73] text-white'
                                      : 'bg-[#D5E2EC] text-[#375268]'
                                }`}
                              >
                                {String(m.index + 1).padStart(2, '0')}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-mono font-semibold text-[#0B2239] tabular-nums">
                                  {formatUsdc(m.amountUsdc)}
                                </div>
                                <div
                                  className={`text-[11px] font-medium truncate ${
                                    isReleased
                                      ? 'text-[#07825E]'
                                      : isSubmitted
                                        ? 'text-[#065F73]'
                                        : 'text-[#567188]'
                                  }`}
                                >
                                  {selectedGrant.fundingStatus === 'unfunded'
                                    ? 'Proposed'
                                    : isReleased
                                      ? m.withdrawn
                                        ? 'Withdrawn'
                                        : 'Unlocked'
                                      : isSubmitted
                                        ? 'Proof in review'
                                        : 'Pending'}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Counterparty Definition Grid */}
                  <dl className="mt-6 pt-6 border-t border-[#E3EDF4] grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
                    <div className="flex flex-col">
                      <dt className="text-xs text-[#476278]">Donor</dt>
                      <dd className="mt-1 font-semibold text-[#0B2239]">
                        {selectedGrant.donorName ?? 'Awaiting Donor Commitment'}
                      </dd>
                      {selectedGrant.donorAddress && (
                        <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#476278]">
                          <span>{truncateAddress(selectedGrant.donorAddress, 8, 6)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(selectedGrant.donorAddress!)}
                            aria-label="Copy donor address"
                            className="text-[#627C92] hover:text-[#072B47] cursor-pointer"
                          >
                            {copiedValue === selectedGrant.donorAddress ? (
                              <Check className="w-3.5 h-3.5 text-[#065F73]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </dd>
                      )}
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-[#476278]">Project Organization</dt>
                      <dd className="mt-1 font-semibold text-[#0B2239]">
                        {selectedGrant.nonprofitName}
                      </dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#476278]">
                        <span>{truncateAddress(selectedGrant.nonprofitAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.nonprofitAddress)}
                          aria-label="Copy organization address"
                          className="text-[#627C92] hover:text-[#072B47] cursor-pointer"
                        >
                          {copiedValue === selectedGrant.nonprofitAddress ? (
                            <Check className="w-3.5 h-3.5 text-[#065F73]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-[#476278]">Independent Verifier</dt>
                      <dd className="mt-1 font-semibold text-[#0B2239]">
                        {selectedGrant.verifierName}
                      </dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#476278]">
                        <span>{truncateAddress(selectedGrant.verifierAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.verifierAddress)}
                          aria-label="Copy verifier address"
                          className="text-[#627C92] hover:text-[#072B47] cursor-pointer"
                        >
                          {copiedValue === selectedGrant.verifierAddress ? (
                            <Check className="w-3.5 h-3.5 text-[#065F73]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-[#476278]">Settlement Token (Arbitrum Sepolia)</dt>
                      <dd className="mt-1 font-semibold text-[#0B2239]">Official Testnet USDC</dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#476278]">
                        <a
                          href={arbiscanAddressUrl(selectedGrant.tokenAddress)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#072B47] hover:text-[#07825E] underline underline-offset-2"
                        >
                          {truncateAddress(selectedGrant.tokenAddress, 8, 6)}
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Milestone Tranches Schedule */}
                <div className="border-t border-[#D6E3EC] px-6 sm:px-8 py-6">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-5 border-b border-[#E3EDF4]">
                    <div>
                      <h2 className="text-xl font-bold text-[#072B47]">
                        Milestone Tranches & Status Updates
                      </h2>
                      <p className="text-xs text-[#476278] mt-0.5">
                        {selectedGrant.fundingStatus === 'unfunded'
                          ? 'Proposed milestone schedule awaiting donor commitment.'
                          : 'Project Admin submits proof first, then the verifier approves and unlocks the tranche.'}
                      </p>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#476278]">
                      {selectedGrant.milestones.length} tranches
                    </div>
                  </div>

                  <div className="divide-y divide-[#E3EDF4]">
                    {selectedGrant.milestones.map((milestone) => {
                      const isBusy = busyMilestoneId === milestone.id;
                      const isFunded = selectedGrant.fundingStatus === 'funded';

                      return (
                        <div key={milestone.id} className="py-6 first:pt-5 last:pb-2">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span className="font-mono font-semibold text-[#072B47]">
                                  {String(milestone.index + 1).padStart(2, '0')}.
                                </span>
                                {!isFunded ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#567188]">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Proposed · Awaiting Funding
                                  </span>
                                ) : milestone.status === 'released' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#065F73]">
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    {milestone.withdrawn
                                      ? 'Approved & Withdrawn'
                                      : 'Approved & Ready to Withdraw'}
                                  </span>
                                ) : milestone.status === 'proof_submitted' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#07825E]">
                                    <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Proof Submitted · Under Verifier Review
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#567188]">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Escrowed · In Progress
                                  </span>
                                )}
                                {milestone.releasedAt && (
                                  <>
                                    <span className="text-[#C2D3DF]" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-[#476278]">
                                      Approved {formatDateShort(milestone.releasedAt)}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h3 className="text-base font-bold text-[#0B2239]">
                                {milestone.title}
                              </h3>

                              <p className="text-sm text-[#476278] leading-relaxed max-w-prose">
                                {milestone.criteria}
                              </p>
                            </div>

                            <div className="sm:text-right shrink-0">
                              <div className="text-base font-bold font-mono tabular-nums text-[#072B47]">
                                {formatUsdc(milestone.amountUsdc)}
                              </div>
                              <div className="text-xs text-[#476278] tabular-nums mt-0.5">
                                {Math.round(
                                  (milestone.amountUsdc / selectedGrant.totalAmountUsdc) * 100,
                                )}
                                % of grant
                              </div>
                            </div>
                          </div>

                          {/* Submitted Project Proof Update */}
                          {milestone.proof && (
                            <div className="mt-4 bg-[#F4F8FA] border border-[#D6E3EC] rounded-lg p-4 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#476278]">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#072B47]">
                                  <FileText className="w-3.5 h-3.5 text-[#065F73]" aria-hidden="true" />
                                  Project Status Update & Proof
                                </span>
                                <span className="font-mono tabular-nums">
                                  {milestone.proof.blockNumber > 0
                                    ? `Block #${milestone.proof.blockNumber.toLocaleString()} · `
                                    : ''}
                                  {formatDateTime(milestone.proof.submittedAt)}
                                </span>
                              </div>

                              <p className="text-sm text-[#1E3A52] leading-relaxed">
                                {milestone.proof.summary}
                              </p>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#476278] pt-1">
                                <span>
                                  <strong className="font-semibold text-[#0B2239]">Outcome:</strong>{' '}
                                  {milestone.proof.outcomeMetric}
                                </span>
                                <span className="text-[#C2D3DF]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-mono text-[#476278]">
                                  IPFS: {milestone.proof.ipfsCid}
                                </span>
                                <span className="text-[#C2D3DF]" aria-hidden="true">
                                  ·
                                </span>
                                {milestone.proof.isPlaceholder ? (
                                  <span className="font-medium text-[#B45309]">
                                    Placeholder proof (not on-chain)
                                  </span>
                                ) : milestone.proof.txHash ? (
                                  <a
                                    href={arbiscanTxUrl(milestone.proof.txHash)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-2"
                                  >
                                    View Proof on Arbiscan {truncateAddress(milestone.proof.txHash, 6, 4)}
                                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                ) : (
                                  <span className="font-medium text-[#065F73]">
                                    Stored on Arbitrum Sepolia
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Release & Withdrawal Receipt */}
                          {milestone.status === 'released' && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#065F73]">
                              <span>
                                {milestone.withdrawn
                                  ? `Verified by ${selectedGrant.verifierName} and withdrawn to ${truncateAddress(milestone.withdrawnToAddress ?? selectedGrant.nonprofitAddress)}`
                                  : `Approved by ${selectedGrant.verifierName} — ${formatUsdc(milestone.amountUsdc)} unlocked for project withdrawal`}
                              </span>
                              <div className="flex items-center gap-3 shrink-0">
                                {roleScope === 'project_admin' && !milestone.withdrawn && (
                                  <button
                                    type="button"
                                    onClick={onNavigateSecondary}
                                    className="font-semibold text-[#07825E] hover:text-[#056B4D] underline underline-offset-4 cursor-pointer"
                                  >
                                    Go to Withdrawals
                                  </button>
                                )}
                                {milestone.releaseIsPlaceholder ? (
                                  <span className="text-[#B45309] font-medium">
                                    Placeholder payout (not on-chain)
                                  </span>
                                ) : milestone.releaseTxHash ? (
                                  <a
                                    href={arbiscanTxUrl(milestone.releaseTxHash)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-2 whitespace-nowrap"
                                  >
                                    Approval on Arbiscan {truncateAddress(milestone.releaseTxHash, 6, 4)}
                                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          )}

                          {/* Role-Scoped Action Controls */}
                          {isFunded &&
                            roleScope === 'project_admin' &&
                            milestone.status === 'pending' && (
                              <div className="mt-4">
                                {isLiveMode &&
                                (!wallet.connected ||
                                  wallet.address?.toLowerCase() !==
                                    selectedGrant.nonprofitAddress.toLowerCase()) ? (
                                  <div className="flex flex-wrap items-center gap-3">
                                    <span className="text-xs font-medium text-[#B45309]">
                                      Switch MetaMask to Project Admin ({truncateAddress(selectedGrant.nonprofitAddress)}) to submit proof
                                    </span>
                                    <button
                                      type="button"
                                      onClick={wallet.connected ? onSwitchWallet : onConnectWallet}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#072B47] bg-[#EFF6FA] border border-[#C0D3E0] hover:bg-[#DCEBF3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                      {wallet.connected ? 'Switch Account' : 'Connect Wallet'}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onOpenSubmitProof(selectedGrant, milestone)}
                                    disabled={isBusy}
                                    className="px-4 py-2 text-xs font-semibold text-white bg-[#072B47] hover:bg-[#065F73] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Submit Milestone Proof
                                  </button>
                                )}
                              </div>
                            )}

                          {isFunded &&
                            roleScope === 'verifier' &&
                            milestone.status === 'proof_submitted' && (
                              <div className="mt-4">
                                {isLiveMode &&
                                (!wallet.connected ||
                                  wallet.address?.toLowerCase() !==
                                    selectedGrant.verifierAddress.toLowerCase()) ? (
                                  <div className="flex flex-wrap items-center gap-3">
                                    <span className="text-xs font-medium text-[#B45309]">
                                      Switch MetaMask to assigned Verifier ({truncateAddress(selectedGrant.verifierAddress)}) to approve
                                    </span>
                                    <button
                                      type="button"
                                      onClick={wallet.connected ? onSwitchWallet : onConnectWallet}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#072B47] bg-[#EFF6FA] border border-[#C0D3E0] hover:bg-[#DCEBF3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                      {wallet.connected ? 'Switch Account' : 'Connect Wallet'}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onApproveAndRelease(selectedGrant, milestone)}
                                    disabled={isBusy}
                                    className="px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    {isBusy
                                      ? 'Executing Approve & Release...'
                                      : `Approve & Release ${formatUsdc(milestone.amountUsdc)}`}
                                  </button>
                                )}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>

              {/* Grant-Specific On-Chain History */}
              <section className="bg-white border border-[#D6E3EC] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E3EDF4] flex items-center justify-between bg-[#F8FBFC]">
                  <h2 className="text-base font-bold text-[#072B47]">
                    Grant Activity & Payment Trail
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#476278]">
                    {grantEvents.length} records
                  </span>
                </div>

                {grantEvents.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#476278]">
                    No local event logs recorded for this synced on-chain grant yet. Inspect full contract history on Arbiscan.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E3EDF4] text-xs font-semibold text-[#476278] bg-[#F4F8FA]">
                          <th className="py-2.5 px-5 font-semibold">Event</th>
                          <th className="py-2.5 px-4 font-semibold">Details</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Block</th>
                          <th className="py-2.5 px-5 font-semibold text-right">Verification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3EDF4] text-xs">
                        {grantEvents.map((ev) => (
                          <tr key={ev.id} className="hover:bg-[#F3F8FB] transition-colors">
                            <td className="py-3 px-5 whitespace-nowrap font-semibold">
                              {ev.type === 'TRANCHE_RELEASED' && (
                                <span className="text-[#065F73]">Tranche Approved</span>
                              )}
                              {ev.type === 'FUNDS_WITHDRAWN' && (
                                <span className="text-[#072B47]">Funds Withdrawn</span>
                              )}
                              {ev.type === 'PROOF_SUBMITTED' && (
                                <span className="text-[#07825E]">Proof Submitted</span>
                              )}
                              {ev.type === 'GRANT_FUNDED' && (
                                <span className="text-[#0B2239]">Grant Funded</span>
                              )}
                              {ev.type === 'GRANT_PROPOSED' && (
                                <span className="text-[#476278]">Grant Proposed</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-[#476278] max-w-xs">
                              <div className="text-[#0B2239]">{ev.summary}</div>
                              <div className="text-[#567188] mt-0.5">
                                {ev.actorName} · {formatDateShort(ev.timestamp)}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#0B2239] whitespace-nowrap">
                              {ev.amountUsdc !== undefined ? formatUsdc(ev.amountUsdc) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#476278] whitespace-nowrap">
                              #{ev.blockNumber.toLocaleString()}
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              {ev.isPlaceholder ? (
                                <span className="text-[#B45309] font-medium">
                                  Placeholder (simulated)
                                </span>
                              ) : (
                                <a
                                  href={arbiscanTxUrl(ev.txHash)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 font-mono font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-2"
                                >
                                  Arbiscan {truncateAddress(ev.txHash, 6, 4)}
                                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
