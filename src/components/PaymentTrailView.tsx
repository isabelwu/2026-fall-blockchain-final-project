import { useState } from 'react';
import { ArrowUpRight, Download, Search } from 'lucide-react';
import type { OnChainEvent, OnChainEventType } from '../types/grant';
import {
  arbiscanTxUrl,
  formatDateTime,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

interface PaymentTrailViewProps {
  title: string;
  description: string;
  events: OnChainEvent[];
  isLiveMode: boolean;
  onSelectGrantAndView: (grantId: string) => void;
}

type EventFilter = 'ALL' | OnChainEventType;

export function PaymentTrailView({
  title,
  description,
  events,
  isLiveMode,
  onSelectGrantAndView,
}: PaymentTrailViewProps) {
  const [typeFilter, setTypeFilter] = useState<EventFilter>('ALL');
  const [query, setQuery] = useState('');

  const filtered = events.filter((ev) => {
    if (typeFilter !== 'ALL' && ev.type !== typeFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        ev.grantTitle.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.txHash.toLowerCase().includes(q) ||
        ev.actorName.toLowerCase().includes(q) ||
        ev.actorAddress.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExportCsv = () => {
    const headers = [
      'Timestamp',
      'Source',
      'Block',
      'Event',
      'Grant ID',
      'Grant Title',
      'Amount USDC',
      'Actor',
      'Actor Address',
      'Summary',
      'Transaction Hash',
    ];
    const rows = filtered.map((ev) => [
      ev.timestamp,
      ev.isPlaceholder ? 'PLACEHOLDER_DEMO' : 'ARBITRUM_SEPOLIA_LIVE',
      String(ev.blockNumber),
      ev.type,
      String(ev.onChainGrantId),
      `"${ev.grantTitle.replace(/"/g, '""')}"`,
      ev.amountUsdc !== undefined ? ev.amountUsdc.toFixed(2) : '',
      `"${ev.actorName.replace(/"/g, '""')}"`,
      ev.actorAddress,
      `"${ev.summary.replace(/"/g, '""')}"`,
      ev.txHash,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isLiveMode
      ? 'clearwater-arbitrum-sepolia-live-trail.csv'
      : 'clearwater-demo-sandbox-trail.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#DDE5E1]">
        <div>
          <h1 className="text-3xl font-bold text-[#0F3D2E]">{title}</h1>
          <p className="mt-2 text-sm text-[#4A6158] max-w-2xl">{description}</p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F3D2E] bg-white border border-[#C9D6D0] rounded-lg hover:bg-[#F2F7F4] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Download CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter events by type"
          className="inline-flex items-center p-1 bg-[#E9EFEC] rounded-lg border border-[#D8E2DD] overflow-x-auto max-w-full"
        >
          {(
            [
              { key: 'ALL', label: 'All Events' },
              { key: 'GRANT_PROPOSED', label: 'Proposals' },
              { key: 'GRANT_FUNDED', label: 'Funded' },
              { key: 'PROOF_SUBMITTED', label: 'Proofs' },
              { key: 'TRANCHE_RELEASED', label: 'Approved' },
              { key: 'FUNDS_WITHDRAWN', label: 'Withdrawn' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={typeFilter === tab.key}
              onClick={() => setTypeFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === tab.key
                  ? 'bg-white text-[#0F3D2E] shadow-xs'
                  : 'text-[#4A6158] hover:text-[#0F3D2E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-[#5F786D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by grant, address, or tx hash..."
            aria-label="Search payment trail"
            className="pl-10 pr-3.5 py-2 text-sm bg-white border border-[#D5DFDA] rounded-lg text-[#10231C] placeholder:text-[#6B8278] w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-[#DDE5E1] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="text-base font-bold text-[#0F3D2E]">
              {isLiveMode && events.length === 0
                ? 'No Arbitrum Sepolia transactions recorded yet'
                : 'No records match the current filter'}
            </div>
            <p className="text-sm text-[#4A6158] max-w-md mx-auto">
              {isLiveMode && events.length === 0
                ? 'Every live grant proposal, USDC funding deposit, proof submission, verification approval, and withdrawal executed on your deployed contract will appear here with clickable Arbiscan links.'
                : 'Adjust your search query or event filter to inspect all entries.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6ECE9] text-xs font-semibold text-[#4A6158] bg-[#F5F7F6]">
                  <th className="py-3 px-5 font-semibold">Timestamp & Block</th>
                  <th className="py-3 px-4 font-semibold">Event</th>
                  <th className="py-3 px-4 font-semibold">Grant & Activity</th>
                  <th className="py-3 px-4 font-semibold">Signer</th>
                  <th className="py-3 px-4 font-semibold text-right">USDC Amount</th>
                  <th className="py-3 px-5 font-semibold text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE9] text-xs">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F7FAF8] transition-colors">
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="text-[#10231C] tabular-nums">
                        {formatDateTime(ev.timestamp)}
                      </div>
                      <div className="font-mono text-[#5A7066] tabular-nums mt-0.5">
                        Block #{ev.blockNumber.toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-semibold">
                      {ev.type === 'CONTRACT_DEPLOYED' && (
                        <span className="text-[#0F3D2E]">Contract Deployed</span>
                      )}
                      {ev.type === 'TRANCHE_RELEASED' && (
                        <span className="text-[#16523E]">Tranche Approved</span>
                      )}
                      {ev.type === 'FUNDS_WITHDRAWN' && (
                        <span className="text-[#0F3D2E]">Funds Withdrawn</span>
                      )}
                      {ev.type === 'PROOF_SUBMITTED' && (
                        <span className="text-[#C8501B]">Proof Submitted</span>
                      )}
                      {ev.type === 'GRANT_FUNDED' && (
                        <span className="text-[#10231C]">Grant Funded</span>
                      )}
                      {ev.type === 'GRANT_PROPOSED' && (
                        <span className="text-[#4A6158]">Grant Proposed</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      {ev.type === 'CONTRACT_DEPLOYED' ? (
                        <div className="font-semibold text-[#0F3D2E]">{ev.grantTitle}</div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectGrantAndView(ev.grantId)}
                          className="font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline-offset-2 hover:underline text-left cursor-pointer"
                        >
                          #{ev.onChainGrantId} · {ev.grantTitle}
                        </button>
                      )}
                      <div className="text-[#4A6158] mt-0.5">{ev.summary}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-[#10231C] font-medium">{ev.actorName}</div>
                      <div className="font-mono text-[#5A7066] mt-0.5">
                        {truncateAddress(ev.actorAddress, 6, 4)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#10231C] whitespace-nowrap">
                      {ev.amountUsdc !== undefined ? formatUsdc(ev.amountUsdc) : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {ev.isPlaceholder ? (
                        <span className="font-medium text-[#9A3412]">
                          Placeholder (not on-chain)
                        </span>
                      ) : (
                        <a
                          href={arbiscanTxUrl(ev.txHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2"
                        >
                          Arbiscan {truncateAddress(ev.txHash, 6, 4)}
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
