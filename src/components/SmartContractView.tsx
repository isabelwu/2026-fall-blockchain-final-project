import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  RefreshCw,
  Rocket,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  ARBITRUM_SEPOLIA,
  GRANT_ESCROW_SOLIDITY,
} from '../contracts/grantEscrow';
import { verifyContractDeployedOnArbitrumSepolia } from '../services/arbitrumService';
import type { AppExperienceMode, WalletConnectionState } from '../types/grant';
import { arbiscanAddressUrl, arbiscanTxUrl, truncateAddress } from '../utils/format';

interface SmartContractViewProps {
  executionMode: AppExperienceMode;
  onSetExecutionMode: (mode: AppExperienceMode) => void;
  escrowAddress: string;
  isEscrowVerifiedLive: boolean;
  lastDeployTxHash: string | null;
  onUpdateEscrowAddress: (address: string, verifiedLive: boolean) => void;
  onDeployNewContract: () => Promise<void>;
  onSyncLiveGrants: () => Promise<void>;
  onWipeLiveTestnet: () => Promise<void>;
  wallet: WalletConnectionState;
  onConnectWallet: () => Promise<void>;
  onSwitchWallet: () => Promise<void>;
  latestBlock: number | null;
  onBack: () => void;
  deployingContract: boolean;
  syncingGrants: boolean;
  wipingLiveTestnet: boolean;
}

