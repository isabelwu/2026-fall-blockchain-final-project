import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  FileText,
  Landmark,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { AccountRole, Grant, Milestone, OnChainEvent } from '../types/grant';
import {
  arbiscanAddressUrl,
  arbiscanTxUrl,
  formatDateShort,
  formatDateTime,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface GrantsViewProps {
  grants: Grant[];
  events: OnChainEvent[];
  selectedGrantId: string;
  onSelectGrant: (grantId: string) => void;
  activeRole: AccountRole;
  onSwitchRole: (role: AccountRole) => void;
  onOpenCreateGrant: () => void;
  onOpenSubmitProof: (grant: Grant, milestone: Milestone) => void;
  onApproveAndRelease: (grant: Grant, milestone: Milestone) => Promise<void>;
  onJumpToVerifications: () => void;
  onResetDemo: () => void;
  busyMilestoneId: string | null;
}

type StatusFilter = 'all' | 'active' | 'completed';

export function GrantsView({
  grants,
  events,
  selectedGrantId,
  onSelectGrant,
  activeRole,
  onSwitchRole,
  onOpenCreateGrant,
  onOpenSubmitProof,
  onApproveAndRelease,
  onJumpToVerifications,
  onResetDemo,
  busyMilestoneId,
}: GrantsViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const totalEscrowedAll = grants.reduce((sum, g) => sum + g.totalAmountUsdc, 0);
  const totalReleasedAll = grants.reduce((sum, g) => sum + g.releasedAmountUsdc, 0);
  const totalRemainingEscrow = totalEscrowedAll - totalReleasedAll;
  const awaitingVerificationCount = grants.reduce(
    (sum, g) => sum + g.milestones.filter((m) => m.status === 'proof_submitted').length,
    0,
  );
  const deployedPct =
    totalEscrowedAll > 0 ? Math.round((totalReleasedAll / totalEscrowedAll) * 100) : 0;

  const filteredGrants = grants.filter((grant) => {
    const isCompleted = grant.releasedAmountUsdc >= grant.totalAmountUsdc;
    if (filter === 'active' && isCompleted) return false;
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
    grants.find((g) => g.id === selectedGrantId) ??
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
      // Clipboard API unavailable in restricted iframe
    }
  };

  return (
    <div className="space-y-8">
      {/* Portfolio Summary Strip — single elevation, hairline divided */}
      <section
        aria-label="Grant Portfolio Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Grant Commitments</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatUsdc(totalEscrowedAll)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Across {grants.length} {grants.length === 1 ? 'grant' : 'grants'} on Arbitrum Sepolia
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Verified & Disbursed</div>
          <div className="mt-2 text-2xl font-semibold text-emerald-900 font-mono tabular-nums">
            {formatUsdc(totalReleasedAll)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {deployedPct}% of escrowed capital released
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Held in Smart Contract Escrow</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatUsdc(totalRemainingEscrow)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Locked in official testnet USDC
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Proofs Awaiting Verification</div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold text-amber-800 font-mono tabular-nums">
                {awaitingVerificationCount}
              </span>
              {awaitingVerificationCount > 0 && (
                <button
                  type="button"
                  onClick={onJumpToVerifications}
                  className="text-xs font-medium text-emerald-900 hover:text-emerald-700 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open queue
                </button>
              )}
            </div>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Approve & release unlocks tranche immediately
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div
            role="tablist"
            aria-label="Filter grants by completion status"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
          >
            {(
              [
                { key: 'all', label: 'All Grants' },
                { key: 'active', label: 'Active Escrow' },
                { key: 'completed', label: 'Fully Disbursed' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={filter === item.key}
                onClick={() => setFilter(item.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === item.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search grant, nonprofit, or region..."
              aria-label="Search grants"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 w-64 sm:w-72 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset demo data
        </button>
      </div>

      {/* Master-Detail Grant Ledger */}
      {filteredGrants.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <h3 className="font-serif text-xl font-medium text-slate-900">
            No matching grants found
          </h3>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
            Clear your search filter or create a new milestone-based philanthropic grant in Arbitrum Sepolia USDC.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
            {activeRole === 'philanthropist' && (
              <button
                type="button"
                onClick={onOpenCreateGrant}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                Create New Grant
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Grant Registry List */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-700">Grant Registry</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {filteredGrants.length} listed
              </span>
            </div>

            {filteredGrants.map((grant) => {
              const isSelected = selectedGrant?.id === grant.id;
              const pct =
                grant.totalAmountUsdc > 0
                  ? Math.round((grant.releasedAmountUsdc / grant.totalAmountUsdc) * 100)
                  : 0;
              const pendingReviews = grant.milestones.filter(
                (m) => m.status === 'proof_submitted',
              ).length;
              const releasedCount = grant.milestones.filter(
                (m) => m.status === 'released',
              ).length;

              return (
                <button
                  key={grant.id}
                  type="button"
                  onClick={() => onSelectGrant(grant.id)}
                  className={`w-full text-left p-5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-800 ${
                    isSelected ? 'bg-slate-50' : 'bg-white hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">Grant #{grant.onChainGrantId}</span>
                    <span className="truncate">{grant.sector}</span>
                  </div>

                  <h3
                    className={`mt-1.5 font-serif text-lg leading-snug ${
                      isSelected ? 'text-emerald-950 font-medium' : 'text-slate-900 font-normal'
                    }`}
                  >
                    {grant.title}
                  </h3>

                  <div className="mt-1 text-xs text-slate-500">
                    {grant.nonprofitName} · {grant.region}
                  </div>

                  {/* Progress Track */}
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between text-xs font-mono tabular-nums">
                      <span className="font-medium text-slate-900">
                        {formatUsdc(grant.releasedAmountUsdc)}
                      </span>
                      <span className="text-slate-500">of {formatUsdc(grant.totalAmountUsdc)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-800 rounded-full transition-transform duration-300 origin-left"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-slate-500 tabular-nums">
                        {releasedCount}/{grant.milestones.length} milestones released
                      </span>
                      {pendingReviews > 0 ? (
                        <span className="font-medium text-amber-800">
                          {pendingReviews} proof awaiting review
                        </span>
                      ) : pct === 100 ? (
                        <span className="font-medium text-emerald-800">Completed</span>
                      ) : (
                        <span className="text-slate-500">In progress</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Right Column: Selected Grant Dossier */}
          {selectedGrant && (
            <div className="lg:col-span-8 space-y-8">
              <article className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {/* Editorial Cover Image */}
                <div className="aspect-[16/7] w-full bg-slate-100 relative overflow-hidden border-b border-slate-200">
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
                    <div className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-50 to-emerald-50/40 flex flex-col items-center justify-center p-6 text-center">
                      <Landmark className="w-8 h-8 text-slate-400 mb-2" aria-hidden="true" />
                      <div className="font-serif text-lg text-slate-700">{selectedGrant.title}</div>
                      <div className="text-xs text-slate-500 mt-1">
                        {selectedGrant.region} · {selectedGrant.sector}
                      </div>
                    </div>
                  )}
                </div>

                {/* Grant Header & Provenance Metadata */}
                <div className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono text-slate-700">
                      Grant #{selectedGrant.onChainGrantId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedGrant.region}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedGrant.sector}</span>
                    <span aria-hidden="true">·</span>
                    <span>Funded {formatDateShort(selectedGrant.createdAt)}</span>
                  </div>

                  <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-medium text-slate-900 tracking-tight">
                    {selectedGrant.title}
                  </h1>

                  <p className="mt-3 text-[15px] leading-relaxed text-slate-600 max-w-prose">
                    {selectedGrant.summary}
                  </p>

                  {/* Capital Progress Summary */}
                  <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div>
                      <div className="text-xs text-slate-500">Total Escrowed</div>
                      <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                        {formatUsdc(selectedGrant.totalAmountUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Disbursed to Nonprofit</div>
                      <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-emerald-900">
                        {formatUsdc(selectedGrant.releasedAmountUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Remaining in Escrow</div>
                      <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                        {formatUsdc(
                          selectedGrant.totalAmountUsdc - selectedGrant.releasedAmountUsdc,
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Counterparties & On-Chain Settlement Definition List */}
                  <dl className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
                    <div className="flex flex-col">
                      <dt className="text-xs text-slate-500">Philanthropist / Donor</dt>
                      <dd className="mt-1 font-medium text-slate-900">{selectedGrant.donorName}</dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500">
                        <span>{truncateAddress(selectedGrant.donorAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.donorAddress)}
                          aria-label="Copy donor address"
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {copiedValue === selectedGrant.donorAddress ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-slate-500">Nonprofit Recipient</dt>
                      <dd className="mt-1 font-medium text-slate-900">
                        {selectedGrant.nonprofitName}
                      </dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500">
                        <span>{truncateAddress(selectedGrant.nonprofitAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.nonprofitAddress)}
                          aria-label="Copy nonprofit address"
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {copiedValue === selectedGrant.nonprofitAddress ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-slate-500">Independent Verifier</dt>
                      <dd className="mt-1 font-medium text-slate-900">
                        {selectedGrant.verifierName}
                      </dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500">
                        <span>{truncateAddress(selectedGrant.verifierAddress, 8, 6)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedGrant.verifierAddress)}
                          aria-label="Copy verifier address"
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {copiedValue === selectedGrant.verifierAddress ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="flex flex-col">
                      <dt className="text-xs text-slate-500">Settlement Token (Arbitrum Sepolia)</dt>
                      <dd className="mt-1 font-medium text-slate-900">Official Testnet USDC</dd>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500">
                        <a
                          href={arbiscanAddressUrl(selectedGrant.tokenAddress)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-emerald-900 underline underline-offset-2"
                        >
                          {truncateAddress(selectedGrant.tokenAddress, 8, 6)}
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Milestone Tranches Schedule */}
                <div className="border-t border-slate-200 px-6 sm:px-8 py-6">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-5 border-b border-slate-200">
                    <div>
                      <h2 className="font-serif text-xl font-medium text-slate-900">
                        Milestone Tranches
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nonprofit submits proof first, then the assigned verifier executes approve and release.
                      </p>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-500">
                      {selectedGrant.milestones.length} tranches
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200">
                    {selectedGrant.milestones.map((milestone) => {
                      const isBusy = busyMilestoneId === milestone.id;
                      return (
                        <div key={milestone.id} className="py-6 first:pt-5 last:pb-2">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span className="font-mono font-medium text-slate-500">
                                  {String(milestone.index + 1).padStart(2, '0')}.
                                </span>
                                {milestone.status === 'released' && (
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Approved & Released
                                  </span>
                                )}
                                {milestone.status === 'proof_submitted' && (
                                  <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                                    <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Proof Submitted · Awaiting Verifier
                                  </span>
                                )}
                                {milestone.status === 'pending' && (
                                  <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Escrowed · Pending Nonprofit Proof
                                  </span>
                                )}
                                {milestone.releasedAt && (
                                  <>
                                    <span className="text-slate-300" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-slate-500">
                                      Paid {formatDateShort(milestone.releasedAt)}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h3 className="text-base font-semibold text-slate-900">
                                {milestone.title}
                              </h3>

                              <p className="text-sm text-slate-600 leading-relaxed max-w-prose">
                                {milestone.criteria}
                              </p>
                            </div>

                            <div className="sm:text-right shrink-0">
                              <div className="text-base font-semibold font-mono tabular-nums text-slate-900">
                                {formatUsdc(milestone.amountUsdc)}
                              </div>
                              <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                                {Math.round(
                                  (milestone.amountUsdc / selectedGrant.totalAmountUsdc) * 100,
                                )}
                                % of grant
                              </div>
                            </div>
                          </div>

                          {/* Submitted Proof Evidence Block (flat hairline inset, no nested shadows) */}
                          {milestone.proof && (
                            <div className="mt-4 bg-slate-50 border border-slate-200 rounded-md p-4 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                                  <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                  Nonprofit Proof Submission
                                </span>
                                <span className="font-mono tabular-nums">
                                  Block #{milestone.proof.blockNumber.toLocaleString()} ·{' '}
                                  {formatDateTime(milestone.proof.submittedAt)}
                                </span>
                              </div>

                              <p className="text-sm text-slate-700 leading-relaxed">
                                {milestone.proof.summary}
                              </p>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1">
                                <span>
                                  <strong className="font-medium text-slate-800">Verified outcome:</strong>{' '}
                                  {milestone.proof.outcomeMetric}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-mono text-slate-500">
                                  IPFS: {milestone.proof.ipfsCid}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <a
                                  href={arbiscanTxUrl(milestone.proof.txHash)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-emerald-900 hover:underline underline-offset-2"
                                >
                                  Proof Tx {truncateAddress(milestone.proof.txHash, 6, 4)}
                                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                </a>
                              </div>
                            </div>
                          )}

                          {/* Release Settlement Receipt */}
                          {milestone.status === 'released' && milestone.releaseTxHash && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                              <span>
                                Approved by verifier{' '}
                                <span className="font-mono">
                                  {truncateAddress(milestone.approvedBy ?? selectedGrant.verifierAddress)}
                                </span>{' '}
                                — {formatUsdc(milestone.amountUsdc)} transferred to nonprofit wallet
                              </span>
                              <a
                                href={arbiscanTxUrl(milestone.releaseTxHash)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono font-medium hover:underline underline-offset-2 whitespace-nowrap shrink-0"
                              >
                                Payout Tx {truncateAddress(milestone.releaseTxHash, 6, 4)}
                                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                              </a>
                            </div>
                          )}

                          {/* Role-Contextual Action Row */}
                          {milestone.status === 'pending' && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                              {activeRole === 'nonprofit' ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenSubmitProof(selectedGrant, milestone)}
                                  disabled={isBusy}
                                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Submit Milestone Proof
                                </button>
                              ) : (
                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                  <span>
                                    Waiting for {selectedGrant.nonprofitName} to submit milestone evidence.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onSwitchRole('nonprofit')}
                                    className="font-medium text-slate-800 hover:text-emerald-900 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Switch to Nonprofit Admin
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {milestone.status === 'proof_submitted' && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                              {activeRole === 'verifier' ? (
                                <button
                                  type="button"
                                  onClick={() => onApproveAndRelease(selectedGrant, milestone)}
                                  disabled={isBusy}
                                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isBusy
                                    ? 'Executing Approve & Release...'
                                    : `Approve & Release ${formatUsdc(milestone.amountUsdc)}`}
                                </button>
                              ) : (
                                <div className="flex flex-wrap items-center gap-3 text-xs text-amber-900">
                                  <span>
                                    Proof submitted on-chain. Pending independent verifier approval.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onSwitchRole('verifier')}
                                    className="font-medium text-emerald-900 hover:text-emerald-700 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Switch to Verifier to approve
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>

              {/* Grant-Specific On-Chain Payment History */}
              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-serif text-lg font-medium text-slate-900">
                    Grant Payment & Audit History
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {grantEvents.length} on-chain records
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="py-2.5 px-5 font-medium">Event</th>
                        <th className="py-2.5 px-4 font-medium">Details</th>
                        <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                        <th className="py-2.5 px-4 font-medium text-right">Block</th>
                        <th className="py-2.5 px-5 font-medium text-right">Transaction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {grantEvents.map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-5 whitespace-nowrap font-medium">
                            {ev.type === 'TRANCHE_RELEASED' && (
                              <span className="text-emerald-800">Tranche Released</span>
                            )}
                            {ev.type === 'PROOF_SUBMITTED' && (
                              <span className="text-amber-800">Proof Submitted</span>
                            )}
                            {ev.type === 'GRANT_FUNDED' && (
                              <span className="text-slate-900">Grant Funded</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs">
                            <div className="text-slate-900">{ev.summary}</div>
                            <div className="text-slate-500 mt-0.5">
                              {ev.actorName} · {formatDateShort(ev.timestamp)}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {ev.amountUsdc !== undefined ? formatUsdc(ev.amountUsdc) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            #{ev.blockNumber.toLocaleString()}
                          </td>
                          <td className="py-3 px-5 text-right font-mono whitespace-nowrap">
                            <a
                              href={arbiscanTxUrl(ev.txHash)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-900 hover:underline underline-offset-2"
                            >
                              {truncateAddress(ev.txHash, 6, 4)}
                              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
