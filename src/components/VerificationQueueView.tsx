import { ArrowUpRight, CheckCircle2, FileCheck2, ShieldCheck } from 'lucide-react';
import type { AccountRole, Grant, Milestone } from '../types/grant';
import {
  arbiscanTxUrl,
  formatDateTime,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface VerificationQueueViewProps {
  grants: Grant[];
  activeRole: AccountRole;
  onSwitchRole: (role: AccountRole) => void;
  onApproveAndRelease: (grant: Grant, milestone: Milestone) => Promise<void>;
  onSelectGrantAndView: (grantId: string) => void;
  busyMilestoneId: string | null;
}

export function VerificationQueueView({
  grants,
  activeRole,
  onSwitchRole,
  onApproveAndRelease,
  onSelectGrantAndView,
  busyMilestoneId,
}: VerificationQueueViewProps) {
  const pendingItems: Array<{ grant: Grant; milestone: Milestone }> = [];
  const recentlyReleased: Array<{ grant: Grant; milestone: Milestone }> = [];

  for (const grant of grants) {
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
      {/* Header Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-serif text-3xl font-medium text-slate-900">
            Verification Queue
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl">
            Independent verifiers review submitted nonprofit deliverables and execute on-chain{' '}
            <span className="font-mono text-xs text-slate-800">approveAndRelease()</span>{' '}
            to disburse escrowed USDC tranches directly to the recipient wallet.
          </p>
        </div>
        <div className="text-left md:text-right">
          <div className="text-xs text-slate-500">Pending Release Volume</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-800">
            {formatUsdc(pendingUsdcTotal)}
          </div>
        </div>
      </div>

      {/* Role Notice if not currently Verifier */}
      {activeRole !== 'verifier' && pendingItems.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-900 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Viewing queue in read-only mode
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Only the assigned verifier address can call approve and release on the escrow contract. Switch to the Verifier demo account to execute tranche payouts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSwitchRole('verifier')}
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Switch to Verifier Account
          </button>
        </div>
      )}

      {/* Awaiting Approval List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Submitted Proofs Awaiting Approval ({pendingItems.length})
          </h2>
        </div>

        {pendingItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
            <FileCheck2 className="w-8 h-8 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <h3 className="font-serif text-xl font-medium text-slate-900">
              All submitted proofs have been cleared
            </h3>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              Switch to the Nonprofit Admin account and submit proof for any pending grant milestone to test the verification and USDC disbursement flow.
            </p>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => onSwitchRole('nonprofit')}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Switch to Nonprofit Admin
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingItems.map(({ grant, milestone }) => {
              const isBusy = busyMilestoneId === milestone.id;
              return (
                <article
                  key={milestone.id}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono text-slate-700">
                          Grant #{grant.onChainGrantId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onSelectGrantAndView(grant.id)}
                          className="font-medium text-slate-800 hover:text-emerald-900 underline underline-offset-2 cursor-pointer"
                        >
                          {grant.title}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>Milestone {milestone.index + 1}</span>
                      </div>
                      <h3 className="font-serif text-xl font-medium text-slate-900">
                        {milestone.title}
                      </h3>
                      <p className="text-sm text-slate-600 max-w-2xl">{milestone.criteria}</p>
                    </div>

                    <div className="lg:text-right shrink-0">
                      <div className="text-xs text-slate-500">Tranche to Release</div>
                      <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900">
                        {formatUsdc(milestone.amountUsdc)}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        To {grant.nonprofitName} ({truncateAddress(grant.nonprofitAddress)})
                      </div>
                    </div>
                  </div>

                  {milestone.proof && (
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-800">
                          Evidence Package Submitted by {grant.nonprofitName}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatDateTime(milestone.proof.submittedAt)} · Block #
                          {milestone.proof.blockNumber.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {milestone.proof.summary}
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                        <span>
                          <strong className="font-medium text-slate-800">Outcome:</strong>{' '}
                          {milestone.proof.outcomeMetric}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-slate-500">
                          IPFS CID: {milestone.proof.ipfsCid}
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

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200">
                    <div className="text-xs text-slate-500">
                      Assigned verifier:{' '}
                      <span className="font-medium text-slate-700">{grant.verifierName}</span>{' '}
                      <span className="font-mono">({truncateAddress(grant.verifierAddress)})</span>
                    </div>

                    {activeRole === 'verifier' ? (
                      <button
                        type="button"
                        onClick={() => onApproveAndRelease(grant, milestone)}
                        disabled={isBusy}
                        className="px-4 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isBusy
                          ? 'Releasing USDC Tranche...'
                          : `Approve & Release ${formatUsdc(milestone.amountUsdc)}`}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Requires Verifier role to approve
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Approved & Released */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-serif text-lg font-medium text-slate-900">
            Completed Verifications & Disbursements
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {recentlyReleased.length} released
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-2.5 px-5 font-medium">Grant & Milestone</th>
                <th className="py-2.5 px-4 font-medium">Outcome Recorded</th>
                <th className="py-2.5 px-4 font-medium text-right">Released USDC</th>
                <th className="py-2.5 px-5 font-medium text-right">Settlement Tx</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {recentlyReleased.map(({ grant, milestone }) => (
                <tr key={milestone.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-5">
                    <div className="font-medium text-slate-900">{milestone.title}</div>
                    <div className="text-slate-500 mt-0.5">
                      {grant.title} · Milestone {milestone.index + 1}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {milestone.proof?.outcomeMetric ?? 'Verified'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {formatUsdc(milestone.amountUsdc)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono whitespace-nowrap">
                    {milestone.releaseTxHash ? (
                      <a
                        href={arbiscanTxUrl(milestone.releaseTxHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-900 hover:underline underline-offset-2"
                      >
                        {truncateAddress(milestone.releaseTxHash, 6, 4)}
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
