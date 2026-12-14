import { ArrowRightLeft, ArrowUpRight, CheckCircle2, FileCheck2, Wallet } from 'lucide-react';
import type { Grant, Milestone, WalletConnectionState } from '../types/grant';
import {
  arbiscanTxUrl,
  formatDateTime,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface VerificationQueueViewProps {
  grants: Grant[];
  isLiveMode: boolean;
  wallet: WalletConnectionState;
  onConnectWallet: () => Promise<void>;
  onSwitchWallet: () => Promise<void>;
  onApproveAndRelease: (grant: Grant, milestone: Milestone) => Promise<void>;
  onSelectGrantAndView: (grantId: string) => void;
  busyMilestoneId: string | null;
}

export function VerificationQueueView({
  grants,
  isLiveMode,
  wallet,
  onConnectWallet,
  onSwitchWallet,
  onApproveAndRelease,
  onSelectGrantAndView,
  busyMilestoneId,
}: VerificationQueueViewProps) {
  const pendingItems: Array<{ grant: Grant; milestone: Milestone }> = [];
  const recentlyReleased: Array<{ grant: Grant; milestone: Milestone }> = [];

  for (const grant of grants) {
    if (grant.fundingStatus !== 'funded') continue;
    for (const milestone of grant.milestones) {
      if (milestone.status === 'proof_submitted') {
        pendingItems.push({ grant, milestone });
      } else if (milestone.status === 'released') {
        recentlyReleased.push({ grant, milestone });
      }
    }
  }

  recentlyReleased.sort((a, b) => {
    const tA = a.milestone.releasedAt ? new Date(a.milestone.releasedAt).getTime() : 0;
    const tB = b.milestone.releasedAt ? new Date(b.milestone.releasedAt).getTime() : 0;
    return tB - tA;
  });

  const pendingUsdcTotal = pendingItems.reduce(
    (sum, item) => sum + item.milestone.amountUsdc,
    0,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#D6E3EC]">
        <div>
          <h1 className="text-3xl font-bold text-[#072B47]">
            Verification Queue
          </h1>
          <p className="mt-2 text-sm text-[#476278] max-w-2xl">
            Inspect submitted project deliverables and execute{' '}
            <span className="font-mono text-xs text-[#072B47]">approveAndRelease()</span>{' '}
            {isLiveMode
              ? 'from the assigned Verifier MetaMask wallet to unlock escrowed USDC on Arbitrum Sepolia.'
              : 'in Demo Sandbox to simulate tranche release.'}
          </p>
        </div>
        <div className="text-left md:text-right">
          <div className="text-xs text-[#476278]">Pending Approval Volume</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#07825E]">
            {formatUsdc(pendingUsdcTotal)}
          </div>
        </div>
      </div>

      {/* Awaiting Approval List */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold text-[#072B47]">
          Submitted Proofs Awaiting Approval ({pendingItems.length})
        </h2>

        {pendingItems.length === 0 ? (
          <div className="bg-white border border-[#D6E3EC] rounded-xl p-12 text-center">
            <FileCheck2 className="w-8 h-8 text-[#567188] mx-auto mb-3" aria-hidden="true" />
            <h3 className="text-xl font-bold text-[#072B47]">
              Verification queue is clear
            </h3>
            <p className="mt-2 text-sm text-[#476278] max-w-md mx-auto">
              {isLiveMode
                ? 'Once a Project Admin submits milestone completion proof on a funded Arbitrum Sepolia grant, it will appear here for on-chain approval.'
                : 'All submitted project milestone proofs have been reviewed and unlocked. New submissions from Project Admins will appear here automatically.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingItems.map(({ grant, milestone }) => {
              const isBusy = busyMilestoneId === milestone.id;
              const isVerifierWalletMatch =
                !isLiveMode ||
                (wallet.connected &&
                  wallet.address?.toLowerCase() === grant.verifierAddress.toLowerCase());

              return (
                <article
                  key={milestone.id}
                  className="bg-white border border-[#D6E3EC] rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#476278]">
                        <span className="font-mono font-semibold text-[#072B47]">
                          Grant #{grant.onChainGrantId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onSelectGrantAndView(grant.id)}
                          className="font-semibold text-[#0B2239] hover:text-[#07825E] underline underline-offset-2 cursor-pointer"
                        >
                          {grant.title}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>Milestone {milestone.index + 1}</span>
                        <span aria-hidden="true">·</span>
                        {grant.isPlaceholder ? (
                          <span className="font-semibold text-[#B45309]">
                            Placeholder Demo · Not on Arbitrum Sepolia
                          </span>
                        ) : (
                          <span className="font-semibold text-[#065F73]">
                            Live on Arbitrum Sepolia
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl font-bold text-[#072B47]">
                        {milestone.title}
                      </h3>
                      <p className="text-sm text-[#476278] max-w-2xl">{milestone.criteria}</p>
                    </div>

                    <div className="lg:text-right shrink-0">
                      <div className="text-xs text-[#476278]">Tranche to Unlock</div>
                      <div className="mt-0.5 text-xl font-bold font-mono tabular-nums text-[#072B47]">
                        {formatUsdc(milestone.amountUsdc)}
                      </div>
                      <div className="mt-0.5 text-xs text-[#476278]">
                        For {grant.nonprofitName} ({truncateAddress(grant.nonprofitAddress)})
                      </div>
                    </div>
                  </div>

                  {milestone.proof && (
                    <div className="bg-[#F4F8FA] border border-[#D6E3EC] rounded-lg p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#476278]">
                        <span className="font-semibold text-[#072B47]">
                          Evidence Package Submitted by {grant.nonprofitName}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatDateTime(milestone.proof.submittedAt)}
                          {milestone.proof.blockNumber > 0
                            ? ` · Block #${milestone.proof.blockNumber.toLocaleString()}`
                            : ''}
                        </span>
                      </div>
                      <p className="text-sm text-[#1E3A52] leading-relaxed">
                        {milestone.proof.summary}
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#476278]">
                        <span>
                          <strong className="font-semibold text-[#0B2239]">Outcome:</strong>{' '}
                          {milestone.proof.outcomeMetric}
                        </span>
                        <span className="text-[#C2D3DF]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[#567188]">
                          IPFS CID: {milestone.proof.ipfsCid}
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
                            Proof on Arbiscan {truncateAddress(milestone.proof.txHash, 6, 4)}
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#E3EDF4]">
                    <div className="text-xs text-[#476278]">
                      Assigned verifier:{' '}
                      <span className="font-semibold text-[#0B2239]">{grant.verifierName}</span>{' '}
                      <span className="font-mono">({truncateAddress(grant.verifierAddress)})</span>
                    </div>

                    {isLiveMode && !wallet.connected ? (
                      <button
                        type="button"
                        onClick={onConnectWallet}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                        Connect Verifier Wallet
                      </button>
                    ) : isLiveMode && !isVerifierWalletMatch ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs font-medium text-[#B45309]">
                          Connected wallet ({truncateAddress(wallet.address ?? '')}) is not assigned verifier
                        </span>
                        <button
                          type="button"
                          onClick={onSwitchWallet}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#072B47] bg-[#EFF6FA] border border-[#C0D3E0] hover:bg-[#DCEBF3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          Switch to {truncateAddress(grant.verifierAddress)}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApproveAndRelease(grant, milestone)}
                        disabled={isBusy}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isBusy
                          ? 'Releasing USDC Tranche...'
                          : `Approve & Release ${formatUsdc(milestone.amountUsdc)}`}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Approved & Released */}
      <section className="bg-white border border-[#D6E3EC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E3EDF4] flex items-center justify-between bg-[#F8FBFC]">
          <h2 className="text-base font-bold text-[#072B47]">
            Completed Verifications
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#476278]">
            {recentlyReleased.length} approved
          </span>
        </div>

        {recentlyReleased.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#476278]">
            No approved milestones recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3EDF4] text-xs font-semibold text-[#476278] bg-[#F4F8FA]">
                  <th className="py-2.5 px-5 font-semibold">Grant & Milestone</th>
                  <th className="py-2.5 px-4 font-semibold">Outcome Recorded</th>
                  <th className="py-2.5 px-4 font-semibold">Payout Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Unlocked USDC</th>
                  <th className="py-2.5 px-5 font-semibold text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EDF4] text-xs">
                {recentlyReleased.map(({ grant, milestone }) => (
                  <tr key={milestone.id} className="hover:bg-[#F3F8FB] transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-[#0B2239]">{milestone.title}</div>
                      <div className="text-[#476278] mt-0.5">
                        {grant.title} · Milestone {milestone.index + 1}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#476278]">
                      <span className="inline-flex items-center gap-1.5 text-[#065F73] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {milestone.proof?.outcomeMetric ?? 'Verified'}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[#476278]">
                      {milestone.withdrawn ? 'Withdrawn by project' : 'Ready for withdrawal'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#072B47] whitespace-nowrap">
                      {formatUsdc(milestone.amountUsdc)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      {milestone.releaseIsPlaceholder || grant.isPlaceholder ? (
                        <span className="text-[#B45309] font-medium">
                          Placeholder (simulated)
                        </span>
                      ) : milestone.releaseTxHash ? (
                        <a
                          href={arbiscanTxUrl(milestone.releaseTxHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-2"
                        >
                          Arbiscan {truncateAddress(milestone.releaseTxHash, 6, 4)}
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[#065F73] font-medium">Approved on-chain</span>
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
  );
}
