import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ApiError, api } from '../api';
import type { User } from '../types';

interface AccessRestrictedViewProps {
  user: User;
  initialServerError: string;
  onSwitchToMarketing: () => void;
}

export function AccessRestrictedView({
  user,
  initialServerError,
  onSwitchToMarketing,
}: AccessRestrictedViewProps) {
  const [probeResult, setProbeResult] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  async function testApiRejection() {
    setProbing(true);
    setProbeResult(null);
    try {
      await api.listCampaigns();
      setProbeResult('Unexpectedly allowed.');
    } catch (err) {
      if (err instanceof ApiError) {
        setProbeResult(`Server responded HTTP ${err.status}: ${err.message}`);
      } else {
        setProbeResult('Request blocked.');
      }
    } finally {
      setProbing(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl py-12 animate-fade-in">
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#FEF2F2] text-[#B91C1C]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-5 font-display text-[22px] font-semibold text-[#0F172A]">
          Planner Access Restricted
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
          You are signed in as{' '}
          <span className="font-medium text-[#0F172A]">{user.name}</span> (
          <span className="font-mono text-[12px]">{user.email}</span>) with the{' '}
          <span className="font-medium text-[#0F172A]">Admissions Advisor</span>{' '}
          role. Only Enrollment Marketing users can create, edit, approve, or launch campaigns.
        </p>

        <div className="mt-5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]">
          <div className="font-medium">Server enforcement response</div>
          <div className="mt-1 font-mono text-[12px]">
            {probeResult || `HTTP 403 Forbidden: ${initialServerError}`}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSwitchToMarketing}
            className="rounded-md bg-[#1E3A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#162B47]"
          >
            Switch to Marketing Account
          </button>
          <button
            type="button"
            disabled={probing}
            onClick={() => void testApiRejection()}
            className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50"
          >
            {probing ? 'Testing API…' : 'Verify API Returns 403'}
          </button>
        </div>
      </div>
    </div>
  );
}
