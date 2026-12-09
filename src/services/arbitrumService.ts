import {
  BrowserProvider,
  Contract,
  ContractFactory,
  EventLog,
  JsonRpcProvider,
  ZeroAddress,
  formatEther,
  formatUnits,
  parseUnits,
} from 'ethers';
import {
  ARBITRUM_SEPOLIA,
  ERC20_USDC_ABI,
  GRANT_ESCROW_ABI,
  GRANT_ESCROW_BYTECODE,
} from '../contracts/grantEscrow';
import type {
  Grant,
  MilestoneStatus,
  OnChainEvent,
  WalletConnectionState,
} from '../types/grant';

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export function getInjectedEthereum(): EthereumProvider | null {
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
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
    ]);
    return blockNumber;
  } catch {
    return null;
  }
}

export async function verifyContractDeployedOnArbitrumSepolia(
  address: string,
): Promise<{ deployed: boolean; usdcAddress?: string }> {
  try {
    const provider = new JsonRpcProvider(ARBITRUM_SEPOLIA.rpcUrl, ARBITRUM_SEPOLIA.chainId, {
      staticNetwork: true,
    });
    const code = await provider.getCode(address);
    if (!code || code === '0x') {
      return { deployed: false };
    }
    try {
      const escrow = new Contract(address, GRANT_ESCROW_ABI, provider);
      const usdcAddr = (await escrow.usdc()) as string;
      return { deployed: true, usdcAddress: usdcAddr };
    } catch {
      return { deployed: true };
    }
  } catch {
    return { deployed: false };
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

export async function readConnectedWalletState(
  requestAccess = false,
): Promise<WalletConnectionState> {
  const eth = getInjectedEthereum();
  if (!eth) {
    return {
      connected: false,
      address: null,
      chainId: null,
      ethBalance: null,
      usdcBalance: null,
      isArbitrumSepolia: false,
      error: requestAccess
        ? 'No browser wallet detected. Install MetaMask to deploy and execute live Arbitrum Sepolia transactions.'
        : null,
    };
  }

  try {
    const accounts = (await eth.request({
      method: requestAccess ? 'eth_requestAccounts' : 'eth_accounts',
    })) as string[];

    if (!accounts || accounts.length === 0) {
      return {
        connected: false,
        address: null,
        chainId: null,
        ethBalance: null,
        usdcBalance: null,
        isArbitrumSepolia: false,
        error: null,
      };
    }

    let provider = new BrowserProvider(eth);
    let network = await provider.getNetwork();

    if (requestAccess && Number(network.chainId) !== ARBITRUM_SEPOLIA.chainId) {
      try {
        await switchToArbitrumSepolia();
        provider = new BrowserProvider(eth);
        network = await provider.getNetwork();
      } catch {
        // User declined chain switch; still show wallet connected with warning
      }
    }

    const signer = await provider.getSigner();
    const address = await signer.getAddress();
    const chainId = Number(network.chainId);
    const isArbitrumSepolia = chainId === ARBITRUM_SEPOLIA.chainId;

    let ethBalance: string | null = null;
    let usdcBalance: string | null = null;

    try {
      const rawEth = await provider.getBalance(address);
      ethBalance = Number(formatEther(rawEth)).toFixed(4);
    } catch {
      ethBalance = null;
    }

    if (isArbitrumSepolia) {
      try {
        const usdc = new Contract(ARBITRUM_SEPOLIA.usdcAddress, ERC20_USDC_ABI, provider);
        const rawUsdc = await usdc.balanceOf(address);
        usdcBalance = Number(formatUnits(rawUsdc, ARBITRUM_SEPOLIA.usdcDecimals)).toLocaleString(
          'en-US',
          {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          },
        );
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
        : 'Connected wallet is on another network. Switch to Arbitrum Sepolia (Chain ID 421614) to transact.',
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

export async function connectArbitrumWallet(): Promise<WalletConnectionState> {
  return readConnectedWalletState(true);
}

/**
 * Opens MetaMask's account selection prompt (wallet_requestPermissions) so the user
 * can switch between separate Donor, Project Admin, and Verifier wallet accounts.
 */
export async function switchArbitrumWalletAccount(): Promise<WalletConnectionState> {
  const eth = getInjectedEthereum();
  if (!eth) {
    return {
      connected: false,
      address: null,
      chainId: null,
      ethBalance: null,
      usdcBalance: null,
      isArbitrumSepolia: false,
      error:
        'No browser wallet detected. Install MetaMask to switch between Arbitrum Sepolia accounts.',
    };
  }

  try {
    await eth.request({
      method: 'wallet_requestPermissions',
      params: [{ eth_accounts: {} }],
    });
    return await readConnectedWalletState(true);
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4001) {
      const current = await readConnectedWalletState(false);
      return {
        ...current,
        error: 'Account switch cancelled in MetaMask.',
      };
    }
    // Fallback for wallets that do not implement wallet_requestPermissions
    return readConnectedWalletState(true);
  }
}

function formatWeb3Error(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const e = err as { shortMessage?: string; reason?: string; message?: string; code?: string };
    if (e.code === 'ACTION_REJECTED') return 'Transaction rejected in MetaMask.';
    if (e.reason) return e.reason;
    if (e.shortMessage) return e.shortMessage;
    if (e.message) return e.message;
  }
  return 'Transaction failed on Arbitrum Sepolia.';
}

/**
 * Deploy a brand-new ClearwaterGrantEscrow contract directly from MetaMask onto Arbitrum Sepolia,
 * pointing its immutable USDC address to official Arbitrum Sepolia USDC.
 */
export async function deployEscrowContractOnArbitrumSepolia(): Promise<{
  contractAddress: string;
  txHash: string;
  blockNumber: number;
  deployerAddress: string;
}> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('MetaMask is not installed or not detected.');

  try {
    await switchToArbitrumSepolia();
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    const deployerAddress = await signer.getAddress();

    const factory = new ContractFactory(GRANT_ESCROW_ABI, GRANT_ESCROW_BYTECODE, signer);
    const contract = await factory.deploy(ARBITRUM_SEPOLIA.usdcAddress);
    const deployTx = contract.deploymentTransaction();
    if (!deployTx) {
      throw new Error('Deployment transaction was not broadcast.');
    }
    const receipt = await deployTx.wait();
    const contractAddress = await contract.getAddress();

    return {
      contractAddress,
      txHash: deployTx.hash,
      blockNumber: Number(receipt?.blockNumber ?? 0),
      deployerAddress,
    };
  } catch (err: unknown) {
    throw new Error(formatWeb3Error(err));
  }
}

/**
 * Fetch all live on-chain grants and recent contract event logs from a deployed
 * ClearwaterGrantEscrow contract on Arbitrum Sepolia.
 */
export async function fetchLiveContractSnapshot(
  contractAddress: string,
): Promise<{ grants: Grant[]; events: OnChainEvent[] }> {
  const provider = new JsonRpcProvider(ARBITRUM_SEPOLIA.rpcUrl, ARBITRUM_SEPOLIA.chainId, {
    staticNetwork: true,
  });
  const code = await provider.getCode(contractAddress);
  if (!code || code === '0x') {
    return { grants: [], events: [] };
  }

  const escrow = new Contract(contractAddress, GRANT_ESCROW_ABI, provider);
  const count = Number(await escrow.grantCount());
  const results: Grant[] = [];
  const grantByOnChainId = new Map<number, Grant>();

  for (let i = count; i >= 1; i--) {
    const g = await escrow.grants(i);
    const milestoneCount = Number(g.milestoneCount);
    const metadataRaw = String(g.metadataUri ?? '');

    let parsedMeta: {
      t?: string;
      r?: string;
      s?: string;
      d?: string;
      org?: string;
      ver?: string;
      mc?: string[];
    } = {};

    try {
      if (metadataRaw.startsWith('{')) {
        parsedMeta = JSON.parse(metadataRaw);
      }
    } catch {
      parsedMeta = {};
    }

    const totalAmountUsdc = Number(formatUnits(g.totalAmount, ARBITRUM_SEPOLIA.usdcDecimals));
    const releasedAmountUsdc = Number(formatUnits(g.releasedAmount, ARBITRUM_SEPOLIA.usdcDecimals));
    const withdrawnAmountUsdc = Number(
      formatUnits(g.withdrawnAmount, ARBITRUM_SEPOLIA.usdcDecimals),
    );

    const milestones = [];
    let runningWithdrawnRemaining = withdrawnAmountUsdc;

    for (let mIdx = 0; mIdx < milestoneCount; mIdx++) {
      const m = await escrow.milestones(i, mIdx);
      const amountUsdc = Number(formatUnits(m.amount, ARBITRUM_SEPOLIA.usdcDecimals));
      const statusNum = Number(m.status);
      const status: MilestoneStatus =
        statusNum === 2 ? 'released' : statusNum === 1 ? 'proof_submitted' : 'pending';

      const releasedAtSec = Number(m.releasedAt);
      let isWithdrawn = false;
      if (status === 'released' && runningWithdrawnRemaining >= amountUsdc - 0.0001) {
        isWithdrawn = true;
        runningWithdrawnRemaining -= amountUsdc;
      }

      const proofUri = String(m.proofUri ?? '');
      const proofSummary = String(m.proofSummary ?? '');

      milestones.push({
        id: `live-${contractAddress.slice(2, 8)}-${i}-m-${mIdx}`,
        index: mIdx,
        title: String(m.title),
        criteria: parsedMeta.mc?.[mIdx] ?? 'Verified on-chain against Arbitrum Sepolia escrow.',
        amountUsdc,
        status,
        proof: proofUri
          ? {
              summary: proofSummary || 'On-chain proof recorded on Arbitrum Sepolia.',
              evidenceUrl: proofUri,
              ipfsCid: proofUri.replace(/^https?:\/\/[^/]+\/ipfs\//, ''),
              outcomeMetric: 'Recorded on Arbitrum Sepolia',
              submittedBy: String(g.projectAdmin),
              submittedAt: new Date().toISOString(),
              txHash: '',
              blockNumber: 0,
              isPlaceholder: false,
            }
          : undefined,
        approvedBy: status === 'released' ? String(g.verifier) : undefined,
        releasedAt:
          status === 'released' && releasedAtSec > 0
            ? new Date(releasedAtSec * 1000).toISOString()
            : undefined,
        releaseIsPlaceholder: false,
        withdrawn: isWithdrawn,
        withdrawIsPlaceholder: false,
      });
    }

    const grantObj: Grant = {
      id: `live-${contractAddress.slice(2, 8)}-${i}`,
      onChainGrantId: i,
      fundingStatus: g.funded ? 'funded' : 'unfunded',
      isPlaceholder: false,
      contractAddress,
      title: parsedMeta.t || `On-Chain Grant #${i}`,
      summary:
        parsedMeta.d ||
        'Live milestone grant stored directly on ClearwaterGrantEscrow on Arbitrum Sepolia.',
      region: parsedMeta.r || 'Arbitrum Sepolia Testnet',
      sector: parsedMeta.s || 'On-Chain Grant',
      donorName: g.funded ? 'Arbitrum Sepolia Donor' : undefined,
      donorAddress: g.funded && g.donor !== ZeroAddress ? String(g.donor) : undefined,
      nonprofitName: parsedMeta.org || 'Arbitrum Sepolia Project',
      nonprofitAddress: String(g.projectAdmin),
      verifierName: parsedMeta.ver || 'Assigned Verifier',
      verifierAddress: String(g.verifier),
      tokenAddress: ARBITRUM_SEPOLIA.usdcAddress,
      totalAmountUsdc,
      releasedAmountUsdc,
      withdrawnAmountUsdc,
      proposedAt: new Date().toISOString(),
      fundedAt: g.funded ? new Date().toISOString() : undefined,
      milestones,
    };

    results.push(grantObj);
    grantByOnChainId.set(i, grantObj);
  }

  // Hydrate real on-chain event logs (tx hashes + block numbers) from Arbitrum Sepolia
  const onChainEvents: OnChainEvent[] = [];
  if (count > 0) {
    try {
      const latestBlock = await provider.getBlockNumber();
      const fromBlock = Math.max(0, latestBlock - 60000);
      const rawLogs = await escrow.queryFilter('*', fromBlock, latestBlock);

      const blockTimestamps = new Map<number, string>();
      const uniqueBlocks = Array.from(new Set(rawLogs.map((l) => l.blockNumber))).slice(-25);
      await Promise.all(
        uniqueBlocks.map(async (blkNum) => {
          try {
            const blk = await provider.getBlock(blkNum);
            if (blk?.timestamp) {
              blockTimestamps.set(blkNum, new Date(Number(blk.timestamp) * 1000).toISOString());
            }
          } catch {
            // Fallback to current timestamp if block metadata fetch fails
          }
        }),
      );

      for (const log of rawLogs) {
        if (!(log instanceof EventLog)) continue;
        const evName = log.eventName;
        const txHash = log.transactionHash;
        const blockNumber = log.blockNumber;
        const timestamp = blockTimestamps.get(blockNumber) ?? new Date().toISOString();
        const grantIdNum = Number(log.args.grantId ?? 0);
        const targetGrant = grantByOnChainId.get(grantIdNum);
        if (!targetGrant) continue;

        if (evName === 'GrantProposed') {
          targetGrant.proposedAt = timestamp;
          const amt = Number(formatUnits(log.args.totalAmount, ARBITRUM_SEPOLIA.usdcDecimals));
          onChainEvents.push({
            id: `chain-${txHash}-${log.index}`,
            type: 'GRANT_PROPOSED',
            grantId: targetGrant.id,
            onChainGrantId: grantIdNum,
            grantTitle: targetGrant.title,
            amountUsdc: amt,
            actorName: targetGrant.nonprofitName,
            actorAddress: String(log.args.projectAdmin),
            txHash,
            blockNumber,
            timestamp,
            summary: `Proposed ${amt.toFixed(2)} USDC grant across ${targetGrant.milestones.length} milestones.`,
            executionMode: 'live',
            isPlaceholder: false,
          });
        } else if (evName === 'GrantFunded') {
          targetGrant.fundedAt = timestamp;
          targetGrant.creationTxHash = txHash;
          targetGrant.creationBlockNumber = blockNumber;
          const amt = Number(formatUnits(log.args.totalAmount, ARBITRUM_SEPOLIA.usdcDecimals));
          onChainEvents.push({
            id: `chain-${txHash}-${log.index}`,
            type: 'GRANT_FUNDED',
            grantId: targetGrant.id,
            onChainGrantId: grantIdNum,
            grantTitle: targetGrant.title,
            amountUsdc: amt,
            actorName: targetGrant.donorName ?? 'Arbitrum Sepolia Donor',
            actorAddress: String(log.args.donor),
            recipientAddress: targetGrant.nonprofitAddress,
            txHash,
            blockNumber,
            timestamp,
            summary: `Committed ${amt.toFixed(2)} USDC into Arbitrum Sepolia escrow.`,
            executionMode: 'live',
            isPlaceholder: false,
          });
        } else if (evName === 'ProofSubmitted') {
          const mIdx = Number(log.args.milestoneIndex);
          const m = targetGrant.milestones[mIdx];
          if (m?.proof) {
            m.proof.txHash = txHash;
            m.proof.blockNumber = blockNumber;
            m.proof.submittedAt = timestamp;
          }
          onChainEvents.push({
            id: `chain-${txHash}-${log.index}`,
            type: 'PROOF_SUBMITTED',
            grantId: targetGrant.id,
            onChainGrantId: grantIdNum,
            grantTitle: targetGrant.title,
            milestoneIndex: mIdx,
            milestoneTitle: m?.title,
            amountUsdc: m?.amountUsdc,
            actorName: targetGrant.nonprofitName,
            actorAddress: targetGrant.nonprofitAddress,
            txHash,
            blockNumber,
            timestamp,
            summary: `Submitted completion proof for Milestone ${mIdx + 1}.`,
            executionMode: 'live',
            isPlaceholder: false,
          });
        } else if (evName === 'MilestoneApprovedAndReleased') {
          const mIdx = Number(log.args.milestoneIndex);
          const amt = Number(formatUnits(log.args.amount, ARBITRUM_SEPOLIA.usdcDecimals));
          const m = targetGrant.milestones[mIdx];
          if (m) {
            m.releaseTxHash = txHash;
            m.releaseBlockNumber = blockNumber;
            m.releasedAt = timestamp;
          }
          onChainEvents.push({
            id: `chain-${txHash}-${log.index}`,
            type: 'TRANCHE_RELEASED',
            grantId: targetGrant.id,
            onChainGrantId: grantIdNum,
            grantTitle: targetGrant.title,
            milestoneIndex: mIdx,
            milestoneTitle: m?.title,
            amountUsdc: amt,
            actorName: targetGrant.verifierName,
            actorAddress: targetGrant.verifierAddress,
            recipientAddress: targetGrant.nonprofitAddress,
            txHash,
            blockNumber,
            timestamp,
            summary: `Approved Milestone ${mIdx + 1} and unlocked ${amt.toFixed(2)} USDC for withdrawal.`,
            executionMode: 'live',
            isPlaceholder: false,
          });
        } else if (evName === 'FundsWithdrawn') {
          const amt = Number(formatUnits(log.args.amount, ARBITRUM_SEPOLIA.usdcDecimals));
          const recipient = String(log.args.projectAdmin);
          for (const m of targetGrant.milestones) {
            if (m.status === 'released' && m.withdrawn && !m.withdrawTxHash) {
              m.withdrawTxHash = txHash;
              m.withdrawBlockNumber = blockNumber;
              m.withdrawnAt = timestamp;
              m.withdrawnToAddress = recipient;
            }
          }
          onChainEvents.push({
            id: `chain-${txHash}-${log.index}`,
            type: 'FUNDS_WITHDRAWN',
            grantId: targetGrant.id,
            onChainGrantId: grantIdNum,
            grantTitle: targetGrant.title,
            amountUsdc: amt,
            actorName: targetGrant.nonprofitName,
            actorAddress: recipient,
            recipientAddress: recipient,
            txHash,
            blockNumber,
            timestamp,
            summary: `Withdrew ${amt.toFixed(2)} USDC from escrow to ${recipient.slice(0, 6)}…${recipient.slice(-4)}.`,
            executionMode: 'live',
            isPlaceholder: false,
          });
        }
      }
      onChainEvents.sort((a, b) => b.blockNumber - a.blockNumber);
    } catch {
      // RPC log query is best-effort; current on-chain grant state still loads cleanly
    }
  }

  return { grants: results, events: onChainEvents };
}

export async function fetchOnChainGrantsFromContract(contractAddress: string): Promise<Grant[]> {
  const snapshot = await fetchLiveContractSnapshot(contractAddress);
  return snapshot.grants;
}

export async function executeLiveProposeGrant(params: {
  contractAddress: string;
  verifierAddress: string;
  metadataUri: string;
  milestoneTitles: string[];
  milestoneAmountsUsdc: number[];
}): Promise<{
  txHash: string;
  blockNumber: number;
  onChainGrantId: number;
  signerAddress: string;
}> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  try {
    await switchToArbitrumSepolia();
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    const signerAddress = await signer.getAddress();

    const scaledAmounts = params.milestoneAmountsUsdc.map((amt) =>
      parseUnits(amt.toFixed(2), ARBITRUM_SEPOLIA.usdcDecimals),
    );

    const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
    const tx = await escrow.proposeGrant(
      params.verifierAddress,
      params.metadataUri,
      params.milestoneTitles,
      scaledAmounts,
    );
    const receipt = await tx.wait();

    let onChainGrantId = 0;
    for (const log of receipt.logs ?? []) {
      try {
        const parsed = escrow.interface.parseLog(log);
        if (parsed && parsed.name === 'GrantProposed') {
          onChainGrantId = Number(parsed.args.grantId);
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }
    if (onChainGrantId === 0) {
      onChainGrantId = Number(await escrow.grantCount());
    }

    return {
      txHash: receipt.hash as string,
      blockNumber: Number(receipt.blockNumber),
      onChainGrantId,
      signerAddress,
    };
  } catch (err: unknown) {
    throw new Error(formatWeb3Error(err));
  }
}

export async function executeLiveFundGrant(params: {
  contractAddress: string;
  onChainGrantId: number;
  totalAmountUsdc: number;
  onStatus?: (message: string) => void;
}): Promise<{
  txHash: string;
  blockNumber: number;
  approvalTxHash?: string;
  signerAddress: string;
}> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  try {
    await switchToArbitrumSepolia();
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    const signerAddress = await signer.getAddress();

    const scaledTotal = parseUnits(
      params.totalAmountUsdc.toFixed(2),
      ARBITRUM_SEPOLIA.usdcDecimals,
    );

    const usdc = new Contract(ARBITRUM_SEPOLIA.usdcAddress, ERC20_USDC_ABI, signer);
    const balance = (await usdc.balanceOf(signerAddress)) as bigint;
    if (balance < scaledTotal) {
      const have = formatUnits(balance, ARBITRUM_SEPOLIA.usdcDecimals);
      throw new Error(
        `Insufficient Arbitrum Sepolia USDC balance. Wallet ${signerAddress.slice(0, 6)}…${signerAddress.slice(-4)} holds ${have} USDC, but this grant requires ${params.totalAmountUsdc.toFixed(2)} USDC. Get free testnet USDC at faucet.circle.com.`,
      );
    }

    let approvalTxHash: string | undefined;
    const currentAllowance = (await usdc.allowance(signerAddress, params.contractAddress)) as bigint;
    if (currentAllowance < scaledTotal) {
      params.onStatus?.('Step 1/2: Confirm USDC spending approval in MetaMask...');
      const approveTx = await usdc.approve(params.contractAddress, scaledTotal);
      const approveReceipt = await approveTx.wait();
      approvalTxHash = approveReceipt.hash as string;
    }

    params.onStatus?.('Step 2/2: Confirm grant escrow deposit in MetaMask...');
    const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
    const tx = await escrow.fundGrant(params.onChainGrantId);
    const receipt = await tx.wait();

    return {
      txHash: receipt.hash as string,
      blockNumber: Number(receipt.blockNumber),
      approvalTxHash,
      signerAddress,
    };
  } catch (err: unknown) {
    throw new Error(formatWeb3Error(err));
  }
}

export async function executeLiveSubmitProof(params: {
  contractAddress: string;
  onChainGrantId: number;
  milestoneIndex: number;
  proofUri: string;
  summary: string;
  expectedProjectAdmin?: string;
}): Promise<{ txHash: string; blockNumber: number; signerAddress: string }> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  try {
    await switchToArbitrumSepolia();
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    const signerAddress = await signer.getAddress();

    if (
      params.expectedProjectAdmin &&
      signerAddress.toLowerCase() !== params.expectedProjectAdmin.toLowerCase()
    ) {
      throw new Error(
        `Connected wallet (${signerAddress.slice(0, 6)}…${signerAddress.slice(-4)}) does not match this grant's Project Admin (${params.expectedProjectAdmin.slice(0, 6)}…${params.expectedProjectAdmin.slice(-4)}). Switch accounts in MetaMask to submit proof.`,
      );
    }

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
      signerAddress,
    };
  } catch (err: unknown) {
    throw new Error(formatWeb3Error(err));
  }
}

export async function executeLiveApproveAndRelease(params: {
  contractAddress: string;
  onChainGrantId: number;
  milestoneIndex: number;
  expectedVerifier?: string;
}): Promise<{ txHash: string; blockNumber: number; signerAddress: string }> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  try {
    await switchToArbitrumSepolia();
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    const signerAddress = await signer.getAddress();

    if (
      params.expectedVerifier &&
      signerAddress.toLowerCase() !== params.expectedVerifier.toLowerCase()
    ) {
      throw new Error(
        `Connected wallet (${signerAddress.slice(0, 6)}…${signerAddress.slice(-4)}) does not match the assigned Verifier (${params.expectedVerifier.slice(0, 6)}…${params.expectedVerifier.slice(-4)}). Switch accounts in MetaMask to approve.`,
      );
    }

    const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
    const tx = await escrow.approveAndRelease(params.onChainGrantId, params.milestoneIndex);
    const receipt = await tx.wait();
    return {
      txHash: receipt.hash as string,
      blockNumber: Number(receipt.blockNumber),
      signerAddress,
    };
  } catch (err: unknown) {
    throw new Error(formatWeb3Error(err));
  }
}

export async function executeLiveWithdrawFunds(params: {
  contractAddress: string;
  onChainGrantId: number;
  expectedProjectAdmin?: string;
}): Promise<{ txHash: string; blockNumber: number; signerAddress: string }> {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error('Browser wallet not connected.');

  try {
    await switchToArbitrumSepolia();
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    const signerAddress = await signer.getAddress();

    if (
      params.expectedProjectAdmin &&
      signerAddress.toLowerCase() !== params.expectedProjectAdmin.toLowerCase()
    ) {
      throw new Error(
        `Connected wallet (${signerAddress.slice(0, 6)}…${signerAddress.slice(-4)}) does not match this grant's Project Admin (${params.expectedProjectAdmin.slice(0, 6)}…${params.expectedProjectAdmin.slice(-4)}). Switch accounts in MetaMask to withdraw.`,
      );
    }

    const escrow = new Contract(params.contractAddress, GRANT_ESCROW_ABI, signer);
    const tx = await escrow.withdrawFunds(params.onChainGrantId);
    const receipt = await tx.wait();
    return {
      txHash: receipt.hash as string,
      blockNumber: Number(receipt.blockNumber),
      signerAddress,
    };
  } catch (err: unknown) {
    throw new Error(formatWeb3Error(err));
  }
}
