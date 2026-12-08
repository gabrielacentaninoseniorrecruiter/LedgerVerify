import React, { useState } from 'react';
import { AlertCircle, ArrowRight, ChevronDown } from 'lucide-react';

interface PricingAndFaqProps {
  starterCheckoutUrl: string;
  proCheckoutUrl: string;
  onStartFreeTrial: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Can I cancel my Starter or Firm Pro subscription anytime?',
    a: 'Yes. Subscriptions can be canceled anytime with no annual lock-in, no cancellation penalties, and no phone calls required. Manage or cancel directly from your Polar.sh customer portal link in one click.',
  },
  {
    q: 'How does Zero-Storage Privacy protect client bank statements?',
    a: 'Uploaded PDFs and statement images are processed strictly in volatile server memory and immediately cleared the moment your verified spreadsheet is returned. LedgerVerify does not store files, OCR text, or transaction rows in any database.',
  },
  {
    q: 'Do I need an account or credit card for the 5-page free trial?',
    a: 'No. Every visitor can convert up to 5 statement pages completely free with no sign-up and no credit card. Your remaining free pages are tracked locally in your browser.',
  },
  {
    q: 'How does automatic math verification catch OCR misreads?',
    a: 'LedgerVerify checks every extracted row mathematically against the previous running balance (Opening Balance + Deposits - Withdrawals = Running Balance). Any row that does not tie out is highlighted in soft yellow so you can correct the number inline before exporting.',
  },
  {
    q: 'Which accounting formats are included in exports?',
    a: 'Every plan—including Free—supports Standard CSV, Excel-compatible UTF-8 BOM CSV, QuickBooks Online 3-column CSV, and Xero Bank Statement CSV, plus a one-click Flip +/- Signs toggle for credit card vs. checking statements.',
  },
  {
    q: 'How do Polar.sh License Keys work after I subscribe?',
    a: 'Immediately after checkout on Polar.sh, you receive a License Key. Paste that key into LedgerVerify to unlock your monthly page allowance across devices without creating a separate password.',
  },
];

