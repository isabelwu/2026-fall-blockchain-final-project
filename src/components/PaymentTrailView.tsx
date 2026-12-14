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
      ? 'impactrail-arbitrum-sepolia-live-trail.csv'
      : 'impactrail-demo-sandbox-trail.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#D6E3EC]">
        <div>
          <h1 className="text-3xl font-bold text-[#072B47]">{title}</h1>
          <p className="mt-2 text-sm text-[#476278] max-w-2xl">{description}</p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#072B47] bg-white border border-[#C0D3E0] rounded-lg hover:bg-[#EFF6FA] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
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
          className="inline-flex items-center p-1 bg-[#E6EFF5] rounded-lg border border-[#D1DFEA] overflow-x-auto max-w-full"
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
                  ? 'bg-white text-[#072B47] shadow-xs'
                  : 'text-[#476278] hover:text-[#072B47]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-[#5B758C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by grant, address, or tx hash..."
            aria-label="Search payment trail"
            className="pl-10 pr-3.5 py-2 text-sm bg-white border border-[#CEDCE7] rounded-lg text-[#0B2239] placeholder:text-[#627C92] w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-[#072B47]/20 focus:border-[#072B47]"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-[#D6E3EC] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="text-base font-bold text-[#072B47]">
              {isLiveMode && events.length === 0
                ? 'No Arbitrum Sepolia transactions recorded yet'
                : 'No records match the current filter'}
            </div>
            <p className="text-sm text-[#476278] max-w-md mx-auto">
              {isLiveMode && events.length === 0
                ? 'Every live grant proposal, USDC funding deposit, proof submission, verification approval, and withdrawal executed on your deployed contract will appear here with clickable Arbiscan links.'
                : 'Adjust your search query or event filter to inspect all entries.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3EDF4] text-xs font-semibold text-[#476278] bg-[#F4F8FA]">
                  <th className="py-3 px-5 font-semibold">Timestamp & Block</th>
                  <th className="py-3 px-4 font-semibold">Event</th>
                  <th className="py-3 px-4 font-semibold">Grant & Activity</th>
                  <th className="py-3 px-4 font-semibold">Signer</th>
                  <th className="py-3 px-4 font-semibold text-right">USDC Amount</th>
                  <th className="py-3 px-5 font-semibold text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EDF4] text-xs">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F3F8FB] transition-colors">
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="text-[#0B2239] tabular-nums">
                        {formatDateTime(ev.timestamp)}
                      </div>
                      <div className="font-mono text-[#567188] tabular-nums mt-0.5">
                        Block #{ev.blockNumber.toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-semibold">
                      {ev.type === 'CONTRACT_DEPLOYED' && (
                        <span className="text-[#072B47]">Contract Deployed</span>
                      )}
                      {ev.type === 'TRANCHE_RELEASED' && (
                        <span className="text-[#065F73]">Tranche Approved</span>
                      )}
                      {ev.type === 'FUNDS_WITHDRAWN' && (
                        <span className="text-[#072B47]">Funds Withdrawn</span>
                      )}
                      {ev.type === 'PROOF_SUBMITTED' && (
                        <span className="text-[#07825E]">Proof Submitted</span>
                      )}
                      {ev.type === 'GRANT_FUNDED' && (
                        <span className="text-[#0B2239]">Grant Funded</span>
                      )}
                      {ev.type === 'GRANT_PROPOSED' && (
                        <span className="text-[#476278]">Grant Proposed</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      {ev.type === 'CONTRACT_DEPLOYED' ? (
                        <div className="font-semibold text-[#072B47]">{ev.grantTitle}</div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectGrantAndView(ev.grantId)}
                          className="font-semibold text-[#072B47] hover:text-[#07825E] underline-offset-2 hover:underline text-left cursor-pointer"
                        >
                          #{ev.onChainGrantId} · {ev.grantTitle}
                        </button>
                      )}
                      <div className="text-[#476278] mt-0.5">{ev.summary}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-[#0B2239] font-medium">{ev.actorName}</div>
                      <div className="font-mono text-[#567188] mt-0.5">
                        {truncateAddress(ev.actorAddress, 6, 4)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B2239] whitespace-nowrap">
                      {ev.amountUsdc !== undefined ? formatUsdc(ev.amountUsdc) : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {ev.isPlaceholder ? (
                        <span className="font-medium text-[#B45309]">
                          Placeholder (not on-chain)
                        </span>
                      ) : (
                        <a
                          href={arbiscanTxUrl(ev.txHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#072B47] hover:text-[#07825E] underline underline-offset-2"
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
