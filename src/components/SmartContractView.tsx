import { useState } from 'react';
import { ArrowUpRight, Check, Copy, Download, Wallet } from 'lucide-react';
import {
  ARBITRUM_SEPOLIA,
  GRANT_ESCROW_SOLIDITY,
} from '../contracts/grantEscrow';
import type { WalletConnectionState } from '../types/grant';
import { arbiscanAddressUrl, truncateAddress } from '../utils/format';

interface SmartContractViewProps {
  executionMode: 'sandbox' | 'live';
  onSetExecutionMode: (mode: 'sandbox' | 'live') => void;
  escrowAddress: string;
  onUpdateEscrowAddress: (address: string) => void;
  wallet: WalletConnectionState;
  onConnectWallet: () => Promise<void>;
  latestBlock: number | null;
}

export function SmartContractView({
  executionMode,
  onSetExecutionMode,
  escrowAddress,
  onUpdateEscrowAddress,
  wallet,
  onConnectWallet,
  latestBlock,
}: SmartContractViewProps) {
  const [addressDraft, setAddressDraft] = useState(escrowAddress);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  const handleDownloadSolidity = () => {
    const blob = new Blob([GRANT_ESCROW_SOLIDITY], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ClearwaterGrantEscrow.sol';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = addressDraft.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
      setSaveNotice('Enter a valid 42-character Arbitrum Sepolia contract address.');
      return;
    }
    onUpdateEscrowAddress(trimmed);
    setSaveNotice('Escrow contract address updated.');
    setTimeout(() => setSaveNotice(null), 2500);
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-slate-200">
        <h1 className="font-serif text-3xl font-medium text-slate-900">
          Arbitrum Sepolia Smart Contract
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-2xl">
          The Clearwater escrow contract locks official Arbitrum Sepolia USDC upon grant creation and enforces the two-step{' '}
          <span className="font-mono text-xs text-slate-800">submitProof</span> →{' '}
          <span className="font-mono text-xs text-slate-800">approveAndRelease</span> settlement trail.
        </p>
      </div>

      {/* Network & Execution Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div>
            <h2 className="font-serif text-lg font-medium text-slate-900">
              Testnet Configuration
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Pointed directly to Circle&apos;s official Arbitrum Sepolia USDC contract.
            </p>
          </div>

          <dl className="space-y-4 text-xs border-t border-slate-200 pt-4">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">Network</dt>
              <dd className="font-medium text-slate-900 text-right">
                {ARBITRUM_SEPOLIA.name} (Chain ID {ARBITRUM_SEPOLIA.chainId})
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">RPC Endpoint</dt>
              <dd className="font-mono text-slate-800 text-right break-all">
                {ARBITRUM_SEPOLIA.rpcUrl}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">Latest Observed Block</dt>
              <dd className="font-mono tabular-nums text-slate-900 text-right">
                {latestBlock ? `#${latestBlock.toLocaleString()}` : 'Synced via sandbox'}
              </dd>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <dt className="text-slate-500">Official Arbitrum Sepolia USDC (6 decimals)</dt>
              <dd className="mt-1.5 flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded px-3 py-2 font-mono text-[11px] text-slate-800">
                <span className="truncate">{ARBITRUM_SEPOLIA.usdcAddress}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy('usdc', ARBITRUM_SEPOLIA.usdcAddress)}
                    aria-label="Copy official Arbitrum Sepolia USDC address"
                    className="text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    {copiedKey === 'usdc' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={arbiscanAddressUrl(ARBITRUM_SEPOLIA.usdcAddress)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="View USDC on Arbiscan"
                    className="text-emerald-900 hover:text-emerald-700"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </dd>
              <div className="mt-2 flex items-center gap-4 text-xs">
                <a
                  href={ARBITRUM_SEPOLIA.usdcFaucetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-900 hover:underline underline-offset-2"
                >
                  Circle Testnet USDC Faucet
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
                <a
                  href={ARBITRUM_SEPOLIA.ethFaucetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:underline underline-offset-2"
                >
                  Arbitrum Sepolia ETH Faucet
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </dl>

          {/* Execution Mode Switch */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="text-xs font-semibold text-slate-800">Transaction Execution Mode</div>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80">
              <button
                type="button"
                onClick={() => onSetExecutionMode('sandbox')}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  executionMode === 'sandbox'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Testnet Sandbox
              </button>
              <button
                type="button"
                onClick={() => onSetExecutionMode('live')}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  executionMode === 'live'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Wallet Calls
              </button>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {executionMode === 'sandbox'
                ? 'Testnet Sandbox simulates Arbitrum Sepolia confirmations instantly across all 3 demo roles with zero gas required.'
                : 'Live Wallet Calls sign real ERC-20 approve, createGrant, submitProof, and approveAndRelease transactions via your browser wallet on Arbitrum Sepolia.'}
            </p>
          </div>

          {/* Connected Wallet + Deployed Escrow Target */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800">Browser Wallet</div>
              <button
                type="button"
                onClick={onConnectWallet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                {wallet.connected ? 'Refresh Wallet' : 'Connect MetaMask'}
              </button>
            </div>

            {wallet.connected && wallet.address ? (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Address</span>
                  <span className="font-mono text-slate-900">
                    {truncateAddress(wallet.address, 8, 6)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Arbitrum Sepolia ETH</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {wallet.ethBalance ?? '—'} ETH
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Official Testnet USDC</span>
                  <span className="font-mono tabular-nums font-medium text-emerald-900">
                    {wallet.usdcBalance ?? '0.00'} USDC
                  </span>
                </div>
              </div>
            ) : (
              wallet.error && (
                <p className="text-xs text-amber-800 leading-relaxed">{wallet.error}</p>
              )
            )}

            <form onSubmit={handleSaveAddress} className="space-y-2">
              <label
                htmlFor="escrow-contract-address"
                className="block text-xs font-medium text-slate-700"
              >
                Deployed GrantEscrow Address
              </label>
              <div className="flex gap-2">
                <input
                  id="escrow-contract-address"
                  type="text"
                  value={addressDraft}
                  onChange={(e) => setAddressDraft(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
                <button
                  type="submit"
                  className="px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Save
                </button>
              </div>
              {saveNotice && <p className="text-xs text-emerald-800">{saveNotice}</p>}
            </form>
          </div>
        </section>

        {/* Solidity Contract Source Viewer */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-medium text-slate-900">
                ClearwaterGrantEscrow.sol
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Solidity 0.8.24 · Constructor arg{' '}
                <span className="font-mono text-slate-700">_usdc</span> ={' '}
                <span className="font-mono text-slate-700">
                  {truncateAddress(ARBITRUM_SEPOLIA.usdcAddress, 8, 6)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('sol', GRANT_ESCROW_SOLIDITY)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copiedKey === 'sol' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .sol
              </button>
            </div>
          </div>

          <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[600px] overflow-y-auto flex-1">
            <code>{GRANT_ESCROW_SOLIDITY}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