export const PricingAndFaq: React.FC<PricingAndFaqProps> = ({
  starterCheckoutUrl,
  proCheckoutUrl,
  onStartFreeTrial,
}) => {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [missingEnvAlert, setMissingEnvAlert] = useState<string | null>(null);

  return (
    <>
      {/* How Math Verification Works */}
      <section
        id="verification"
        className="border-t border-slate-200 bg-slate-50/50 py-16 lg:py-20"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Built for bookkeepers who check every penny
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Raw OCR tools leave silent digit errors buried in hundreds of
              rows. LedgerVerify proves the math before you import into your
              general ledger.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-semibold text-slate-900">
                01. In-Memory Statement Parsing
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Upload multi-page PDFs or phone/scanner photos. Date,
                Description, Debit, Credit, and Running Balance are extracted in
                memory and immediately discarded.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-semibold text-slate-900">
                02. Row-by-Row Balance Proof
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Every transaction is verified against the running balance.
                Mismatches highlight in soft yellow for instant inline edits
                until the green 100% Balance Verified badge appears.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-semibold text-slate-900">
                03. One-Click Accounting Exports
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Flip +/- signs in one click for credit cards or checking
                accounts, then download clean Standard, Excel BOM, QuickBooks,
                or Xero CSV files.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Pricing */}
      <section id="pricing" className="border-t border-slate-200 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Simple monthly pricing with zero lock-in
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Try 5 pages free without creating an account. Upgrade when you
              need higher monthly volume—cancel anytime with no annual lock-in.
            </p>
          </div>

          {missingEnvAlert && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-yellow-50 px-4 py-3 text-xs font-medium text-amber-950"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" />
              <span>{missingEnvAlert}</span>
            </div>
          )}

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {/* Free Plan */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  For trying on a statement
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                  Free
                </h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                    $0
                  </span>
                  <span className="text-sm text-slate-500">
                    · No credit card
                  </span>
                </div>

                <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-sm text-slate-700">
                  <li className="flex items-center justify-between">
                    <span>Page allowance</span>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      5 pages total
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Account required</span>
                    <span className="font-medium text-slate-900">None</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Math verification</span>
                    <span className="font-medium text-emerald-700">Included</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>CSV exports (4 formats)</span>
                    <span className="font-medium text-emerald-700">Included</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Zero-storage memory clearing</span>
                    <span className="font-medium text-emerald-700">Included</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={onStartFreeTrial}
                className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Convert 5 Pages Free
              </button>
            </div>

            {/* Starter Plan */}
            <div className="flex flex-col justify-between rounded-xl border-2 border-emerald-600 bg-white p-6">
              <div>
                <div className="text-xs font-semibold text-emerald-700">
                  For solo bookkeepers &amp; founders
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                  Starter
                </h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                    $29
                  </span>
                  <span className="text-sm text-slate-500">/ month</span>
                </div>

                <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-sm text-slate-700">
                  <li className="flex items-center justify-between">
                    <span>Page allowance</span>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      150 pages / mo
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>License delivery</span>
                    <span className="font-medium text-slate-900">
                      Polar.sh Key
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>PDF &amp; image OCR</span>
                    <span className="font-medium text-emerald-700">Included</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>QuickBooks &amp; Xero CSV</span>
                    <span className="font-medium text-emerald-700">Included</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Cancellation policy</span>
                    <span className="font-medium text-slate-900">
                      Cancel anytime
                    </span>
                  </li>
                </ul>
              </div>

              {starterCheckoutUrl ? (
                <a
                  href={starterCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  Get Starter ($29/mo)
                  <ArrowRight className="h-4 w-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setMissingEnvAlert(
                      'Starter checkout URL is not configured: VITE_POLAR_STARTER_CHECKOUT_URL is empty. Add your Polar.sh Starter checkout URL to VITE_POLAR_STARTER_CHECKOUT_URL in your environment variables.',
                    )
                  }
                  className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  Get Starter ($29/mo)
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Firm Pro Plan */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-900 p-6 text-white">
              <div>
                <div className="text-xs font-medium text-emerald-400">
                  For accounting firms &amp; controllers
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-white">
                  Firm Pro
                </h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-mono text-3xl font-bold text-white tabular-nums">
                    $99
                  </span>
                  <span className="text-sm text-slate-300">/ month</span>
                </div>

                <ul className="mt-6 space-y-2.5 border-t border-slate-800 pt-5 text-sm text-slate-200">
                  <li className="flex items-center justify-between">
                    <span>Page allowance</span>
                    <span className="font-mono text-xs font-semibold text-white tabular-nums">
                      1,500 pages / mo
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Team license sharing</span>
                    <span className="font-medium text-white">Included</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Multi-page PDF extraction</span>
                    <span className="font-medium text-emerald-400">
                      Included
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>All 4 accounting exports</span>
                    <span className="font-medium text-emerald-400">
                      Included
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Cancellation policy</span>
                    <span className="font-medium text-white">
                      Cancel anytime
                    </span>
                  </li>
                </ul>
              </div>

              {proCheckoutUrl ? (
                <a
                  href={proCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  Get Firm Pro ($99/mo)
                  <ArrowRight className="h-4 w-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setMissingEnvAlert(
                      'Firm Pro checkout URL is not configured: VITE_POLAR_PRO_CHECKOUT_URL is empty. Add your Polar.sh Firm Pro checkout URL to VITE_POLAR_PRO_CHECKOUT_URL in your environment variables.',
                    )
                  }
                  className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  Get Firm Pro ($99/mo)
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Honest Billing & Privacy FAQ */}
      <section
        id="faq"
        className="border-t border-slate-200 bg-slate-50/50 py-16 lg:py-20"
      >
        <div className="mx-auto max-w-4xl px-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Honest billing &amp; privacy FAQ
          </h2>
          <p className="mt-2.5 text-base text-slate-600">
            Clear answers on subscriptions, cancellation, and how your financial
            data is handled.
          </p>

          <div className="mt-8 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFaqIndex(isOpen ? null : idx)
                    }
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-slate-50"
                  >
                    <span className="font-display text-sm font-semibold text-slate-900 sm:text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
};
