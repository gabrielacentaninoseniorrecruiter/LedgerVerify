import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  KeyRound,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { LedgerTable } from './components/LedgerTable';
import { LicenseGate } from './components/LicenseGate';
import { PricingAndFaq } from './components/PricingAndFaq';
import type { PolarLicenseStatus, StatementData } from './types/ledger';
import { createSampleStatement } from './utils/sampleStatement';

const FREE_PAGE_LIMIT = 5;
const STORAGE_KEY_PAGES = 'ledgerverify_free_pages_used';
const STORAGE_KEY_LICENSE = 'ledgerverify_polar_license_key';

function readStoredFreePagesUsed(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PAGES);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function readStoredLicenseKey(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY_LICENSE) ?? '';
  } catch {
    return '';
  }
}

const TEXT_EXTENSIONS = new Set(['.csv', '.tsv', '.txt', '.html', '.htm']);
const SPREADSHEET_EXTENSIONS = new Set(['.xlsx', '.xls']);
const DOCUMENT_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'text/tab-separated-values',
  'text/plain',
  'text/html',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx !== -1 ? name.slice(idx).toLowerCase() : '';
}

function isSupportedStatementFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (
    TEXT_EXTENSIONS.has(ext) ||
    SPREADSHEET_EXTENSIONS.has(ext) ||
    DOCUMENT_EXTENSIONS.has(ext)
  ) {
    return true;
  }
  return ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
}

async function detectPageCount(file: File): Promise<number> {
  const ext = getFileExtension(file.name);
  if (file.type !== 'application/pdf' && ext !== '.pdf') {
    return 1;
  }
  try {
    const buf = await file.arrayBuffer();
    const doc = await PDFDocument.load(buf, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return Math.max(1, doc.getPageCount());
  } catch {
    return 1;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file into memory.'));
    reader.readAsDataURL(file);
  });
}

function normalizeCheckoutUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}

