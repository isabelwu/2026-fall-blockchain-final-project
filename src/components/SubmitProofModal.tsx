import { useState } from 'react';
import { X } from 'lucide-react';
import type { Grant, Milestone } from '../types/grant';
import { formatUsdc } from '../utils/format';

export interface SubmitProofInput {
  summary: string;
  outcomeMetric: string;
  ipfsCid: string;
  evidenceUrl: string;
}

interface SubmitProofModalProps {
  grant: Grant | null;
  milestone: Milestone | null;
  onClose: () => void;
  onSubmit: (grant: Grant, milestone: Milestone, input: SubmitProofInput) => Promise<void>;
}

export function SubmitProofModal({
  grant,
  milestone,
  onClose,
  onSubmit,
}: SubmitProofModalProps) {
  const [summary, setSummary] = useState('');
  const [outcomeMetric, setOutcomeMetric] = useState('');
  const [ipfsCid, setIpfsCid] = useState('QmClearwaterFieldAudit2026Evidence');
  const [evidenceUrl, setEvidenceUrl] = useState(
    'https://ipfs.io/ipfs/QmClearwaterFieldAudit2026Evidence',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!grant || !milestone) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!summary.trim() || !outcomeMetric.trim() || !ipfsCid.trim()) {
      setError(
        'Provide a deliverable summary, verifiable outcome metric, and IPFS CID or evidence URI.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(grant, milestone, {
        summary: summary.trim(),
        outcomeMetric: outcomeMetric.trim(),
        ipfsCid: ipfsCid.trim(),
        evidenceUrl: evidenceUrl.trim() || `https://ipfs.io/ipfs/${ipfsCid.trim()}`,
      });
      setSummary('');
      setOutcomeMetric('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit milestone proof.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-proof-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09261C]/50 p-4 overflow-y-auto"
    >
      <div className="bg-white border border-[#DDE5E1] rounded-xl w-full max-w-xl overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-[#E6ECE9] flex items-start justify-between gap-4">
          <div>
            <div className="text-xs text-[#4A6158]">
              Grant #{grant.onChainGrantId} · {grant.title} · Milestone {milestone.index + 1}
              {grant.isPlaceholder ? ' · Placeholder Demo' : ' · Live Arbitrum Sepolia'}
            </div>
            <h2 id="submit-proof-title" className="mt-1 text-xl font-bold text-[#0F3D2E]">
              Submit Milestone Completion Proof
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close submit proof dialog"
            className="p-1.5 text-[#4A6158] hover:text-[#0F3D2E] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="p-4 bg-[#F5F7F6] border border-[#DDE5E1] rounded-lg space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-bold text-[#10231C]">{milestone.title}</span>
              <span className="text-sm font-mono tabular-nums font-bold text-[#0F3D2E]">
                {formatUsdc(milestone.amountUsdc)}
              </span>
            </div>
            <p className="text-xs text-[#4A6158]">{milestone.criteria}</p>
          </div>

          <div>
            <label htmlFor="proof-metric" className="block text-xs font-semibold text-[#0F3D2E]">
              Verified Outcome Metric
            </label>
            <input
              id="proof-metric"
              type="text"
              value={outcomeMetric}
              onChange={(e) => setOutcomeMetric(e.target.value)}
              placeholder="e.g., 142 household taps installed and pressurized"
              className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
            />
          </div>

          <div>
            <label htmlFor="proof-summary" className="block text-xs font-semibold text-[#0F3D2E]">
              Field Completion Report
            </label>
            <textarea
              id="proof-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Detail how the milestone criteria were fulfilled, sign-offs collected, and beneficiary counts."
              className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="proof-cid" className="block text-xs font-semibold text-[#0F3D2E]">
                Evidence IPFS CID / Hash
              </label>
              <input
                id="proof-cid"
                type="text"
                value={ipfsCid}
                onChange={(e) => {
                  setIpfsCid(e.target.value);
                  setEvidenceUrl(`https://ipfs.io/ipfs/${e.target.value.trim()}`);
                }}
                className="mt-1.5 w-full px-3 py-2 text-xs font-mono bg-white border border-[#C9D6D0] rounded-lg text-[#10231C]"
              />
            </div>

            <div>
              <label htmlFor="proof-url" className="block text-xs font-semibold text-[#0F3D2E]">
                Supporting Document URI
              </label>
              <input
                id="proof-url"
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-xs font-mono bg-white border border-[#C9D6D0] rounded-lg text-[#4A6158]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E6ECE9] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-[#0F3D2E] bg-white border border-[#C9D6D0] rounded-lg hover:bg-[#F2F7F4] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting
                ? grant.isPlaceholder
                  ? 'Recording Placeholder Proof...'
                  : 'Confirm in MetaMask...'
                : 'Submit Proof to Verifier'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