export function SmartContractView({
  executionMode,
  onSetExecutionMode,
  escrowAddress,
  isEscrowVerifiedLive,
  lastDeployTxHash,
  onUpdateEscrowAddress,
  onDeployNewContract,
  onSyncLiveGrants,
  onWipeLiveTestnet,
  wallet,
  onConnectWallet,
  onSwitchWallet,
  latestBlock,
  onBack,
  deployingContract,
  syncingGrants,
  wipingLiveTestnet,
}: SmartContractViewProps) {
  const [addressDraft, setAddressDraft] = useState(escrowAddress);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [checkingAddress, setCheckingAddress] = useState(false);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);

  useEffect(() => {
    setAddressDraft(escrowAddress);
  }, [escrowAddress]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadSolidity = () => {
    const blob = new Blob([GRANT_ESCROW_SOLIDITY], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ImpacTrailGrantEscrow.sol';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = addressDraft.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
      setSaveNotice({
        kind: 'warn',
        text: 'Enter a valid 42-character Arbitrum Sepolia contract address.',
      });
      return;
    }

    setCheckingAddress(true);
    setSaveNotice(null);
    try {
      const check = await verifyContractDeployedOnArbitrumSepolia(trimmed);
      onUpdateEscrowAddress(trimmed, check.deployed);
      if (check.deployed) {
        setSaveNotice({
          kind: 'ok',
          text: 'Verified live bytecode on Arbitrum Sepolia. Switched to Live Testnet mode and synced on-chain grants.',
        });
      } else {
        setSaveNotice({
          kind: 'warn',
          text: 'No deployed contract bytecode found at this address on Arbitrum Sepolia. Double-check the address or deploy a new contract above.',
        });
      }
    } finally {
      setCheckingAddress(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[#D6E3EC] space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F73] hover:text-[#072B47] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to workspace
        </button>
        <div>
          <h1 className="text-3xl font-bold text-[#072B47]">
            Arbitrum Sepolia Smart Contract & Live Testnet Setup
          </h1>
          <p className="mt-2 text-sm text-[#476278] max-w-2xl">
            Link your already-deployed <span className="font-mono text-xs text-[#072B47]">ImpacTrailGrantEscrow</span> address or deploy a new instance directly from MetaMask onto Arbitrum Sepolia, pointing to official Circle Testnet USDC.
          </p>
        </div>
      </div>

      {/* Live 1-Click Deployment & Status Callout Banner */}
      <section className="bg-[#072B47] text-white rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-semibold text-[#7CD3F7]">
            Live Arbitrum Sepolia Workspace · Verified on Arbiscan
          </div>
          <h2 className="text-xl font-bold text-white">
            {isEscrowVerifiedLive
              ? 'Live Arbitrum Sepolia Escrow Contract Linked'
              : 'Link Your Deployed Contract or Deploy a New One'}
          </h2>
          <p className="text-sm text-[#C8DFEE] leading-relaxed">
            {isEscrowVerifiedLive
              ? `Connected to verified contract ${truncateAddress(escrowAddress, 8, 6)}. Switch to Live Testnet in the top bar for a blank workspace backed strictly by this contract and your MetaMask wallets.`
              : 'Already deployed ImpacTrailGrantEscrow? Paste its address in the configuration panel below and click Verify & Save. Or click Deploy Escrow Contract to publish a fresh contract from MetaMask.'}
          </p>
          {isEscrowVerifiedLive && (
            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs">
              <a
                href={arbiscanAddressUrl(escrowAddress)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[#7CD3F7] hover:text-white underline underline-offset-4"
              >
                Contract on Arbiscan: {truncateAddress(escrowAddress, 8, 6)}
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              {lastDeployTxHash && (
                <a
                  href={arbiscanTxUrl(lastDeployTxHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[#C8DFEE] hover:text-white underline underline-offset-4"
                >
                  Deploy Tx {truncateAddress(lastDeployTxHash, 6, 4)}
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!wallet.connected ? (
            <button
              type="button"
              onClick={onConnectWallet}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wallet className="w-4 h-4" aria-hidden="true" />
              Connect MetaMask
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onDeployNewContract}
                disabled={deployingContract}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#07825E] hover:bg-[#056B4D] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Rocket className="w-4 h-4" aria-hidden="true" />
                {deployingContract
                  ? 'Deploying to Arbitrum Sepolia...'
                  : isEscrowVerifiedLive
                    ? 'Deploy Fresh Contract'
                    : 'Deploy Escrow Contract'}
              </button>
              {isEscrowVerifiedLive && (
                <button
                  type="button"
                  onClick={onSyncLiveGrants}
                  disabled={syncingGrants}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingGrants ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {syncingGrants ? 'Syncing Chain...' : 'Sync On-Chain Grants'}
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* Network & Contract Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-5 bg-white border border-[#D6E3EC] rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-[#072B47]">
              Arbitrum Sepolia Configuration
            </h2>
            <p className="text-xs text-[#476278] mt-1">
              Pointed directly to Circle&apos;s official Arbitrum Sepolia USDC contract.
            </p>
          </div>

          <dl className="space-y-4 text-xs border-t border-[#E3EDF4] pt-4">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-[#476278]">Network</dt>
              <dd className="font-semibold text-[#0B2239] text-right">
                {ARBITRUM_SEPOLIA.name} (Chain ID {ARBITRUM_SEPOLIA.chainId})
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-[#476278]">RPC Endpoint</dt>
              <dd className="font-mono text-[#0B2239] text-right break-all">
                {ARBITRUM_SEPOLIA.rpcUrl}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-[#476278]">Latest Observed Block</dt>
              <dd className="font-mono tabular-nums text-[#0B2239] text-right">
                {latestBlock ? `#${latestBlock.toLocaleString()}` : 'Connecting to RPC...'}
              </dd>
            </div>
            <div className="pt-2 border-t border-[#ECF3F7]">
              <dt className="text-[#476278]">Official Arbitrum Sepolia USDC (6 decimals)</dt>
              <dd className="mt-1.5 flex items-center justify-between gap-2 bg-[#F4F8FA] border border-[#D6E3EC] rounded-lg px-3 py-2 font-mono text-[11px] text-[#0B2239]">
                <span className="truncate">{ARBITRUM_SEPOLIA.usdcAddress}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy('usdc', ARBITRUM_SEPOLIA.usdcAddress)}
                    aria-label="Copy official Arbitrum Sepolia USDC address"
                    className="text-[#476278] hover:text-[#072B47] cursor-pointer"
                  >
                    {copiedKey === 'usdc' ? (
                      <Check className="w-3.5 h-3.5 text-[#065F73]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={arbiscanAddressUrl(ARBITRUM_SEPOLIA.usdcAddress)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="View USDC on Arbiscan"
                    className="text-[#072B47] hover:text-[#07825E]"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </dd>
              <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs">
                <a
                  href={ARBITRUM_SEPOLIA.usdcFaucetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#07825E] hover:text-[#056B4D] underline underline-offset-4"
                >
                  Circle Testnet USDC Faucet
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
                <a
                  href={ARBITRUM_SEPOLIA.ethFaucetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#065F73] hover:text-[#072B47] underline underline-offset-4"
                >
                  Arbitrum Sepolia ETH Faucet
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </dl>

          {/* Workspace Environment Switch */}
          <div className="pt-4 border-t border-[#E3EDF4] space-y-3">
            <div className="text-xs font-semibold text-[#072B47]">Workspace Environment</div>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F0F6F9] rounded-lg border border-[#D6E3EC]">
              <button
                type="button"
                onClick={() => onSetExecutionMode('sandbox')}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  executionMode === 'sandbox'
                    ? 'bg-white text-[#072B47] shadow-xs'
                    : 'text-[#476278] hover:text-[#072B47]'
                }`}
              >
                Demo Sandbox
              </button>
              <button
                type="button"
                onClick={() => onSetExecutionMode('live')}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  executionMode === 'live'
                    ? 'bg-white text-[#072B47] shadow-xs'
                    : 'text-[#476278] hover:text-[#072B47]'
                }`}
              >
                Live Testnet
              </button>
            </div>
            <p className="text-xs text-[#476278] leading-relaxed">
              {executionMode === 'sandbox'
                ? 'Demo Sandbox displays pre-seeded placeholder grants and simulates actions locally with no wallet required.'
                : 'Live Testnet starts completely blank and reads/writes strictly against your deployed Arbitrum Sepolia contract using real MetaMask accounts.'}
            </p>
          </div>

          {/* Connected Wallet + Deployed Escrow Target */}
          <div className="pt-4 border-t border-[#E3EDF4] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#072B47]">MetaMask Account</div>
              <div className="flex items-center gap-2">
                {wallet.connected && (
                  <button
                    type="button"
                    onClick={onSwitchWallet}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#07825E] bg-white border border-[#F0D5B8] rounded-lg hover:bg-[#FEF8F0] transition-colors cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Switch Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={onConnectWallet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] rounded-lg hover:bg-[#EFF6FA] transition-colors cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                  {wallet.connected ? 'Refresh' : 'Connect'}
                </button>
              </div>
            </div>

            {wallet.connected && wallet.address ? (
              <div className="bg-[#F4F8FA] border border-[#D6E3EC] rounded-lg p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#476278]">Active Signer</span>
                  <a
                    href={arbiscanAddressUrl(wallet.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[#072B47] hover:text-[#07825E] inline-flex items-center gap-1"
                  >
                    {truncateAddress(wallet.address, 8, 6)}
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#476278]">Arbitrum Sepolia ETH</span>
                  <span className="font-mono tabular-nums text-[#0B2239]">
                    {wallet.ethBalance ?? '—'} ETH
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#476278]">Official Testnet USDC</span>
                  <span className="font-mono tabular-nums font-semibold text-[#072B47]">
                    {wallet.usdcBalance ?? '0.00'} USDC
                  </span>
                </div>
              </div>
            ) : (
              wallet.error && (
                <p className="text-xs text-[#B45309] leading-relaxed">{wallet.error}</p>
              )
            )}

            <form onSubmit={handleSaveAddress} className="space-y-2">
              <label
                htmlFor="escrow-contract-address"
                className="block text-xs font-semibold text-[#072B47]"
              >
                Deployed Escrow Contract Address
              </label>
              <div className="flex gap-2">
                <input
                  id="escrow-contract-address"
                  type="text"
                  value={addressDraft}
                  onChange={(e) => setAddressDraft(e.target.value)}
                  placeholder="0x... (paste your deployed Arbitrum Sepolia contract)"
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-white border border-[#C0D3E0] rounded-lg text-[#0B2239] focus:outline-none focus:ring-2 focus:ring-[#072B47]/20 focus:border-[#072B47]"
                />
                <button
                  type="submit"
                  disabled={checkingAddress}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#072B47] rounded-lg hover:bg-[#065F73] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {checkingAddress ? 'Verifying...' : 'Verify & Link'}
                </button>
              </div>
              {saveNotice && (
                <p
                  className={`text-xs ${
                    saveNotice.kind === 'ok' ? 'text-[#065F73]' : 'text-[#B45309]'
                  }`}
                >
                  {saveNotice.text}
                </p>
              )}
              {!isEscrowVerifiedLive && !saveNotice && (
                <p className="text-xs text-[#476278]">
                  Paste the contract address you already deployed on Arbitrum Sepolia and click Verify & Link, or deploy a new one above.
                </p>
              )}
            </form>

            {/* Wipe Live Testnet Workspace */}
            <div className="pt-4 border-t border-[#E3EDF4] space-y-2.5">
              <div className="text-xs font-semibold text-[#991B1B]">
                Wipe Live Testnet Workspace
              </div>
              <p className="text-xs text-[#476278] leading-relaxed">
                Unlinks the active contract, revokes MetaMask wallet connections, and clears all saved role wallets and live testnet records so you can start completely fresh by reconnecting wallets and deploying a new contract.
              </p>

              {!confirmWipeOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmWipeOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#991B1B] bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Wipe Live Testnet
                </button>
              ) : (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg space-y-3">
                  <p className="text-xs text-red-900 leading-relaxed">
                    Are you sure? This disconnects MetaMask, removes your linked contract address, and clears all live workspace records (Demo Sandbox data stays untouched). You will need to reconnect wallets and deploy a new contract.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await onWipeLiveTestnet();
                        setConfirmWipeOpen(false);
                        setSaveNotice(null);
                      }}
                      disabled={wipingLiveTestnet}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {wipingLiveTestnet ? 'Wiping...' : 'Confirm Wipe'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmWipeOpen(false)}
                      disabled={wipingLiveTestnet}
                      className="px-3.5 py-1.5 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] hover:bg-[#EFF6FA] rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Solidity Contract Source Viewer */}
        <section className="lg:col-span-7 bg-white border border-[#D6E3EC] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#E3EDF4] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#072B47]">
                ImpacTrailGrantEscrow.sol
              </h2>
              <p className="text-xs text-[#476278] mt-0.5">
                Solidity 0.8.24 · Pre-compiled bytecode bundled for 1-click MetaMask deployment
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('sol', GRANT_ESCROW_SOLIDITY)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] rounded-lg hover:bg-[#EFF6FA] transition-colors cursor-pointer"
              >
                {copiedKey === 'sol' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#065F73]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Source
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadSolidity}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#072B47] rounded-lg hover:bg-[#065F73] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .sol
              </button>
            </div>
          </div>

          <pre className="p-5 bg-[#041B2E] text-[#E3F0F7] text-xs font-mono leading-relaxed overflow-x-auto max-h-[620px] overflow-y-auto flex-1">
            <code>{GRANT_ESCROW_SOLIDITY}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