export default function App() {
  const [freePagesUsed, setFreePagesUsed] = useState<number>(() =>
    readStoredFreePagesUsed(),
  );
  const [licenseKey, setLicenseKey] = useState<string>(() =>
    readStoredLicenseKey(),
  );
  const [licenseStatus, setLicenseStatus] = useState<PolarLicenseStatus | null>(
    null,
  );
  const [showLicenseBox, setShowLicenseBox] = useState(false);

  const [starterCheckoutUrl, setStarterCheckoutUrl] = useState<string>(() =>
    normalizeCheckoutUrl(
      import.meta.env.VITE_POLAR_STARTER_CHECKOUT_URL as string | undefined,
    ),
  );
  const [proCheckoutUrl, setProCheckoutUrl] = useState<string>(() =>
    normalizeCheckoutUrl(
      import.meta.env.VITE_POLAR_PRO_CHECKOUT_URL as string | undefined,
    ),
  );

  const [statement, setStatement] = useState<StatementData | null>(null);
  const [zeroStorageCleared, setZeroStorageCleared] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pagesNeededPrompt, setPagesNeededPrompt] = useState<number | undefined>(
    undefined,
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const converterSectionRef = useRef<HTMLElement | null>(null);

  const freePagesRemaining = Math.max(0, FREE_PAGE_LIMIT - freePagesUsed);
  const trialExhausted = freePagesRemaining === 0;

  // Hydrate runtime Polar checkout URLs from /api/config if configured via runtime secrets
  useEffect(() => {
    let active = true;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            starterCheckoutUrl?: string;
            proCheckoutUrl?: string;
          } | null,
        ) => {
          if (!active || !data) return;
          const runtimeStarter = normalizeCheckoutUrl(data.starterCheckoutUrl);
          const runtimePro = normalizeCheckoutUrl(data.proCheckoutUrl);
          if (runtimeStarter) setStarterCheckoutUrl(runtimeStarter);
          if (runtimePro) setProCheckoutUrl(runtimePro);
        },
      )
      .catch(() => {
        // Ignore config fetch error; build-time import.meta.env values remain active
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_PAGES, String(freePagesUsed));
    } catch {
      // Ignore storage write restriction
    }
  }, [freePagesUsed]);

  // If a license key was previously stored in localStorage, revalidate silently on load
  useEffect(() => {
    if (!licenseKey) return;
    let active = true;
    fetch('/api/validate-license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey }),
    })
      .then((res) => res.json())
      .then(
        (data: {
          valid?: boolean;
          usage?: number;
          limitUsage?: number | null;
          remainingUsage?: number | null;
          expiresAt?: string | null;
        }) => {
          if (!active) return;
          if (data.valid) {
            setLicenseStatus({
              key: licenseKey,
              valid: true,
              usage: data.usage,
              limitUsage: data.limitUsage,
              remainingUsage: data.remainingUsage,
              expiresAt: data.expiresAt,
            });
          }
        },
      )
      .catch(() => {
        // Silent background check
      });
    return () => {
      active = false;
    };
  }, [licenseKey]);

  const scrollToConverter = useCallback(() => {
    converterSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleApplyLicense = (key: string, status: PolarLicenseStatus) => {
    setLicenseKey(key);
    setLicenseStatus(status);
    setErrorBanner(null);
    setPagesNeededPrompt(undefined);
    try {
      window.localStorage.setItem(STORAGE_KEY_LICENSE, key);
    } catch {
      // Ignore
    }
  };

  const handleClearLicense = () => {
    setLicenseKey('');
    setLicenseStatus(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY_LICENSE);
    } catch {
      // Ignore
    }
  };

  const handleFile = async (file: File) => {
    setErrorBanner(null);
    setPagesNeededPrompt(undefined);

    if (!isSupportedStatementFile(file)) {
      setErrorBanner(
        'Unsupported file type. Please upload a .csv, .tsv, .txt, .html, .xlsx, .xls, .pdf, .png, .jpg, .jpeg, or .webp bank statement.',
      );
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorBanner(
        'File exceeds 10 MB limit. Please upload a smaller statement or compressed scan.',
      );
      return;
    }

    const ext = getFileExtension(file.name);
    const isDelimitedText =
      TEXT_EXTENSIONS.has(ext) ||
      file.type === 'text/csv' ||
      file.type === 'application/csv' ||
      file.type === 'text/tab-separated-values' ||
      file.type === 'text/plain' ||
      file.type === 'text/html';

    const pageCount = await detectPageCount(file);

    const hasValidLicense = Boolean(licenseStatus?.valid && licenseKey);
    if (!hasValidLicense && pageCount > freePagesRemaining) {
      setPagesNeededPrompt(pageCount);
      setShowLicenseBox(true);
      setErrorBanner(
        freePagesRemaining === 0
          ? 'You have used all 5 free trial pages. Enter a Polar.sh License Key or choose Starter ($29/mo) or Firm Pro ($99/mo) to continue.'
          : `This ${pageCount}-page document requires more than your ${freePagesRemaining} remaining free trial page${freePagesRemaining === 1 ? '' : 's'}. Enter a Polar.sh License Key to convert it.`,
      );
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    setIsProcessing(true);
    setProcessingLabel(
      isDelimitedText || SPREADSHEET_EXTENSIONS.has(ext)
        ? 'Parsing spreadsheet rows in memory & verifying running balances...'
        : `Extracting ${pageCount} page${pageCount === 1 ? '' : 's'} in memory & verifying running balances...`,
    );

    let base64Payload = '';
    let textPayload = '';
    try {
      if (isDelimitedText) {
        textPayload = await file.text();
      } else {
        base64Payload = await fileToBase64(file);
      }

      const res = await fetch('/api/extract-statement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isDelimitedText
            ? { textContent: textPayload }
            : { fileBase64: base64Payload }),
          mimeType: file.type,
          fileName: file.name,
          freePagesRemaining,
          licenseKey: hasValidLicense ? licenseKey : undefined,
        }),
      });

      // Immediately release client-side payload & file input
      base64Payload = '';
      textPayload = '';
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      const data = (await res.json()) as {
        statement?: {
          bankName: string;
          accountMask: string;
          statementPeriod: string;
          currency: string;
          openingBalance: number;
          closingBalance: number;
          pageCount: number;
          transactions: Array<{
            date: string;
            description: string;
            debit: number;
            credit: number;
            balance: number;
          }>;
        };
        licenseUsage?: {
          status?: string;
          usage?: number;
          limitUsage?: number | null;
          remainingUsage?: number | null;
          expiresAt?: string | null;
        } | null;
        zeroStorageCleared?: boolean;
        error?: string;
        code?: string;
      };

      if (!res.ok || !data.statement) {
        if (data.code === 'TRIAL_LIMIT_REACHED' || data.code === 'LICENSE_INVALID') {
          setShowLicenseBox(true);
          setPagesNeededPrompt(pageCount);
        }
        setErrorBanner(data.error ?? 'Could not extract statement rows.');
        return;
      }

      const hydrated: StatementData = {
        ...data.statement,
        transactions: data.statement.transactions.map((tx, i) => ({
          id: `tx-${Date.now()}-${i}`,
          ...tx,
        })),
      };

      if (!hasValidLicense) {
        setFreePagesUsed((prev) =>
          Math.min(FREE_PAGE_LIMIT, prev + hydrated.pageCount),
        );
      } else if (data.licenseUsage && licenseStatus) {
        setLicenseStatus({
          ...licenseStatus,
          usage: data.licenseUsage.usage,
          limitUsage: data.licenseUsage.limitUsage,
          remainingUsage: data.licenseUsage.remainingUsage,
          expiresAt: data.licenseUsage.expiresAt,
        });
      }

      setStatement(hydrated);
      setZeroStorageCleared(Boolean(data.zeroStorageCleared ?? true));
    } catch {
      base64Payload = '';
      setErrorBanner('Upload failed. Please check your connection and try again.');
    } finally {
      base64Payload = '';
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setIsProcessing(false);
      setProcessingLabel('');
    }
  };

  const handleClearAndReset = () => {
    setStatement(null);
    setZeroStorageCleared(false);
    setErrorBanner(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <img
              src="/logo.png"
              alt="LedgerVerify logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-md object-contain shrink-0"
            />
            <span>LedgerVerify</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#converter"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Converter
            </a>
            <a
              href="#verification"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Verification
            </a>
            <a
              href="#pricing"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={scrollToConverter}
              className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              Convert Statement
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero & Interactive Statement Converter Workspace */}
        <section
          id="converter"
          ref={converterSectionRef}
          className="mx-auto max-w-6xl px-6 pb-16 pt-10 lg:pt-14"
        >
          <div className="max-w-3xl">
            {/* Prominent Zero-Storage Privacy Badge */}
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                Zero-Storage Privacy — Files are processed in memory only and
                cleared immediately after conversion
              </span>
            </div>

            <h1 className="mt-5 font-display text-[clamp(2rem,3.6vw,3.15rem)] font-bold leading-[1.12] tracking-tight text-slate-900 [text-wrap:balance]">
              Convert bank statements into math-verified spreadsheets.
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              Upload any PDF, image, HTML, CSV, TSV, TXT, or Excel bank
              statement. LedgerVerify extracts every transaction, verifies the
              running balance line by line, and exports clean CSVs for Excel,
              QuickBooks, and Xero.
            </p>
          </div>

          {/* Trial / License Status Strip */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              {licenseStatus?.valid ? (
                <span className="font-medium text-emerald-800">
                  Paid Polar.sh License active — Zero-storage in-memory
                  extraction enabled
                </span>
              ) : (
                <>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {freePagesRemaining} of {FREE_PAGE_LIMIT} free trial pages
                    remaining
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>No sign-up or credit card required</span>
                </>
              )}
            </div>

            {!licenseStatus?.valid && (
              <button
                type="button"
                onClick={() => setShowLicenseBox((prev) => !prev)}
                className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-emerald-700 hover:text-emerald-800 sm:self-auto"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {showLicenseBox
                  ? 'Hide Polar.sh License Key'
                  : 'Have a Polar.sh License Key?'}
              </button>
            )}
          </div>

          {/* Polar.sh License Gate (shown after 5 pages or when toggled / active) */}
          {(trialExhausted ||
            showLicenseBox ||
            Boolean(licenseStatus?.valid) ||
            pagesNeededPrompt !== undefined) && (
            <div className="mt-4">
              <LicenseGate
                licenseKey={licenseKey}
                licenseStatus={licenseStatus}
                trialExhausted={trialExhausted}
                pagesNeeded={pagesNeededPrompt}
                freePagesRemaining={freePagesRemaining}
                starterCheckoutUrl={starterCheckoutUrl}
                proCheckoutUrl={proCheckoutUrl}
                onApplyLicense={handleApplyLicense}
                onClearLicense={handleClearLicense}
              />
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 text-red-600 shrink-0" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* Main Workspace: Upload Dropzone OR Loading Skeleton OR Verified LedgerTable */}
          <div className="mt-6">
            {isProcessing ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900">
                      {processingLabel}
                    </div>
                    <div className="text-xs text-slate-500">
                      Zero-Storage Privacy: Your document stays in volatile
                      memory only and will be cleared right after extraction.
                    </div>
                  </div>
                </div>
                <div className="mt-4 space-y-3" aria-busy="true">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div
                      key={row}
                      className="grid grid-cols-12 gap-3 rounded-lg bg-slate-50 px-3 py-2.5"
                    >
                      <div className="col-span-2 h-4 animate-pulse rounded bg-slate-200" />
                      <div className="col-span-5 h-4 animate-pulse rounded bg-slate-200" />
                      <div className="col-span-2 h-4 animate-pulse rounded bg-slate-200" />
                      <div className="col-span-3 h-4 animate-pulse rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              </div>
            ) : statement ? (
              <LedgerTable
                statement={statement}
                onChangeStatement={setStatement}
                onClearAndReset={handleClearAndReset}
                zeroStorageCleared={zeroStorageCleared}
              />
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) {
                    void handleFile(dropped);
                  }
                }}
                className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors lg:p-14 ${
                  isDragging
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-300 bg-slate-50/40 hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.txt,.html,.htm,.xlsx,.xls,.pdf,.png,.jpg,.jpeg,.webp,text/csv,text/tab-separated-values,text/plain,text/html,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf,image/png,image/jpeg,image/webp"
                  aria-label="Upload bank statement spreadsheet, HTML, PDF, or image"
                  onChange={(e) => {
                    const chosen = e.target.files?.[0];
                    if (chosen) {
                      void handleFile(chosen);
                    }
                  }}
                  className="hidden"
                />

                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <Upload className="h-5 w-5" />
                </div>

                <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
                  Drop your bank statement or spreadsheet here
                </h2>
                <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
                  Supports .csv, .tsv, .txt, .html, .xlsx, .xls, .pdf, .png,
                  .jpg, and .webp files up to 10 MB. Nothing is ever saved to
                  disk or database.
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-4 w-4" />
                    Choose Statement File
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setZeroStorageCleared(false);
                      setStatement(createSampleStatement());
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    Preview Sample Ledger
                  </button>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
                  <span>
                    Supported formats: .csv, .tsv, .txt, .html, .xlsx, .xls,
                    .pdf, .png, .jpg, .webp
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Automatic row-by-row math check</span>
                  <span aria-hidden="true">·</span>
                  <span>Standard, Excel, QuickBooks &amp; Xero CSV</span>
                </div>
              </div>
            )}
          </div>
        </section>

        <PricingAndFaq
          starterCheckoutUrl={starterCheckoutUrl}
          proCheckoutUrl={proCheckoutUrl}
          onStartFreeTrial={scrollToConverter}
        />
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="font-display text-sm font-bold text-slate-900">
              LedgerVerify
            </span>
            <span aria-hidden="true">·</span>
            <span>Zero-Storage Privacy Bank Statement Converter</span>
            <span aria-hidden="true">·</span>
            <span>Cancel subscriptions anytime</span>
          </div>

          <div className="flex items-center gap-6 text-xs font-medium text-slate-600">
            <a href="#converter" className="hover:text-slate-900">
              Converter
            </a>
            <a href="#verification" className="hover:text-slate-900">
              Verification
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              Pricing
            </a>
            <a href="#faq" className="hover:text-slate-900">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
