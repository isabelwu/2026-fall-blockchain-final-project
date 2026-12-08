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
  events: OnChainEvent[];
  onSelectGrantAndView: (grantId: string) => void;
}

type EventFilter = 'ALL' | OnChainEventType;

export function PaymentTrailView({ events, onSelectGrantAndView }: PaymentTrailViewProps) {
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
    link.download = 'clearwater-arbitrum-sepolia-payment-trail.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-serif text-3xl font-medium text-slate-900">
            Public Payment Trail
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl">
            Every grant escrow deposit, nonprofit proof submission, and verifier-approved USDC tranche release is recorded chronologically for public audit on Arbitrum Sepolia.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Download CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter on-chain events by type"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80 overflow-x-auto max-w-full"
        >
          {(
            [
              { key: 'ALL', label: 'All Events' },
              { key: 'GRANT_FUNDED', label: 'Grants Funded' },
              { key: 'PROOF_SUBMITTED', label: 'Proofs Submitted' },
              { key: 'TRANCHE_RELEASED', label: 'Tranches Released' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={typeFilter === tab.key}
              onClick={() => setTypeFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by grant, address, or tx hash..."
            aria-label="Search payment trail"
            className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-600">
            No on-chain records match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-5 font-medium">Timestamp & Block</th>
                  <th className="py-3 px-4 font-medium">Event</th>
                  <th className="py-3 px-4 font-medium">Grant & Activity</th>
                  <th className="py-3 px-4 font-medium">Signer</th>
                  <th className="py-3 px-4 font-medium text-right">USDC Amount</th>
                  <th className="py-3 px-5 font-medium text-right">Arbiscan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="text-slate-900 tabular-nums">
                        {formatDateTime(ev.timestamp)}
                      </div>
                      <div className="font-mono text-slate-500 tabular-nums mt-0.5">
                        Block #{ev.blockNumber.toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-medium">
                      {ev.type === 'TRANCHE_RELEASED' && (
                        <span className="text-emerald-800">Tranche Released</span>
                      )}
                      {ev.type === 'PROOF_SUBMITTED' && (
                        <span className="text-amber-800">Proof Submitted</span>
                      )}
                      {ev.type === 'GRANT_FUNDED' && (
                        <span className="text-slate-900">Grant Funded</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <button
                        type="button"
                        onClick={() => onSelectGrantAndView(ev.grantId)}
                        className="font-medium text-slate-900 hover:text-emerald-900 underline-offset-2 hover:underline text-left cursor-pointer"
                      >
                        #{ev.onChainGrantId} · {ev.grantTitle}
                      </button>
                      <div className="text-slate-600 mt-0.5">{ev.summary}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-slate-900">{ev.actorName}</div>
                      <div className="font-mono text-slate-500 mt-0.5">
                        {truncateAddress(ev.actorAddress, 6, 4)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {ev.amountUsdc !== undefined ? formatUsdc(ev.amountUsdc) : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono whitespace-nowrap">
                      <a
                        href={arbiscanTxUrl(ev.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-900 hover:underline underline-offset-2"
                      >
                        {truncateAddress(ev.txHash, 6, 4)}
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </a>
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
