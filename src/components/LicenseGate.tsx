import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, KeyRound, Loader2, X } from 'lucide-react';
import type { PolarLicenseStatus } from '../types/ledger';

interface LicenseGateProps {
  licenseKey: string;
  licenseStatus: PolarLicenseStatus | null;
  trialExhausted: boolean;
  pagesNeeded?: number;
  freePagesRemaining: number;
  starterCheckoutUrl: string;
  proCheckoutUrl: string;
  onApplyLicense: (key: string, status: PolarLicenseStatus) => void;
  onClearLicense: () => void;
}

export const LicenseGate: React.FC<LicenseGateProps> = ({
  licenseKey,
  licenseStatus,
  trialExhausted,
  pagesNeeded,
  freePagesRemaining,
  starterCheckoutUrl,
  proCheckoutUrl,
  onApplyLicense,
  onClearLicense,
}) => {
  const [inputKey, setInputKey] = useState(licenseKey);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputKey.trim();
    if (!trimmed) {
      setErrorMsg('Enter your Polar.sh license key to validate.');
      return;
    }

    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/validate-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: trimmed }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        usage?: number;
        limitUsage?: number | null;
        remainingUsage?: number | null;
        expiresAt?: string | null;
        error?: string;
      };

      if (!res.ok || !data.valid) {
        setErrorMsg(data.error ?? 'Could not validate license key.');
        return;
      }

      onApplyLicense(trimmed, {
        key: trimmed,
        valid: true,
        usage: data.usage,
        limitUsage: data.limitUsage,
        remainingUsage: data.remainingUsage,
        expiresAt: data.expiresAt,
      });
    } catch {
      setErrorMsg('Network error reaching license validation service.');
    } finally {
      setChecking(false);
    }
  };

  if (licenseStatus?.valid) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Polar.sh License Active
            </span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-mono">
              {licenseStatus.key.slice(0, 10)}••••
            </span>
            {typeof licenseStatus.remainingUsage === 'number' && (
              <>
                <span className="mx-1.5 text-slate-400">·</span>
                <span className="font-medium text-emerald-800">
                  {licenseStatus.remainingUsage} pages remaining this cycle
                </span>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setInputKey('');
            onClearLicense();
          }}
          className="inline-flex items-center gap-1 self-start text-xs font-medium text-slate-600 hover:text-slate-900 sm:self-auto"
        >
          <X className="h-3.5 w-3.5" />
          Remove key
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl space-y-1">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-600" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              {trialExhausted
                ? 'Free 5-page trial complete — activate with Polar.sh'
                : pagesNeeded && pagesNeeded > freePagesRemaining
                  ? `This ${pagesNeeded}-page file exceeds your ${freePagesRemaining} free page${freePagesRemaining === 1 ? '' : 's'} remaining`
                  : 'Have a Polar.sh License Key?'}
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            Paste your Polar.sh License Key to unlock paid page conversions, or
            choose a monthly plan below. Cancel anytime with no annual lock-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {starterCheckoutUrl ? (
            <a
              href={starterCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              Starter ($29/mo)
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                setErrorMsg(
                  'Checkout URL unavailable: VITE_POLAR_STARTER_CHECKOUT_URL is empty. Configure it in your environment variables.',
                )
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              Starter ($29/mo)
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {proCheckoutUrl ? (
            <a
              href={proCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Firm Pro ($99/mo)
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                setErrorMsg(
                  'Checkout URL unavailable: VITE_POLAR_PRO_CHECKOUT_URL is empty. Configure it in your environment variables.',
                )
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Firm Pro ($99/mo)
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={handleValidate}
        className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={inputKey}
          onChange={(e) => setInputKey(e.target.value)}
          placeholder="Enter Polar.sh License Key (e.g. LV-XXXX-XXXX-XXXX)"
          aria-label="Polar.sh License Key"
          className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
        <button
          type="submit"
          disabled={checking}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-900 transition-colors hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Verify License Key
        </button>
      </form>

      {errorMsg && (
        <p className="mt-2 text-xs font-medium text-red-700" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
};
