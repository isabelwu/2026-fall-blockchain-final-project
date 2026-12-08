import { ARBITRUM_SEPOLIA } from '../contracts/grantEscrow';

export function formatUsdc(amount: number): string {
  return (
    amount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' USDC'
  );
}

export function formatUsdcCompact(amount: number): string {
  return (
    '$' +
    amount.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
  );
}

export function truncateAddress(address: string, start = 6, end = 4): string {
  if (!address || address.length <= start + end + 2) return address;
  return `${address.slice(0, start)}…${address.slice(-end)}`;
}

export function formatDateShort(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function arbiscanTxUrl(txHash: string): string {
  return `${ARBITRUM_SEPOLIA.explorerUrl}/tx/${txHash}`;
}

export function arbiscanAddressUrl(address: string): string {
  return `${ARBITRUM_SEPOLIA.explorerUrl}/address/${address}`;
}
