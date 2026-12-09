import { ArrowRightLeft, ArrowUpRight, CheckCircle2, Wallet } from 'lucide-react';
import type { Grant, Milestone, WalletConnectionState } from '../types/grant';
import {
  arbiscanTxUrl,
  formatDateTime,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface ProjectWithdrawalsViewProps {
  grants: Grant[];
  wallet: WalletConnectionState;
  isLiveMode: boolean;
  fallbackWalletAddress: string;
  onConnectWallet: () => Promise<void>;
  onSwitchWallet: () => Promise<void>;
  onWithdrawGrantFunds: (grant: Grant, destinationAddress: string) => Promise<void>;
  busyGrantId: string | null;
}

export function ProjectWithdrawalsView({
  grants,
  wallet,
  isLiveMode,
  fallbackWalletAddress,
  onConnectWallet,
  onSwitchWallet,
  onWithdrawGrantFunds,
  busyGrantId,
}: ProjectWithdrawalsViewProps) {
  const fundedGrants = grants.filter((g) => g.fundingStatus === 'funded');

  const withdrawableByGrant = fundedGrants
    .map((grant) => {
      const claimableMilestones = grant.milestones.filter(
        (m) => m.status === 'released' && !m.withdrawn,
      );
      const claimableAmount = claimableMilestones.reduce((sum, m) => sum + m.amountUsdc, 0);
      return { grant, claimableMilestones, claimableAmount };
    })
    .filter((entry) => entry.claimableAmount > 0);

  const withdrawnMilestones: Array<{ grant: Grant; milestone: Milestone }> = [];
  for (const grant of fundedGrants) {
    for (const milestone of grant.milestones) {
      if (milestone.status === 'released' && milestone.withdrawn) {
        withdrawnMilestones.push({ grant, milestone });
      }
    }
  }
  withdrawnMilestones.sort((a, b) => {
    const tA = a.milestone.withdrawnAt ? new Date(a.milestone.withdrawnAt).getTime() : 0;
    const tB = b.milestone.withdrawnAt ? new Date(b.milestone.withdrawnAt).getTime() : 0;
    return tB - tA;
  });

  const totalAvailableToWithdraw = withdrawableByGrant.reduce(
    (sum, item) => sum + item.claimableAmount,
    0,
  );
  const totalWithdrawn = fundedGrants.reduce((sum, g) => sum + g.withdrawnAmountUsdc, 0);
  const totalRemainingEscrow = fundedGrants.reduce(
    (sum, g) => sum + (g.totalAmountUsdc - g.releasedAmountUsdc),
    0,
  );

  const destinationAddress = isLiveMode
    ? wallet.connected && wallet.address
      ? wallet.address
      : null
    : fallbackWalletAddress;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#DDE5E1]">
        <div>
          <h1 className="text-3xl font-bold text-[#0F3D2E]">
            Treasury & Withdrawals
          </h1>
          <p className="mt-2 text-sm text-[#4A6158] max-w-2xl">
            {isLiveMode
              ? 'Connect your Project Admin Arbitrum Sepolia MetaMask wallet to withdraw verifier-approved USDC tranches directly from the escrow contract.'
              : 'Simulated Demo Sandbox payout screen. Switch to Live Testnet in the top bar to execute real USDC withdrawals to MetaMask.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          {wallet.connected && wallet.address ? (
            <button
              type="button"
              onClick={onSwitchWallet}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F3D2E] hover:bg-[#16523E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Switch Account ({truncateAddress(wallet.address)})
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectWallet}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              Connect Project Admin Wallet
            </button>
          )}
        </div>
      </div>

      {/* Forest Green Treasury Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-[#0F3D2E] text-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/15">
        <div className="p-6">
          <div className="text-xs font-medium text-[#B8D2C6]">Available to Withdraw</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#9BE2C0]">
            {formatUsdc(totalAvailableToWithdraw)}
          </div>
          <div className="mt-1 text-xs text-[#9ABBAE]">
            Approved by verifier & unlocked in escrow
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#B8D2C6]">Total Withdrawn to Wallet</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatUsdc(totalWithdrawn)}
          </div>
          <div className="mt-1 text-xs text-[#9ABBAE]">
            Settled in official Arbitrum Sepolia USDC
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#B8D2C6]">Locked in Future Milestones</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatUsdc(totalRemainingEscrow)}
          </div>
          <div className="mt-1 text-xs text-[#9ABBAE]">
            Unlocks upon proof submission & approval
          </div>
        </div>
      </section>

      {/* Payout Wallet Status Tile */}
      <section className="bg-white border border-[#DDE5E1] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-[#0F3D2E]">
            Active Withdrawal Destination
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A6158]">
            {destinationAddress ? (
              <>
                <span className="font-mono font-semibold text-[#10231C]">
                  {destinationAddress}
                </span>
                <span className="text-[#C8D4CE]" aria-hidden="true">
                  ·
                </span>
                <span>
                  {isLiveMode
                    ? wallet.isArbitrumSepolia
                      ? `Connected via MetaMask (${wallet.usdcBalance ?? '0.00'} USDC currently in wallet)`
                      : 'Switch MetaMask to Arbitrum Sepolia (Chain ID 421614) for live withdrawals'
                    : 'Placeholder Demo Sandbox address (not on Arbitrum Sepolia)'}
                </span>
              </>
            ) : (
              <span className="text-[#9A3412] font-medium">
                No MetaMask wallet connected. Connect your Project Admin wallet to inspect and withdraw live approved tranches.
              </span>
            )}
          </div>
        </div>
        {isLiveMode && (
          <button
            type="button"
            onClick={wallet.connected ? onSwitchWallet : onConnectWallet}
            className="px-4 py-2 text-xs font-semibold text-[#0F3D2E] bg-white border border-[#C9D6D0] rounded-lg hover:bg-[#F2F7F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {wallet.connected ? 'Switch MetaMask Account' : 'Connect MetaMask'}
          </button>
        )}
      </section>

      {/* Ready to Withdraw */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold text-[#0F3D2E]">
          Approved Tranches Ready for Withdrawal ({withdrawableByGrant.length})
        </h2>

        {withdrawableByGrant.length === 0 ? (
          <div className="bg-white border border-[#DDE5E1] rounded-xl p-10 text-center">
            <CheckCircle2 className="w-7 h-7 text-[#5A7066] mx-auto mb-2.5" aria-hidden="true" />
            <h3 className="text-lg font-bold text-[#0F3D2E]">
              No pending withdrawals
            </h3>
            <p className="mt-1.5 text-sm text-[#4A6158] max-w-md mx-auto">
              {isLiveMode && !wallet.connected
                ? 'Connect your Project Admin MetaMask wallet to check for unlocked on-chain USDC tranches.'
                : 'Once a verifier approves your submitted milestone proof, the unlocked USDC tranche will appear here for immediate withdrawal.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {withdrawableByGrant.map(({ grant, claimableMilestones, claimableAmount }) => {
              const isBusy = busyGrantId === grant.id;
              const wrongWallet =
                isLiveMode &&
                (!wallet.connected ||
                  wallet.address?.toLowerCase() !== grant.nonprofitAddress.toLowerCase());

              return (
                <article
                  key={grant.id}
                  className="bg-white border border-[#DDE5E1] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A6158]">
                      <span className="font-mono font-semibold text-[#0F3D2E]">
                        Grant #{grant.onChainGrantId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{grant.region}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#16523E] font-semibold">
                        {claimableMilestones.length}{' '}
                        {claimableMilestones.length === 1
                          ? 'tranche unlocked'
                          : 'tranches unlocked'}
                      </span>
                      <span aria-hidden="true">·</span>
                      {grant.isPlaceholder ? (
                        <span className="font-semibold text-[#9A3412]">
                          Placeholder Demo · Not on Arbitrum Sepolia
                        </span>
                      ) : (
                        <span className="font-semibold text-[#16523E]">
                          Live Arbitrum Sepolia
                        </span>
                      )}
                    </div>

                    <h3 className="text-xl font-bold text-[#0F3D2E]">
                      {grant.title}
                    </h3>

                    <ul className="space-y-1 text-xs text-[#4A6158] pt-1">
                      {claimableMilestones.map((m) => (
                        <li key={m.id} className="flex items-center gap-2">
                          <span className="font-mono text-[#5A7066]">
                            Milestone {m.index + 1}:
                          </span>
                          <span className="text-[#10231C] font-medium">{m.title}</span>
                          <span className="font-mono tabular-nums text-[#0F3D2E] font-semibold">
                            ({formatUsdc(m.amountUsdc)})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="lg:text-right shrink-0 space-y-2">
                    <div className="text-xs text-[#4A6158]">Withdrawable Balance</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-[#0F3D2E]">
                      {formatUsdc(claimableAmount)}
                    </div>
                    {wrongWallet ? (
                      <button
                        type="button"
                        onClick={onSwitchWallet}
                        className="w-full lg:w-auto px-5 py-2.5 text-xs font-semibold text-[#0F3D2E] bg-[#F2F7F4] border border-[#C9D6D0] hover:bg-[#E5EFEA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Switch to {truncateAddress(grant.nonprofitAddress)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          destinationAddress && onWithdrawGrantFunds(grant, destinationAddress)
                        }
                        disabled={isBusy || !destinationAddress}
                        className="w-full lg:w-auto px-5 py-2.5 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isBusy
                          ? 'Withdrawing USDC...'
                          : `Withdraw ${formatUsdc(claimableAmount)}`}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Withdrawal History Table */}
      <section className="bg-white border border-[#DDE5E1] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6ECE9] flex items-center justify-between bg-[#F9FBFA]">
          <h2 className="text-base font-bold text-[#0F3D2E]">
            Completed Withdrawals
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#4A6158]">
            {withdrawnMilestones.length} settled
          </span>
        </div>

        {withdrawnMilestones.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#4A6158]">
            No completed withdrawals recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6ECE9] text-xs font-semibold text-[#4A6158] bg-[#F5F7F6]">
                  <th className="py-2.5 px-5 font-semibold">Withdrawn At</th>
                  <th className="py-2.5 px-4 font-semibold">Grant & Milestone</th>
                  <th className="py-2.5 px-4 font-semibold">Destination Wallet</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-5 font-semibold text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE9] text-xs">
                {withdrawnMilestones.map(({ grant, milestone }) => (
                  <tr key={milestone.id} className="hover:bg-[#F7FAF8] transition-colors">
                    <td className="py-3 px-5 whitespace-nowrap text-[#4A6158] tabular-nums">
                      {milestone.withdrawnAt ? formatDateTime(milestone.withdrawnAt) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#10231C]">{milestone.title}</div>
                      <div className="text-[#4A6158] mt-0.5">
                        Grant #{grant.onChainGrantId} · {grant.title}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#4A6158] whitespace-nowrap">
                      {truncateAddress(
                        milestone.withdrawnToAddress ?? grant.nonprofitAddress,
                        6,
                        4,
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F3D2E] whitespace-nowrap">
                      {formatUsdc(milestone.amountUsdc)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      {milestone.withdrawIsPlaceholder || grant.isPlaceholder ? (
                        <span className="text-[#9A3412] font-medium">
                          Placeholder (simulated)
                        </span>
                      ) : milestone.withdrawTxHash ? (
                        <a
                          href={arbiscanTxUrl(milestone.withdrawTxHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2"
                        >
                          Arbiscan {truncateAddress(milestone.withdrawTxHash, 6, 4)}
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[#16523E] font-medium">Settled on-chain</span>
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
