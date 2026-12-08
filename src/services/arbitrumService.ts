import { BrowserProvider, Contract, JsonRpcProvider, formatEther, formatUnits, parseUnits } from 'ethers';
import { ARBITRUM_SEPOLIA, ERC20_USDC_ABI, GRANT_ESCROW_ABI } from '../contracts/grantEscrow';
import type { WalletConnectionState } from '../types/grant';

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

function getInjectedEthereum(): EthereumProvider | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { ethereum?: EthereumProvider };
  return win.ethereum ?? null;
}

export function generateDeterministicTxHash(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return (
    '0x' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

export async function fetchLatestArbitrumSepoliaBlock(): Promise<number | null> {
  try {
    const provider = new JsonRpcProvider(ARBITRUM_SEPOLIA.rpcUrl, ARBITRUM_SEPOLIA.chainId, {
      staticNetwork: true,
    });
    const blockNumber = await Promise.race([
      provider.getBlockNumber(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    return blockNumber;
  } catch {
    return null;
  }
}

export async function fetchUsdcBalanceOnArbitrumSepolia(address: string): Promise<string | null> {
  try {
    const provider = new JsonRpcProvider(ARBITRUM_SEPOLIA.rpcUrl, ARBITRUM_SEPOLIA.chainId, {
      staticNetwork: true,
    });
    const usdc = new Contract(ARBITRUM_SEPOLIA.usdcAddress, ERC20_USDC_ABI, provider);
    const raw = await usdc.balanceOf(address);
    return Number(formatUnits(raw, ARBITRUM_SEPOLIA.usdcDecimals)).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } catch {
    return null;
  }
}

export async function switchToArbitrumSepolia(): Promise<boolean> {
  const eth = getInjectedEthereum();
  if (!eth) return false;

  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: ARBITRUM_SEPOLIA.chainIdHex }],
    });
    return true;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: ARBITRUM_SEPOLIA.chainIdHex,
            chainName: ARBITRUM_SEPOLIA.name,
            nativeCurrency: { name: 'Ethereum', symbol: 'ETH', decimals: 18 },
            rpcUrls: [ARBITRUM_SEPOLIA.rpcUrl],
            blockExplorerUrls: [ARBITRUM_SEPOLIA.explorerUrl],
          },
        ],
      });
      return true;
    }
    throw err;
  }
}

export async function connectArbitrumWallet(): Promise<WalletConnectionState> {
  const eth = getInjectedEthereum();
  if (!eth) {
    return {
      connected: false,
      address: null,
      chainId: null,
      ethBalance: null,
      usdcBalance: null,
      isArbitrumSepolia: false,
      error: 'No browser wallet detected. Install MetaMask or continue using the Arbitrum Sepolia sandbox accounts below.',
    };
  }

  try {
    await eth.request({ method: 'eth_requestAccounts' });
    const provider = new BrowserProvider(eth);
    let network = await provider.getNetwork();

    if (Number(network.chainId) !== ARBITRUM_SEPOLIA.chainId) {
      try {
        await switchToArbitrumSepolia();
        const refreshed = new BrowserProvider(eth);
        network = await refreshed.getNetwork();
      } catch {
        // Allow connected read-only inspection even if user declines network switch
      }
    }

    const activeProvider = new BrowserProvider(eth);
    const signer = await activeProvider.getSigner();
    const address = await signer.getAddress();
    const chainId = Number((await activeProvider.getNetwork()).chainId);
    const isArbitrumSepolia = chainId === ARBITRUM_SEPOLIA.chainId;

    let ethBalance: string | null = null;
    let usdcBalance: string | null = null;

    try {
      const rawEth = await activeProvider.getBalance(address);
      ethBalance = Number(formatEther(rawEth)).toFixed(4);
    } catch {
      ethBalance = null;
    }

    if (isArbitrumSepolia) {
      try {
        const usdc = new Contract(ARBITRUM_SEPOLIA.usdcAddress, ERC20_USDC_ABI, activeProvider);
        const rawUsdc = await usdc.balanceOf(address);
        usdcBalance = Number(formatUnits(rawUsdc, ARBITRUM_SEPOLIA.usdcDecimals)).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      } catch {
        usdcBalance = '0.00';
      }
    }

    return {
      connected: true,
      address,
      chainId,
      ethBalance,
      usdcBalance,
      isArbitrumSepolia,
      error: isArbitrumSepolia
        ? null
        : 'Connected to another network. Switch to Arbitrum Sepolia (421614) to transact with official testnet USDC.',
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Wallet connection was cancelled.';
    return {
      connected: false,
      address: null,
      chainId: null,
      ethBalance: null,
      usdcBalance: null,
      isArbitrumSepolia: false,
      error: message,
    };
  }
}

export async function executeLiveCreateGrant(params: {
  contractAddress: string;
  nonprofitAddress: string;
  verifierAddress: string;
  metadataUri: string;
  milestoneTitles: string[];
  milestoneAmountsUsdc: number[];
}): Promise<{ txHash: string; blockNumber: number }> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  await switchToArbitrumSepolia();
  const provider = new BrowserProvider(eth);
  const signer = await provider.getSigner();

  const scaledAmounts = params.milestoneAmountsUsdc.map((amt) =>
    parseUnits(amt.toFixed(2), ARBITRUM_SEPOLIA.usdcDecimals),
  );
  const totalAmount = scaledAmounts.reduce((acc, v) => acc + v, 0n);

  const usdc = new Contract(ARBITRUM_SEPOLIA.usdcAddress, ERC20_USDC_ABI, signer);
  const approveTx = await usdc.approve(params.contractAddress, totalAmount);
  await approveTx.wait();

  const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
  const tx = await escrow.createGrant(
    params.nonprofitAddress,
    params.verifierAddress,
    params.metadataUri,
    params.milestoneTitles,
    scaledAmounts,
  );
  const receipt = await tx.wait();
  return {
    txHash: receipt.hash as string,
    blockNumber: Number(receipt.blockNumber),
  };
}

export async function executeLiveSubmitProof(params: {
  contractAddress: string;
  onChainGrantId: number;
  milestoneIndex: number;
  proofUri: string;
  summary: string;
}): Promise<{ txHash: string; blockNumber: number }> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  await switchToArbitrumSepolia();
  const provider = new BrowserProvider(eth);
  const signer = await provider.getSigner();

  const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
  const tx = await escrow.submitProof(
    params.onChainGrantId,
    params.milestoneIndex,
    params.proofUri,
    params.summary,
  );
  const receipt = await tx.wait();
  return {
    txHash: receipt.hash as string,
    blockNumber: Number(receipt.blockNumber),
  };
}

export async function executeLiveApproveAndRelease(params: {
  contractAddress: string;
  onChainGrantId: number;
  milestoneIndex: number;
}): Promise<{ txHash: string; blockNumber: number }> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  await switchToArbitrumSepolia();
  const provider = new BrowserProvider(eth);
  const signer = await provider.getSigner();

  const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
  const tx = await escrow.approveAndRelease(params.onChainGrantId, params.milestoneIndex);
  const receipt = await tx.wait();
  return {
    txHash: receipt.hash as string,
    blockNumber: Number(receipt.blockNumber),
  };
}
