import { useState } from 'react';
import { ArrowRightLeft, ArrowUpRight, CheckCircle2, Clock, Wallet } from 'lucide-react';
import { ARBITRUM_SEPOLIA } from '../contracts/grantEscrow';
import type { Grant, WalletConnectionState } from '../types/grant';
import {
  arbiscanAddressUrl,
  formatDateShort,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface UnfundedGrantsViewProps {
  proposals: Grant[];
  donorAvailableUsdc: number;
  wallet: WalletConnectionState;
  isLiveMode: boolean;
  isEscrowVerifiedLive: boolean;
  onConnectWallet: () => Promise<void>;
  onSwitchWallet: () => Promise<void>;
  onFundProposal: (grant: Grant, onStatus?: (msg: string) => void) => Promise<void>;
  onOpenContractSetup: () => void;
  busyGrantId: string | null;
}

export function UnfundedGrantsView({
  proposals,
  donorAvailableUsdc,
  wallet,
  isLiveMode,
  isEscrowVerifiedLive,
  onConnectWallet,
  onSwitchWallet,
  onFundProposal,
  onOpenContractSetup,
  busyGrantId,
}: UnfundedGrantsViewProps) {
  const [confirmGrantId, setConfirmGrantId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalRequested = proposals.reduce((sum, g) => sum + g.totalAmountUsdc, 0);

  const handleConfirmFund = async (grant: Grant) => {
    setErrorMsg(null);
    setStatusMessage(null);

    if (isLiveMode && !wallet.connected) {
      setErrorMsg('Connect your Donor MetaMask wallet on Arbitrum Sepolia first.');
      return;
    }

    if (isLiveMode && !wallet.isArbitrumSepolia) {
      setErrorMsg('Switch MetaMask to Arbitrum Sepolia (Chain ID 421614) before funding.');
      return;
    }

    if (!isLiveMode && grant.totalAmountUsdc > donorAvailableUsdc) {
      setErrorMsg(
        `This grant requires ${formatUsdc(grant.totalAmountUsdc)}, which exceeds your available demo balance (${formatUsdc(donorAvailableUsdc)}).`,
      );
      return;
    }

    try {
      await onFundProposal(grant, (msg) => setStatusMessage(msg));
      setConfirmGrantId(null);
      setStatusMessage(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fund grant proposal.');
      setStatusMessage(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#D6E3EC]">
        <div>
          <h1 className="text-3xl font-bold text-[#072B47]">
            Unfunded Grant Proposals
          </h1>
          <p className="mt-2 text-sm text-[#476278] max-w-2xl">
            {isLiveMode
              ? 'Review live on-chain proposals recorded on your Arbitrum Sepolia escrow contract. Connect your Donor MetaMask account to approve and lock official testnet USDC.'
              : 'Review placeholder grant requests in Demo Sandbox. Switch to Live Testnet in the top bar to test real MetaMask USDC funding.'}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          <div className="text-xs text-[#476278]">
            {isLiveMode ? 'Connected Donor Wallet USDC' : 'Placeholder Demo Balance'}
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#072B47]">
            {isLiveMode
              ? wallet.connected
                ? `${wallet.usdcBalance ?? '0.00'} USDC`
                : 'Wallet Not Connected'
              : formatUsdc(donorAvailableUsdc)}
          </div>
          <div className="flex items-center gap-3">
            {wallet.connected && wallet.address ? (
              <>
                <span className="text-xs font-mono text-[#476278]">
                  {truncateAddress(wallet.address)}
                </span>
                <button
                  type="button"
                  onClick={onSwitchWallet}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#07825E] hover:text-[#056B4D] underline underline-offset-4 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3 h-3" aria-hidden="true" />
                  Switch Account
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onConnectWallet}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07825E] hover:text-[#056B4D] underline underline-offset-4 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                Connect Donor Wallet
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Forest Green Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-[#072B47] text-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/15">
        <div className="p-6">
          <div className="text-xs font-medium text-[#B5CFE2]">Open Proposals</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-white">
            {proposals.length}
          </div>
          <div className="mt-1 text-xs text-[#94B4CA]">
            {isLiveMode ? 'On-chain requests awaiting funding' : 'Simulated demo proposals'}
          </div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-[#B5CFE2]">Total Funding Requested</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-white">
            {formatUsdc(totalRequested)}
          </div>
          <div className="mt-1 text-xs text-[#94B4CA]">Structured into verifiable tranches</div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-[#B5CFE2]">Escrow Asset</div>
          <div className="mt-1.5 text-lg font-bold text-white">
            Arbitrum Sepolia USDC
          </div>
          <a
            href={arbiscanAddressUrl(ARBITRUM_SEPOLIA.usdcAddress)}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs font-mono text-[#7CD3F7] hover:text-white underline underline-offset-4"
          >
            {truncateAddress(ARBITRUM_SEPOLIA.usdcAddress, 8, 6)}
            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Proposal Tiles */}
      {proposals.length === 0 ? (
        <div className="bg-white border border-[#D6E3EC] rounded-xl p-12 text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-[#065F73] mx-auto" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#072B47]">
            {isLiveMode
              ? isEscrowVerifiedLive
                ? 'No unfunded proposals on your Arbitrum Sepolia contract yet'
                : 'Link your deployed Arbitrum Sepolia contract to view live proposals'
              : 'All placeholder proposals have been funded'}
          </h2>
          <p className="text-sm text-[#476278] max-w-lg mx-auto">
            {isLiveMode
              ? isEscrowVerifiedLive
                ? 'Switch the Role selector above to Project Admin, connect your Project Admin MetaMask wallet, and submit a small grant proposal (for example 1–2 USDC). It will immediately appear here for your Donor wallet to fund.'
                : 'Open Smart Contract Setup to paste your already-deployed contract address or deploy a fresh one.'
              : 'Switch to Project Admin to propose another demo grant, or reset placeholder data.'}
          </p>
          {isLiveMode && !isEscrowVerifiedLive && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenContractSetup}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors cursor-pointer"
              >
                Link Deployed Contract
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {proposals.map((grant) => {
            const isBusy = busyGrantId === grant.id;
            const isConfirming = confirmGrantId === grant.id;
            const isSameAsProjectAdmin =
              isLiveMode &&
              wallet.connected &&
              wallet.address?.toLowerCase() === grant.nonprofitAddress.toLowerCase();

            return (
              <article
                key={grant.id}
                className="bg-white border border-[#D6E3EC] rounded-xl overflow-hidden"
              >
                <div className="p-6 sm:p-8 space-y-6">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                    <div className="space-y-2 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#476278]">
                        <span className="font-mono font-semibold text-[#072B47]">
                          Proposal #{grant.onChainGrantId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{grant.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>{grant.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span>Proposed {formatDateShort(grant.proposedAt)}</span>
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

                      <h2 className="text-2xl font-bold text-[#072B47]">
                        {grant.title}
                      </h2>

                      <p className="text-sm text-[#375268] leading-relaxed">{grant.summary}</p>

                      <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#476278]">
                        <span>
                          <strong className="font-semibold text-[#0B2239]">Project Admin:</strong>{' '}
                          {grant.nonprofitName}{' '}
                          <span className="font-mono text-[#567188]">
                            ({truncateAddress(grant.nonprofitAddress)})
                          </span>
                        </span>
                        <span className="text-[#C2D3DF]" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          <strong className="font-semibold text-[#0B2239]">Assigned Verifier:</strong>{' '}
                          {grant.verifierName}{' '}
                          <span className="font-mono text-[#567188]">
                            ({truncateAddress(grant.verifierAddress)})
                          </span>
                        </span>
                      </div>

                      {isSameAsProjectAdmin && (
                        <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-[#B45309]">
                          <span>
                            Your connected wallet ({truncateAddress(wallet.address!)}) is the Project Admin who proposed this grant.
                          </span>
                          <button
                            type="button"
                            onClick={onSwitchWallet}
                            className="font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-4 cursor-pointer"
                          >
                            Switch to a separate Donor wallet
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="lg:text-right shrink-0 flex flex-col lg:items-end justify-between gap-4">
                      <div>
                        <div className="text-xs text-[#476278]">Required Escrow Commitment</div>
                        <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#072B47]">
                          {formatUsdc(grant.totalAmountUsdc)}
                        </div>
                        <div className="mt-0.5 text-xs text-[#476278] tabular-nums">
                          Released across {grant.milestones.length} verified milestones
                        </div>
                      </div>

                      {isLiveMode && !wallet.connected ? (
                        <button
                          type="button"
                          onClick={onConnectWallet}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                          Connect Donor Wallet to Fund
                        </button>
                      ) : !isConfirming ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setConfirmGrantId(grant.id);
                          }}
                          disabled={isBusy}
                          className="px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Commit Funds to Grant
                        </button>
                      ) : (
                        <div className="bg-[#F4F8FA] border border-[#D6E3EC] rounded-lg p-4 text-left space-y-3 max-w-xs">
                          <p className="text-xs text-[#1E3A52] leading-relaxed">
                            {grant.isPlaceholder
                              ? `Simulate escrow of ${formatUsdc(grant.totalAmountUsdc)} for this placeholder demo proposal?`
                              : `Approve & transfer ${formatUsdc(grant.totalAmountUsdc)} of official Arbitrum Sepolia USDC from Donor wallet ${truncateAddress(wallet.address ?? '')} into Escrow?`}
                          </p>
                          {statusMessage && (
                            <p className="text-xs font-medium text-[#072B47]">{statusMessage}</p>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmFund(grant)}
                              disabled={isBusy}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {isBusy ? 'Confirming...' : 'Confirm & Escrow'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmGrantId(null);
                                setStatusMessage(null);
                              }}
                              disabled={isBusy}
                              className="px-3 py-1.5 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] rounded-lg hover:bg-[#EFF6FA] transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Proposed Milestones Preview */}
                  <div className="pt-5 border-t border-[#E3EDF4]">
                    <div className="text-xs font-bold text-[#072B47] mb-3">
                      Proposed Disbursement Schedule
                    </div>
                    <div className="divide-y divide-[#E3EDF4] border border-[#D6E3EC] rounded-lg bg-[#F8FBFC]">
                      {grant.milestones.map((m) => (
                        <div
                          key={m.id}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-mono font-semibold text-[#072B47]">
                                {String(m.index + 1).padStart(2, '0')}.
                              </span>
                              <span className="font-semibold text-[#0B2239]">{m.title}</span>
                            </div>
                            <p className="text-xs text-[#476278] pl-6">{m.criteria}</p>
                          </div>
                          <div className="pl-6 sm:pl-0 sm:text-right shrink-0 flex items-center sm:flex-col sm:items-end gap-2 sm:gap-0.5">
                            <span className="text-xs font-mono tabular-nums font-bold text-[#072B47]">
                              {formatUsdc(m.amountUsdc)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#567188]">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              Awaiting funding
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
