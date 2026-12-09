import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { DEMO_ACCOUNTS } from '../data/seedGrants';
import type { RoleWalletDirectory } from '../types/grant';
import { formatUsdc, truncateAddress } from '../utils/format';

export interface ProposeGrantInput {
  organizationName: string;
  title: string;
  summary: string;
  region: string;
  sector: string;
  verifierName: string;
  verifierAddress: string;
  milestones: Array<{
    title: string;
    criteria: string;
    amountUsdc: number;
  }>;
}

interface ProposeGrantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: ProposeGrantInput) => Promise<void>;
  organizationName: string;
  payoutAddress: string | null;
  connectedWalletAddress: string | null;
  roleWallets: RoleWalletDirectory;
  isLiveMode: boolean;
}

interface MilestoneDraft {
  id: string;
  title: string;
  criteria: string;
  amount: string;
}

export function ProposeGrantModal({
  isOpen,
  onClose,
  onSubmit,
  organizationName,
  payoutAddress,
  connectedWalletAddress,
  roleWallets,
  isLiveMode,
}: ProposeGrantModalProps) {
  const [orgNameInput, setOrgNameInput] = useState(organizationName);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [region, setRegion] = useState('');
  const [sector, setSector] = useState('Primary Education');
  const [verifierName, setVerifierName] = useState(
    isLiveMode ? 'Independent Verifier' : DEMO_ACCOUNTS.verifier.organization,
  );
  const [verifierAddress, setVerifierAddress] = useState('');
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-initialize sensible mode-specific defaults each time modal opens
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setOrgNameInput(isLiveMode ? '' : organizationName);
    setVerifierName(isLiveMode ? 'Independent Verifier' : DEMO_ACCOUNTS.verifier.organization);
    setVerifierAddress(
      isLiveMode
        ? (roleWallets.verifier ?? connectedWalletAddress ?? '')
        : DEMO_ACCOUNTS.verifier.address,
    );
    setMilestones([
      {
        id: 'prop-1',
        title: isLiveMode ? 'Phase 1 deliverable completed' : 'Site engineering & construction completed',
        criteria: isLiveMode
          ? 'Signed inspection report and geo-tagged site evidence.'
          : 'Municipal inspection certificate and geo-tagged site photographs.',
        amount: isLiveMode ? '1' : '22000',
      },
      {
        id: 'prop-2',
        title: isLiveMode ? 'Phase 2 program rollout verified' : 'Program launch & initial cohort enrolled',
        criteria: isLiveMode
          ? 'Verified beneficiary enrollment ledger.'
          : 'Signed beneficiary register verified by independent auditor.',
        amount: isLiveMode ? '1' : '18000',
      },
    ]);
  }, [isOpen, isLiveMode, organizationName, connectedWalletAddress, roleWallets.verifier]);

  if (!isOpen) return null;

  const totalAmount = milestones.reduce((sum, m) => {
    const num = Number(m.amount);
    return sum + (Number.isFinite(num) && num > 0 ? num : 0);
  }, 0);

  const handleAddMilestone = () => {
    setMilestones((prev) => [
      ...prev,
      {
        id: `prop-${Date.now()}`,
        title: '',
        criteria: '',
        amount: isLiveMode ? '1' : '15000',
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isLiveMode && !connectedWalletAddress) {
      setError('Connect your Project Admin MetaMask wallet before proposing an on-chain grant.');
      return;
    }

    const resolvedOrgName = isLiveMode
      ? orgNameInput.trim() || `Project ${truncateAddress(connectedWalletAddress ?? '')}`
      : organizationName;

    if (!title.trim() || !summary.trim() || !region.trim()) {
      setError('Complete the project title, geographic region, and program description.');
      return;
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(verifierAddress.trim())) {
      setError('Enter a valid 42-character Arbitrum Sepolia verifier wallet address.');
      return;
    }

    const parsed = milestones.map((m) => ({
      title: m.title.trim(),
      criteria: m.criteria.trim(),
      amountUsdc: Number(m.amount),
    }));

    if (
      parsed.some(
        (m) => !m.title || !m.criteria || !Number.isFinite(m.amountUsdc) || m.amountUsdc <= 0,
      )
    ) {
      setError('Each milestone requires a deliverable title, verification criteria, and positive USDC amount.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        organizationName: resolvedOrgName,
        title: title.trim(),
        summary: summary.trim(),
        region: region.trim(),
        sector,
        verifierName: verifierName.trim() || 'Independent Verifier',
        verifierAddress: verifierAddress.trim(),
        milestones: parsed,
      });
      setTitle('');
      setSummary('');
      setRegion('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to submit grant proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="propose-grant-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09261C]/50 p-4 overflow-y-auto"
    >
      <div className="bg-white border border-[#DDE5E1] rounded-xl w-full max-w-2xl my-8 overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-[#E6ECE9] flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#C8501B]">
              {isLiveMode
                ? 'Live Arbitrum Sepolia Transaction'
                : 'Demo Sandbox Proposal (Placeholder Data)'}
            </div>
            <h2 id="propose-grant-title" className="mt-0.5 text-2xl font-bold text-[#0F3D2E]">
              Propose Grant Request
            </h2>
            <p className="mt-1 text-xs text-[#4A6158]">
              {isLiveMode ? (
                payoutAddress ? (
                  <>
                    Signing as Project Admin wallet{' '}
                    <span className="font-mono font-semibold text-[#10231C]">
                      {truncateAddress(payoutAddress, 8, 6)}
                    </span>
                    . Only this wallet can submit milestone proofs and withdraw approved USDC.
                  </>
                ) : (
                  'Connect your Project Admin MetaMask wallet first to broadcast this proposal.'
                )
              ) : (
                `Submitting from ${organizationName} (${payoutAddress ? truncateAddress(payoutAddress) : ''}).`
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close propose grant dialog"
            className="p-1.5 text-[#4A6158] hover:text-[#0F3D2E] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="space-y-4">
            {isLiveMode && (
              <div>
                <label htmlFor="proposal-org-name" className="block text-xs font-semibold text-[#0F3D2E]">
                  Project Organization Name
                </label>
                <input
                  id="proposal-org-name"
                  type="text"
                  value={orgNameInput}
                  onChange={(e) => setOrgNameInput(e.target.value)}
                  placeholder="e.g., Rift Valley Education Trust"
                  className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
                />
              </div>
            )}

            <div>
              <label htmlFor="proposal-title" className="block text-xs font-semibold text-[#0F3D2E]">
                Project Title
              </label>
              <input
                id="proposal-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Nakuru Solar Borehole & Community Clinic"
                className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="proposal-region" className="block text-xs font-semibold text-[#0F3D2E]">
                  Location / Region
                </label>
                <input
                  id="proposal-region"
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="e.g., Nakuru County, Kenya"
                  className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
                />
              </div>

              <div>
                <label htmlFor="proposal-sector" className="block text-xs font-semibold text-[#0F3D2E]">
                  Sector
                </label>
                <select
                  id="proposal-sector"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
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
              <label htmlFor="proposal-summary" className="block text-xs font-semibold text-[#0F3D2E]">
                Project Description & Impact Plan
              </label>
              <textarea
                id="proposal-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Explain the community need, implementation plan, and measurable outcomes."
                className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#C9D6D0] rounded-lg text-[#10231C] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20 focus:border-[#0F3D2E]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E6ECE9] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="proposal-verifier-name" className="block text-xs font-semibold text-[#0F3D2E]">
                  Designated Independent Verifier
                </label>
                <input
                  id="proposal-verifier-name"
                  type="text"
                  value={verifierName}
                  onChange={(e) => setVerifierName(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs bg-white border border-[#C9D6D0] rounded-lg text-[#10231C]"
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="proposal-verifier-addr" className="block text-xs font-semibold text-[#0F3D2E]">
                    Verifier Wallet Address
                  </label>
                  <div className="flex items-center gap-2">
                    {connectedWalletAddress && (
                      <button
                        type="button"
                        onClick={() => setVerifierAddress(connectedWalletAddress)}
                        className="text-[11px] font-semibold text-[#C8501B] hover:text-[#AB4215] underline underline-offset-2 cursor-pointer"
                      >
                        Use current wallet
                      </button>
                    )}
                    {isLiveMode &&
                      roleWallets.verifier &&
                      roleWallets.verifier.toLowerCase() !==
                        connectedWalletAddress?.toLowerCase() && (
                        <button
                          type="button"
                          onClick={() => setVerifierAddress(roleWallets.verifier!)}
                          className="text-[11px] font-semibold text-[#0F3D2E] hover:text-[#C8501B] underline underline-offset-2 cursor-pointer"
                        >
                          Use saved Verifier
                        </button>
                      )}
                  </div>
                </div>
                <input
                  id="proposal-verifier-addr"
                  type="text"
                  value={verifierAddress}
                  onChange={(e) => setVerifierAddress(e.target.value)}
                  placeholder="0x... (Arbitrum Sepolia verifier address)"
                  className="mt-1.5 w-full px-3 py-2 text-xs font-mono bg-[#F5F7F6] border border-[#C9D6D0] rounded-lg text-[#10231C]"
                />
              </div>
            </div>
            {isLiveMode && (
              <p className="text-[11px] text-[#4A6158]">
                Assign whichever MetaMask address you will use in the Verifier role (it can be a third MetaMask account, your Donor account, or your current account). Only that address can execute <span className="font-mono">approveAndRelease()</span> on-chain.
              </p>
            )}
          </div>

          {/* Required Milestones Builder */}
          <div className="pt-4 border-t border-[#E6ECE9] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F3D2E]">
                  Required Milestones & Tranches
                </h3>
                <p className="text-xs text-[#4A6158]">
                  Specify each verifiable milestone and its requested USDC disbursement.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddMilestone}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] bg-white border border-[#C9D6D0] rounded-lg hover:bg-[#F2F7F4] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Milestone
              </button>
            </div>

            <div className="space-y-3">
              {milestones.map((m, idx) => (
                <div
                  key={m.id}
                  className="p-4 bg-[#F5F7F6] border border-[#DDE5E1] rounded-lg space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#0F3D2E]">
                      Milestone {String(idx + 1).padStart(2, '0')}
                    </span>
                    {milestones.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMilestone(m.id)}
                        aria-label={`Remove milestone ${idx + 1}`}
                        className="text-[#4A6158] hover:text-red-700 cursor-pointer"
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
                        placeholder="Milestone deliverable (e.g., Solar borehole operational)"
                        aria-label={`Milestone ${idx + 1} title`}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#C9D6D0] rounded-lg text-[#10231C]"
                      />
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={m.amount}
                        onChange={(e) => handleUpdateMilestone(m.id, 'amount', e.target.value)}
                        aria-label={`Milestone ${idx + 1} amount in USDC`}
                        className="w-full pl-3 pr-14 py-2 text-xs font-mono tabular-nums bg-white border border-[#C9D6D0] rounded-lg text-[#10231C]"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#4A6158]">
                        USDC
                      </span>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={m.criteria}
                    onChange={(e) => handleUpdateMilestone(m.id, 'criteria', e.target.value)}
                    placeholder="Evidence & verification criteria to unlock this tranche"
                    aria-label={`Milestone ${idx + 1} criteria`}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#C9D6D0] rounded-lg text-[#4A6158]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E6ECE9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#4A6158]">Total Funding Requested</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0F3D2E]">
                {formatUsdc(totalAmount)}
              </div>
            </div>

            <div className="flex items-center gap-3">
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
                disabled={submitting || totalAmount <= 0}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#C8501B] hover:bg-[#AB4215] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting
                  ? isLiveMode
                    ? 'Confirm in MetaMask...'
                    : 'Publishing Proposal...'
                  : 'Submit Grant Proposal'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
