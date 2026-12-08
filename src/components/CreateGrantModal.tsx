import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ARBITRUM_SEPOLIA } from '../contracts/grantEscrow';
import { DEMO_ACCOUNTS } from '../data/seedGrants';
import { formatUsdc, truncateAddress } from '../utils/format';

export interface CreateGrantInput {
  title: string;
  summary: string;
  region: string;
  sector: string;
  nonprofitName: string;
  nonprofitAddress: string;
  verifierName: string;
  verifierAddress: string;
  milestones: Array<{
    title: string;
    criteria: string;
    amountUsdc: number;
  }>;
}

interface CreateGrantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: CreateGrantInput) => Promise<void>;
  donorAvailableUsdc: number;
  executionMode: 'sandbox' | 'live';
}

interface MilestoneDraft {
  id: string;
  title: string;
  criteria: string;
  amount: string;
}

export function CreateGrantModal({
  isOpen,
  onClose,
  onSubmit,
  donorAvailableUsdc,
  executionMode,
}: CreateGrantModalProps) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [region, setRegion] = useState('');
  const [sector, setSector] = useState('Primary Education');
  const [nonprofitName, setNonprofitName] = useState(DEMO_ACCOUNTS.nonprofit.organization);
  const [nonprofitAddress, setNonprofitAddress] = useState(DEMO_ACCOUNTS.nonprofit.address);
  const [verifierName, setVerifierName] = useState(DEMO_ACCOUNTS.verifier.organization);
  const [verifierAddress, setVerifierAddress] = useState(DEMO_ACCOUNTS.verifier.address);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    {
      id: 'draft-1',
      title: 'Site preparation & foundation completed',
      criteria: 'Signed municipal permit and geo-tagged completion report.',
      amount: '25000',
    },
    {
      id: 'draft-2',
      title: 'First 100 beneficiaries enrolled',
      criteria: 'Audited intake registry verified by local partner.',
      amount: '25000',
    },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const totalAmount = milestones.reduce((sum, m) => {
    const num = Number(m.amount);
    return sum + (Number.isFinite(num) && num > 0 ? num : 0);
  }, 0);

  const handleAddMilestone = () => {
    setMilestones((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}`,
        title: '',
        criteria: '',
        amount: '15000',
      },
    ]);
  };

  const handleRemoveMilestone = (id: string) => {
    if (milestones.length <= 1) return;
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  };

  const handleUpdateMilestone = (
    id: string,
    field: keyof Omit<MilestoneDraft, 'id'>,
    value: string,
  ) => {
    setMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m)),
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !summary.trim() || !region.trim()) {
      setError('Please complete the grant title, region, and program summary.');
      return;
    }

    if (
      !/^0x[a-fA-F0-9]{40}$/.test(nonprofitAddress.trim()) ||
      !/^0x[a-fA-F0-9]{40}$/.test(verifierAddress.trim())
    ) {
      setError('Nonprofit and verifier addresses must be valid 42-character Arbitrum addresses.');
      return;
    }

    const parsedMilestones = milestones.map((m) => ({
      title: m.title.trim(),
      criteria: m.criteria.trim(),
      amountUsdc: Number(m.amount),
    }));

    if (
      parsedMilestones.some(
        (m) => !m.title || !m.criteria || !Number.isFinite(m.amountUsdc) || m.amountUsdc <= 0,
      )
    ) {
      setError('Every milestone requires a title, verification criteria, and positive USDC amount.');
      return;
    }

    if (executionMode === 'sandbox' && totalAmount > donorAvailableUsdc) {
      setError(
        `Total escrow (${formatUsdc(totalAmount)}) exceeds demo foundation balance (${formatUsdc(donorAvailableUsdc)}).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        summary: summary.trim(),
        region: region.trim(),
        sector,
        nonprofitName: nonprofitName.trim() || 'Partner Nonprofit',
        nonprofitAddress: nonprofitAddress.trim(),
        verifierName: verifierName.trim() || 'Independent Verifier',
        verifierAddress: verifierAddress.trim(),
        milestones: parsedMilestones,
      });
      setTitle('');
      setSummary('');
      setRegion('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fund grant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-grant-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl my-8 overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 id="create-grant-title" className="font-serif text-2xl font-medium text-slate-900">
              Create & Fund New Grant
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Escrows official Arbitrum Sepolia USDC ({truncateAddress(ARBITRUM_SEPOLIA.usdcAddress)}) across verifiable milestone tranches.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create grant dialog"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Program Details */}
          <div className="space-y-4">
            <div>
              <label htmlFor="grant-title" className="block text-xs font-medium text-slate-700">
                Grant Title
              </label>
              <input
                id="grant-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Rift Valley Girls Science Laboratory"
                className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="grant-region" className="block text-xs font-medium text-slate-700">
                  Geographic Region
                </label>
                <input
                  id="grant-region"
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="e.g., Nakuru County, Kenya"
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>

              <div>
                <label htmlFor="grant-sector" className="block text-xs font-medium text-slate-700">
                  Program Sector
                </label>
                <select
                  id="grant-sector"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                >
                  <option value="Primary Education">Primary Education</option>
                  <option value="Water & Sanitation">Water & Sanitation</option>
                  <option value="Maternal Health">Maternal Health</option>
                  <option value="Rural Electrification">Rural Electrification</option>
                  <option value="Agricultural Resilience">Agricultural Resilience</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="grant-summary" className="block text-xs font-medium text-slate-700">
                Grant Purpose & Scope
              </label>
              <textarea
                id="grant-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe the concrete capital deployment goals and beneficiary outcomes."
                className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              />
            </div>
          </div>

          {/* Counterparty Wallets */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="np-name" className="block text-xs font-medium text-slate-700">
                Nonprofit Recipient
              </label>
              <input
                id="np-name"
                type="text"
                value={nonprofitName}
                onChange={(e) => setNonprofitName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              />
              <input
                type="text"
                value={nonprofitAddress}
                onChange={(e) => setNonprofitAddress(e.target.value)}
                aria-label="Nonprofit wallet address"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="ver-name" className="block text-xs font-medium text-slate-700">
                Independent Verifier
              </label>
              <input
                id="ver-name"
                type="text"
                value={verifierName}
                onChange={(e) => setVerifierName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              />
              <input
                type="text"
                value={verifierAddress}
                onChange={(e) => setVerifierAddress(e.target.value)}
                aria-label="Verifier wallet address"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700"
              />
            </div>
          </div>

          {/* Milestone Schedule Builder */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Milestone Tranches</h3>
                <p className="text-xs text-slate-500">
                  Funds remain locked until nonprofit proof is approved by the verifier.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddMilestone}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Tranche
              </button>
            </div>

            <div className="space-y-3">
              {milestones.map((m, idx) => (
                <div
                  key={m.id}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-medium text-slate-600">
                      Tranche {String(idx + 1).padStart(2, '0')}
                    </span>
                    {milestones.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMilestone(m.id)}
                        aria-label={`Remove tranche ${idx + 1}`}
                        className="text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={m.title}
                        onChange={(e) => handleUpdateMilestone(m.id, 'title', e.target.value)}
                        placeholder="Milestone deliverable (e.g., School built)"
                        aria-label={`Milestone ${idx + 1} title`}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                      />
                    </div>
                    <div>
                      <div className="relative">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={m.amount}
                          onChange={(e) => handleUpdateMilestone(m.id, 'amount', e.target.value)}
                          aria-label={`Milestone ${idx + 1} amount in USDC`}
                          className="w-full pl-3 pr-14 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                          USDC
                        </span>
                      </div>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={m.criteria}
                    onChange={(e) => handleUpdateMilestone(m.id, 'criteria', e.target.value)}
                    placeholder="Verification criteria required for verifier sign-off"
                    aria-label={`Milestone ${idx + 1} verification criteria`}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Escrow Total Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">Total Escrow Deposit</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-950">
                {formatUsdc(totalAmount)}
              </div>
              {executionMode === 'sandbox' && (
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Foundation balance: {formatUsdc(donorAvailableUsdc)}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || totalAmount <= 0}
                className="px-5 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? 'Funding Escrow...' : 'Approve USDC & Fund Grant'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
