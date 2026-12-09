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
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-[#0F3D2E] text-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/15"
      >
        {roleScope === 'donor' && (
          <>
            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Total Committed</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalEscrowed)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Across {fundedGrants.length} funded {fundedGrants.length === 1 ? 'grant' : 'grants'}
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Disbursed to Projects</div>
              <div className="mt-2 text-2xl font-bold text-[#9BE2C0] font-mono tabular-nums">
                {formatUsdc(totalReleased)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE] tabular-nums">
                {deployedPct}% verified and released
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Remaining in Escrow</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalRemainingEscrow)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Held in Arbitrum Sepolia USDC
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#B8D2C6]">Unfunded Proposals</div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-white font-mono tabular-nums">
                    {unfundedCount}
                  </span>
                  <button
                    type="button"
                    onClick={onNavigateSecondary}
                    className="text-xs font-semibold text-[#F7C5A8] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Explore proposals
                  </button>
                </div>
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Open requests seeking USDC backing
              </div>
            </div>
          </>
        )}

        {roleScope === 'project_admin' && (
          <>
            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Active Grant Funding</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalEscrowed)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Across {fundedGrants.length} funded {fundedGrants.length === 1 ? 'project' : 'projects'}
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#B8D2C6]">Available to Withdraw</div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-[#9BE2C0] font-mono tabular-nums">
                    {formatUsdc(totalAvailableToWithdraw)}
                  </span>
                  {totalAvailableToWithdraw > 0 && (
                    <button
                      type="button"
                      onClick={onNavigateSecondary}
                      className="text-xs font-semibold text-[#F7C5A8] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Withdraw now
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Approved tranches ready for wallet payout
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Withdrawn to Wallet</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalWithdrawn)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Settled directly to organization wallet
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Submitted Proposals</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {unfundedGrants.length}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Awaiting donor funding commitment
              </div>
            </div>
          </>
        )}

        {roleScope === 'verifier' && (
          <>
            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Total Platform Escrow</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalEscrowed)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                {fundedGrants.length} funded · {unfundedGrants.length} unfunded proposals
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Verified & Unlocked</div>
              <div className="mt-2 text-2xl font-bold text-[#9BE2C0] font-mono tabular-nums">
                {formatUsdc(totalReleased)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE] tabular-nums">
                {deployedPct}% of funded commitments approved
              </div>
            </div>

            <div className="p-6">
              <div className="text-xs font-medium text-[#B8D2C6]">Locked in Active Escrow</div>
              <div className="mt-2 text-2xl font-bold text-white font-mono tabular-nums">
                {formatUsdc(totalRemainingEscrow)}
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
                Awaiting milestone completion & audit
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#B8D2C6]">Proofs Awaiting Approval</div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-[#F7C5A8] font-mono tabular-nums">
                    {awaitingVerificationCount}
                  </span>
                  {awaitingVerificationCount > 0 && (
                    <button
                      type="button"
                      onClick={onNavigateSecondary}
                      className="text-xs font-semibold text-[#F7C5A8] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open queue
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1.5 text-xs text-[#9ABBAE]">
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
            className="inline-flex items-center p-1 bg-[#E9EFEC] rounded-lg border border-[#D8E2DD]"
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
                    ? 'bg-white text-[#0F3D2E] shadow-xs'
                    : 'text-[#4A6158] hover:text-[#0F3D2E]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#5F786D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search grant, organization, or region..."
              aria-label="Search grants"
              className="pl-10 pr-3.5 py-2 text-sm bg-white border border-[#D5DFDA] rounded-lg text-[#10231C] placeholder:text-[#6B8278] w-64 sm:w-72 focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
            />
          </div>
        </div>

        {isLiveMode ? (
          isEscrowVerifiedLive && (
            <button
              type="button"
              onClick={onSyncLiveGrants}
              disabled={syncingGrants}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3D2E] hover:text-[#C8501B] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A6158] hover:text-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset placeholder data
          </button>
        )}
      </div>

      {/* Master-Detail Ledger */}
      {filteredGrants.length === 0 ? (
        <div className="bg-white border border-[#DDE5E1] rounded-xl p-12 text-center space-y-4">
          {isLiveMode && grants.length === 0 ? (
            <>
              <h3 className="text-xl font-bold text-[#0F3D2E]">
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

              <p className="text-sm text-[#4A6158] max-w-lg mx-auto leading-relaxed">
                {!isEscrowVerifiedLive
                  ? 'You are in the blank Live Testnet workspace. Link the ClearwaterGrantEscrow address you already deployed on Arbitrum Sepolia (or deploy a fresh one) to start executing real transactions.'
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
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors cursor-pointer"
                  >
                    Link Deployed Contract
                  </button>
                ) : !wallet.connected && roleScope !== 'verifier' ? (
                  <button
                    type="button"
                    onClick={onConnectWallet}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors cursor-pointer"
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
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0F3D2E] bg-[#EEF5F2] border border-[#C6DAD1] hover:bg-[#E1EDE8] rounded-lg transition-colors cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        Switch MetaMask Account
                      </button>
                    )}
                    {roleScope === 'donor' && (
                      <button
                        type="button"
                        onClick={onNavigateSecondary}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors cursor-pointer"
                      >
                        Explore Unfunded Grants ({unfundedCount})
                      </button>
                    )}
                    {roleScope === 'project_admin' && (
                      <button
                        type="button"
                        onClick={onOpenPrimaryAction}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors cursor-pointer"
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
              <h3 className="text-xl font-bold text-[#0F3D2E]">
                No matching grants found
              </h3>
              <p className="text-sm text-[#4A6158] max-w-md mx-auto">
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
                  className="px-4 py-2 text-sm font-semibold text-[#0F3D2E] bg-white border border-[#C9D6D0] rounded-lg hover:bg-[#F2F7F4] transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
                {roleScope === 'donor' && (
                  <button
                    type="button"
                    onClick={onNavigateSecondary}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors cursor-pointer"
                  >
                    Explore Unfunded Grants
                  </button>
                )}
                {roleScope === 'project_admin' && (
                  <button
                    type="button"
                    onClick={onOpenPrimaryAction}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors cursor-pointer"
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
          <aside className="lg:col-span-4 bg-white border border-[#DDE5E1] rounded-xl divide-y divide-[#E6ECE9] overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between bg-[#F9FBFA]">
              <h2 className="text-xs font-bold text-[#0F3D2E]">
                {roleScope === 'donor'
                  ? 'My Funded Grants'
                  : roleScope === 'project_admin'
                    ? 'My Projects & Proposals'
                    : 'All Platform Grants'}
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#4A6158]">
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
                  className={`w-full text-left p-5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3D2E] ${
                    isSelected ? 'bg-[#EEF5F2]' : 'bg-white hover:bg-[#F7FAF8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#4A6158]">
                    <span className="font-mono font-medium tabular-nums text-[#0F3D2E]">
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
                      isSelected ? 'text-[#0F3D2E] font-bold' : 'text-[#10231C] font-semibold'
                    }`}
                  >
                    {grant.title}
                  </h3>

                  <div className="mt-1 text-xs text-[#4A6158]">
                    {grant.nonprofitName} · {grant.region}
                  </div>

                  {isUnfunded ? (
                    <div className="mt-4 pt-3 border-t border-[#E6ECE9] flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-semibold text-[#10231C]">
                        {formatUsdc(grant.totalAmountUsdc)} requested
                      </span>
                      <span className="font-semibold text-[#C8501B]">Unfunded proposal</span>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <div className="flex items-baseline justify-between text-xs font-mono tabular-nums">
                        <span className="font-semibold text-[#0F3D2E]">
                          {formatUsdc(grant.releasedAmountUsdc)}
                        </span>
                        <span className="text-[#4A6158]">
                          of {formatUsdc(grant.totalAmountUsdc)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-[#DCE6E1] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0F3D2E] rounded-full transition-transform duration-300 origin-left"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-[#4A6158] tabular-nums">
                          {releasedCount}/{grant.milestones.length} tranches unlocked
                        </span>
                        {roleScope === 'project_admin' && unclaimedAmount > 0 ? (
                          <span className="font-semibold text-[#C8501B]">
                            {formatUsdc(unclaimedAmount)} ready
                          </span>
                        ) : pendingReviews > 0 ? (
                          <span className="font-semibold text-[#B45309]">
                            {pendingReviews} awaiting review
                          </span>
                        ) : pct === 100 ? (
                          <span className="font-semibold text-[#16523E]">Completed</span>
                        ) : (
                          <span className="text-[#4A6158]">In progress</span>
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
              <article className="bg-white border border-[#DDE5E1] rounded-xl overflow-hidden">
                {/* Editorial Cover Image */}
                <div className="aspect-[16/7] w-full bg-[#EBF1EE] relative overflow-hidden border-b border-[#DDE5E1]">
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
                    <div className="w-full h-full bg-gradient-to-br from-[#0F3D2E] via-[#16523E] to-[#1D6B51] flex flex-col items-center justify-center p-6 text-center text-white">
                      <Landmark className="w-8 h-8 text-[#9BE2C0] mb-2" aria-hidden="true" />
                      <div className="text-xl font-bold">{selectedGrant.title}</div>
                      <div className="text-xs text-[#CDE0D7] mt-1">
                        {selectedGrant.region} · {selectedGrant.sector}
                      </div>
                    </div>
                  )}
                </div>

                {/* Grant Header & Provenance Notice */}
                <div className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#E6ECE9] text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#4A6158]">
                      <span className="font-mono font-semibold text-[#0F3D2E]">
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
                        <span className="font-semibold text-[#C8501B]">
                          Unfunded · Proposed {formatDateShort(selectedGrant.proposedAt)}
                        </span>
                      )}
                    </div>

                    {selectedGrant.isPlaceholder ? (
                      <span className="font-semibold text-[#9A3412]">
                        Placeholder Demo Data · Not on Arbitrum Sepolia
                      </span>
                    ) : (
                      <a
                        href={arbiscanAddressUrl(
                          selectedGrant.contractAddress ?? selectedGrant.tokenAddress,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#16523E] hover:text-[#C8501B] underline underline-offset-4"
                      >
                        Live on Arbitrum Sepolia · Arbiscan
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F3D2E]">
                    {selectedGrant.title}
                  </h1>

                  <p className="mt-3 text-[15px] leading-relaxed text-[#3E554C] max-w-prose">
                    {selectedGrant.summary}
                  </p>

                  {/* Capital Progress Summary */}
                  <div className="mt-6 pt-6 border-t border-[#E6ECE9] grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div>
                      <div className="text-xs text-[#4A6158]">
                        {selectedGrant.fundingStatus === 'unfunded'
                          ? 'Requested Funding'
                          : 'Total Escrowed'}
                      </div>
                      <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#10231C]">
                        {formatUsdc(selectedGrant.totalAmountUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#4A6158]">Verified & Released</div>
                      <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0F3D2E]">
                        {formatUsdc(selectedGrant.releasedAmountUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#4A6158]">
                        {roleScope === 'project_admin'
                          ? 'Withdrawn to Wallet'
                          : 'Remaining in Escrow'}
                      </div>
                      <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#10231C]">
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
                  <div className="mt-6 pt-6 border-t border-[#E6ECE9]">
                    <div className="text-xs font-semibold text-[#0F3D2E] mb-4">
                      Disbursement Wayfinding Map
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {selectedGrant.milestones.map((m) => {
                        const isReleased = m.status === 'released';
                        const isSubmitted = m.status === 'proof_submitted';
                        return (
                          <div
                            key={`track-${m.id}`}
                            className="p-3.5 rounded-lg border border-[#E2EAE6] bg-[#F9FBFA]"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                                  isReleased
                                    ? 'bg-[#0F3D2E] text-white'
                                    : isSubmitted
                                      ? 'bg-[#C8501B] text-white'
                                      : 'bg-[#DCE5E0] text-[#3E554C]'
                                }`}
                              >
                                {String(m.index + 1).padStart(2, '0')}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-mono font-semibold text-[#10231C] tabular-nums">
                                  {formatUsdc(m.amountUsdc)}
                                </div>
                                <div
                                  className={`text-[11px] font-medium truncate ${
                                    isReleased
                                      ? 'text-[#16523E]'
                                      : isSubmitted
                                        ? 'text-[#C8501B]'
                                        : 'text-[#5A7066]'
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
                  <dl className="mt-6 pt-6 border-t border-[#E6ECE9] grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
                    <div className="flex flex-col">
                      <dt className="text-xs text-[#4A6158]">Donor</dt>
                      <dd className="mt-1 font-semibold text-[#10231C]">
                        {selectedGrant.donorName ?? 'Awaiting Donor Commitment'}
                      </dd>
                      {selectedGrant.donorAddress && (
                        <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#4A6158]">
                          <span>{truncateAddress(selectedGrant.donorAddress, 8, 6)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(selectedGrant.donorAddress!)}
                            aria-label="Copy donor address"
                            className="text-[#6B8278] hover:text-[#0F3D2E] cursor-pointer"
                          >
                            {copiedValue === selectedGrant.donorAddress ? (
                              <Check className="w-3.5 h-3.5 text-[#16523E]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </dd>
                      )}
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-[#4A6158]">Project Organization</dt>
                      <dd className="mt-1 font-semibold text-[#10231C]">
                        {selectedGrant.nonprofitName}
                      </dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#4A6158]">
                        <span>{truncateAddress(selectedGrant.nonprofitAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.nonprofitAddress)}
                          aria-label="Copy organization address"
                          className="text-[#6B8278] hover:text-[#0F3D2E] cursor-pointer"
                        >
                          {copiedValue === selectedGrant.nonprofitAddress ? (
                            <Check className="w-3.5 h-3.5 text-[#16523E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-[#4A6158]">Independent Verifier</dt>
                      <dd className="mt-1 font-semibold text-[#10231C]">
                        {selectedGrant.verifierName}
                      </dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#4A6158]">
                        <span>{truncateAddress(selectedGrant.verifierAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.verifierAddress)}
                          aria-label="Copy verifier address"
                          className="text-[#6B8278] hover:text-[#0F3D2E] cursor-pointer"
                        >
                          {copiedValue === selectedGrant.verifierAddress ? (
                            <Check className="w-3.5 h-3.5 text-[#16523E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-[#4A6158]">Settlement Token (Arbitrum Sepolia)</dt>
                      <dd className="mt-1 font-semibold text-[#10231C]">Official Testnet USDC</dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#4A6158]">
                        <a
                          href={arbiscanAddressUrl(selectedGrant.tokenAddress)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2"
                        >
                          {truncateAddress(selectedGrant.tokenAddress, 8, 6)}
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Milestone Tranches Schedule */}
                <div className="border-t border-[#DDE5E1] px-6 sm:px-8 py-6">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-5 border-b border-[#E6ECE9]">
                    <div>
                      <h2 className="text-xl font-bold text-[#0F3D2E]">
                        Milestone Tranches & Status Updates
                      </h2>
                      <p className="text-xs text-[#4A6158] mt-0.5">
                        {selectedGrant.fundingStatus === 'unfunded'
                          ? 'Proposed milestone schedule awaiting donor commitment.'
                          : 'Project Admin submits proof first, then the verifier approves and unlocks the tranche.'}
                      </p>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#4A6158]">
                      {selectedGrant.milestones.length} tranches
                    </div>
                  </div>

                  <div className="divide-y divide-[#E6ECE9]">
                    {selectedGrant.milestones.map((milestone) => {
                      const isBusy = busyMilestoneId === milestone.id;
                      const isFunded = selectedGrant.fundingStatus === 'funded';

                      return (
                        <div key={milestone.id} className="py-6 first:pt-5 last:pb-2">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span className="font-mono font-semibold text-[#0F3D2E]">
                                  {String(milestone.index + 1).padStart(2, '0')}.
                                </span>
                                {!isFunded ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#5A7066]">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Proposed · Awaiting Funding
                                  </span>
                                ) : milestone.status === 'released' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#16523E]">
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    {milestone.withdrawn
                                      ? 'Approved & Withdrawn'
                                      : 'Approved & Ready to Withdraw'}
                                  </span>
                                ) : milestone.status === 'proof_submitted' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#C8501B]">
                                    <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Proof Submitted · Under Verifier Review
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#5A7066]">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Escrowed · In Progress
                                  </span>
                                )}
                                {milestone.releasedAt && (
                                  <>
                                    <span className="text-[#C8D4CE]" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-[#4A6158]">
                                      Approved {formatDateShort(milestone.releasedAt)}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h3 className="text-base font-bold text-[#10231C]">
                                {milestone.title}
                              </h3>

                              <p className="text-sm text-[#4A6158] leading-relaxed max-w-prose">
                                {milestone.criteria}
                              </p>
                            </div>

                            <div className="sm:text-right shrink-0">
                              <div className="text-base font-bold font-mono tabular-nums text-[#0F3D2E]">
                                {formatUsdc(milestone.amountUsdc)}
                              </div>
                              <div className="text-xs text-[#4A6158] tabular-nums mt-0.5">
                                {Math.round(
                                  (milestone.amountUsdc / selectedGrant.totalAmountUsdc) * 100,
                                )}
                                % of grant
                              </div>
                            </div>
                          </div>

                          {/* Submitted Project Proof Update */}
                          {milestone.proof && (
                            <div className="mt-4 bg-[#F5F7F6] border border-[#DDE5E1] rounded-lg p-4 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A6158]">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F3D2E]">
                                  <FileText className="w-3.5 h-3.5 text-[#16523E]" aria-hidden="true" />
                                  Project Status Update & Proof
                                </span>
                                <span className="font-mono tabular-nums">
                                  {milestone.proof.blockNumber > 0
                                    ? `Block #${milestone.proof.blockNumber.toLocaleString()} · `
                                    : ''}
                                  {formatDateTime(milestone.proof.submittedAt)}
                                </span>
                              </div>

                              <p className="text-sm text-[#233830] leading-relaxed">
                                {milestone.proof.summary}
                              </p>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#4A6158] pt-1">
                                <span>
                                  <strong className="font-semibold text-[#10231C]">Outcome:</strong>{' '}
                                  {milestone.proof.outcomeMetric}
                                </span>
                                <span className="text-[#C8D4CE]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-mono text-[#4A6158]">
                                  IPFS: {milestone.proof.ipfsCid}
                                </span>
                                <span className="text-[#C8D4CE]" aria-hidden="true">
                                  ·
                                </span>
                                {milestone.proof.isPlaceholder ? (
                                  <span className="font-medium text-[#9A3412]">
                                    Placeholder proof (not on-chain)
                                  </span>
                                ) : milestone.proof.txHash ? (
                                  <a
                                    href={arbiscanTxUrl(milestone.proof.txHash)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2"
                                  >
                                    View Proof on Arbiscan {truncateAddress(milestone.proof.txHash, 6, 4)}
                                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                ) : (
                                  <span className="font-medium text-[#16523E]">
                                    Stored on Arbitrum Sepolia
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Release & Withdrawal Receipt */}
                          {milestone.status === 'released' && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#16523E]">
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
                                    className="font-semibold text-[#C8501B] hover:text-[#AB4215] underline underline-offset-4 cursor-pointer"
                                  >
                                    Go to Withdrawals
                                  </button>
                                )}
                                {milestone.releaseIsPlaceholder ? (
                                  <span className="text-[#9A3412] font-medium">
                                    Placeholder payout (not on-chain)
                                  </span>
                                ) : milestone.releaseTxHash ? (
                                  <a
                                    href={arbiscanTxUrl(milestone.releaseTxHash)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2 whitespace-nowrap"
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
                                    <span className="text-xs font-medium text-[#9A3412]">
                                      Switch MetaMask to Project Admin ({truncateAddress(selectedGrant.nonprofitAddress)}) to submit proof
                                    </span>
                                    <button
                                      type="button"
                                      onClick={wallet.connected ? onSwitchWallet : onConnectWallet}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D2E] bg-[#F2F7F4] border border-[#C9D6D0] hover:bg-[#E5EFEA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F3D2E] hover:bg-[#16523E] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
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
                                    <span className="text-xs font-medium text-[#9A3412]">
                                      Switch MetaMask to assigned Verifier ({truncateAddress(selectedGrant.verifierAddress)}) to approve
                                    </span>
                                    <button
                                      type="button"
                                      onClick={wallet.connected ? onSwitchWallet : onConnectWallet}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D2E] bg-[#F2F7F4] border border-[#C9D6D0] hover:bg-[#E5EFEA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                                    className="px-4 py-2 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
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
              <section className="bg-white border border-[#DDE5E1] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E6ECE9] flex items-center justify-between bg-[#F9FBFA]">
                  <h2 className="text-base font-bold text-[#0F3D2E]">
                    Grant Activity & Payment Trail
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#4A6158]">
                    {grantEvents.length} records
                  </span>
                </div>

                {grantEvents.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#4A6158]">
                    No local event logs recorded for this synced on-chain grant yet. Inspect full contract history on Arbiscan.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E6ECE9] text-xs font-semibold text-[#4A6158] bg-[#F5F7F6]">
                          <th className="py-2.5 px-5 font-semibold">Event</th>
                          <th className="py-2.5 px-4 font-semibold">Details</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Block</th>
                          <th className="py-2.5 px-5 font-semibold text-right">Verification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6ECE9] text-xs">
                        {grantEvents.map((ev) => (
                          <tr key={ev.id} className="hover:bg-[#F7FAF8] transition-colors">
                            <td className="py-3 px-5 whitespace-nowrap font-semibold">
                              {ev.type === 'TRANCHE_RELEASED' && (
                                <span className="text-[#16523E]">Tranche Approved</span>
                              )}
                              {ev.type === 'FUNDS_WITHDRAWN' && (
                                <span className="text-[#0F3D2E]">Funds Withdrawn</span>
                              )}
                              {ev.type === 'PROOF_SUBMITTED' && (
                                <span className="text-[#C8501B]">Proof Submitted</span>
                              )}
                              {ev.type === 'GRANT_FUNDED' && (
                                <span className="text-[#10231C]">Grant Funded</span>
                              )}
                              {ev.type === 'GRANT_PROPOSED' && (
                                <span className="text-[#4A6158]">Grant Proposed</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-[#4A6158] max-w-xs">
                              <div className="text-[#10231C]">{ev.summary}</div>
                              <div className="text-[#5A7066] mt-0.5">
                                {ev.actorName} · {formatDateShort(ev.timestamp)}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#10231C] whitespace-nowrap">
                              {ev.amountUsdc !== undefined ? formatUsdc(ev.amountUsdc) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#4A6158] whitespace-nowrap">
                              #{ev.blockNumber.toLocaleString()}
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              {ev.isPlaceholder ? (
                                <span className="text-[#9A3412] font-medium">
                                  Placeholder (simulated)
                                </span>
                              ) : (
                                <a
                                  href={arbiscanTxUrl(ev.txHash)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2"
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
