import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CsvFormat,
  StatementData,
  TransactionRow,
} from '../types/ledger';
import { formatCurrency, verifyStatementMath } from '../utils/ledgerMath';
import { downloadStatementCsv } from '../utils/csvExport';

interface LedgerTableProps {
  statement: StatementData;
  onChangeStatement: (next: StatementData) => void;
  onClearAndReset: () => void;
  zeroStorageCleared: boolean;
}

interface EditableMoneyInputProps {
  value: number;
  onCommit: (next: number) => void;
  ariaLabel: string;
  signPrefix?: '+' | '-';
  highlightTone?: 'debit' | 'credit' | 'neutral';
}

function EditableMoneyInput({
  value,
  onCommit,
  ariaLabel,
  signPrefix,
  highlightTone = 'neutral',
}: EditableMoneyInputProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const handleFocus = () => {
    setEditing(true);
    setDraft(value === 0 ? '' : value.toFixed(2));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    const cleaned = raw.replace(/[^0-9.-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') {
      onCommit(0);
      return;
    }
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      onCommit(Math.round(parsed * 100) / 100);
    }
  };

  const handleBlur = () => {
    setEditing(false);
  };

  const displayValue = editing
    ? draft
    : value === 0
      ? '0.00'
      : value.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

  const prefixColor =
    highlightTone === 'credit'
      ? 'text-emerald-700'
      : highlightTone === 'debit'
        ? 'text-slate-600'
        : 'text-slate-400';

  return (
    <div className="flex items-center justify-end gap-1">
      {signPrefix && value !== 0 && (
        <span
          className={`font-mono text-xs font-semibold select-none ${prefixColor}`}
          aria-hidden="true"
        >
          {signPrefix}
        </span>
      )}
      <input
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={displayValue}
        onFocus={handleFocus}
        onChange={handleChange}
        onBlur={handleBlur}
        className="w-28 rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono text-[13px] text-slate-900 tabular-nums transition-colors hover:border-slate-300 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
      />
    </div>
  );
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  statement,
  onChangeStatement,
  onClearAndReset,
  zeroStorageCleared,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'mismatches'>('all');
  const [signsFlipped, setSignsFlipped] = useState(false);

  const verification = useMemo(
    () => verifyStatementMath(statement),
    [statement],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return statement.transactions.filter((row) => {
      const check = verification.rowChecks[row.id];
      if (filterMode === 'mismatches' && !check?.isMismatch) {
        return false;
      }
      if (!q) return true;
      return (
        row.date.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q)
      );
    });
  }, [statement.transactions, verification.rowChecks, filterMode, searchQuery]);

  const updateRow = (
    rowId: string,
    patch: Partial<Omit<TransactionRow, 'id'>>,
  ) => {
    onChangeStatement({
      ...statement,
      transactions: statement.transactions.map((r) =>
        r.id === rowId ? { ...r, ...patch } : r,
      ),
    });
  };

  const deleteRow = (rowId: string) => {
    onChangeStatement({
      ...statement,
      transactions: statement.transactions.filter((r) => r.id !== rowId),
    });
  };

  const addRow = () => {
    const lastRow = statement.transactions[statement.transactions.length - 1];
    const nextBalance = lastRow ? lastRow.balance : statement.openingBalance;
    const newRow: TransactionRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: lastRow?.date ?? new Date().toISOString().slice(0, 10),
      description: 'New transaction',
      debit: 0,
      credit: 0,
      balance: nextBalance,
    };
    onChangeStatement({
      ...statement,
      transactions: [...statement.transactions, newRow],
    });
  };

  const handleExport = (format: CsvFormat) => {
    downloadStatementCsv(statement, format, signsFlipped);
  };

  const debitSign: '+' | '-' = signsFlipped ? '+' : '-';
  const creditSign: '+' | '-' = signsFlipped ? '-' : '+';

  return (
    <section
      aria-label="Verified statement spreadsheet"
      className="rounded-xl border border-slate-200 bg-white"
    >
      {/* Statement Header & Verification Summary */}
      <div className="flex flex-col gap-5 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {statement.bankName}
            </h2>
            {verification.isFullyVerified ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                100% Balance Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-yellow-50 px-2.5 py-1 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                {verification.mismatchCount > 0
                  ? `${verification.mismatchCount} row${verification.mismatchCount === 1 ? '' : 's'} need math review`
                  : `Closing balance off by ${formatCurrency(Math.abs(verification.closingDiscrepancy), statement.currency)}`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {statement.accountMask && (
              <>
                <span className="font-mono">{statement.accountMask}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {statement.statementPeriod && (
              <>
                <span>{statement.statementPeriod}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>
              {statement.pageCount} page{statement.pageCount === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{statement.transactions.length} rows</span>
            {statement.isSample && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-700">
                  Interactive sample (edit row 3 balance to $15,477.65 to verify)
                </span>
              </>
            )}
            {zeroStorageCleared && !statement.isSample && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-700">
                  Original file cleared from memory
                </span>
              </>
            )}
          </div>
        </div>

        {/* Editable Opening & Closing Balances + Totals */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
            <label
              htmlFor="opening-balance-input"
              className="block text-[11px] font-medium text-slate-500"
            >
              Opening Balance
            </label>
            <input
              id="opening-balance-input"
              type="number"
              step="0.01"
              value={statement.openingBalance}
              onChange={(e) => {
                const v = Number.parseFloat(e.target.value);
                onChangeStatement({
                  ...statement,
                  openingBalance: Number.isFinite(v) ? v : 0,
                });
              }}
              className="mt-0.5 w-full bg-transparent font-mono text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-emerald-600 rounded"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">
              Total Withdrawals
            </div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {debitSign}
              {formatCurrency(verification.totalDebits, statement.currency)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">
              Total Deposits
            </div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
              {creditSign}
              {formatCurrency(verification.totalCredits, statement.currency)}
            </div>
          </div>

          <div
            className={`rounded-lg border px-3 py-2 ${
              verification.closingMatches
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-amber-300 bg-yellow-50'
            }`}
          >
            <label
              htmlFor="closing-balance-input"
              className="block text-[11px] font-medium text-slate-600"
            >
              Closing Balance
            </label>
            <input
              id="closing-balance-input"
              type="number"
              step="0.01"
              value={statement.closingBalance}
              onChange={(e) => {
                const v = Number.parseFloat(e.target.value);
                onChangeStatement({
                  ...statement,
                  closingBalance: Number.isFinite(v) ? v : 0,
                });
              }}
              className="mt-0.5 w-full bg-transparent font-mono text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-emerald-600 rounded"
            />
          </div>
        </div>
      </div>

      {/* Action & Export Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter rows..."
              aria-label="Filter transactions"
              className="h-9 w-48 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({statement.transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('mismatches')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'mismatches'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Needs Review ({verification.mismatchCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSignsFlipped((prev) => !prev)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              signsFlipped
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
            title="Invert +/- sign polarity for credit card vs. checking exports"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {signsFlipped ? 'Flip +/- Signs (Inverted)' : 'Flip +/- Signs'}
          </button>

          <button
            type="button"
            onClick={addRow}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>

          <button
            type="button"
            onClick={onClearAndReset}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear &amp; Upload New
          </button>
        </div>

        {/* Accounting Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-slate-500">
            Export:
          </span>
          <button
            type="button"
            onClick={() => handleExport('standard')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:border-emerald-600 hover:text-emerald-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Standard CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:border-emerald-600 hover:text-emerald-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Excel CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('quickbooks')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            QuickBooks CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('xero')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Xero CSV
          </button>
        </div>
      </div>

      {/* Editable Ledger Grid */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wide text-slate-500">
              <th className="w-14 px-4 py-3">Row</th>
              <th className="w-36 px-3 py-3">Date</th>
              <th className="px-3 py-3">Description</th>
              <th className="w-40 px-3 py-3 text-right">
                Withdrawal / Debit
              </th>
              <th className="w-40 px-3 py-3 text-right">
                Deposit / Credit
              </th>
              <th className="w-48 px-3 py-3 text-right">Running Balance</th>
              <th className="w-12 px-3 py-3 text-center">
                <span className="sr-only">Delete</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-6 py-10 text-center text-sm text-slate-500"
                >
                  {filterMode === 'mismatches'
                    ? 'Every row ties out mathematically. Switch back to All rows to view the full statement.'
                    : 'No matching transactions found for your search filter.'}
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => {
                const check = verification.rowChecks[row.id];
                const isMismatch = check?.isMismatch ?? false;

                return (
                  <tr
                    key={row.id}
                    className={`transition-colors ${
                      isMismatch
                        ? 'bg-yellow-50/90 hover:bg-yellow-100/70'
                        : 'bg-white hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="px-4 py-2 font-mono text-xs text-slate-500 tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <span>{idx + 1}</span>
                        {isMismatch && (
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-amber-600 shrink-0"
                            aria-label="Math mismatch"
                          />
                        )}
                      </div>
                    </td>

                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        aria-label={`Row ${idx + 1} date`}
                        value={row.date}
                        onChange={(e) =>
                          updateRow(row.id, { date: e.target.value })
                        }
                        className="w-full rounded border border-transparent bg-transparent px-2 py-1 font-mono text-[13px] text-slate-800 tabular-nums hover:border-slate-300 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </td>

                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        aria-label={`Row ${idx + 1} description`}
                        value={row.description}
                        onChange={(e) =>
                          updateRow(row.id, { description: e.target.value })
                        }
                        className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-[13px] text-slate-900 hover:border-slate-300 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                      />
                      {isMismatch && check && (
                        <div className="mt-0.5 flex items-center gap-2 px-2 text-[11px] font-medium text-amber-800">
                          <span>
                            Math check: expected balance{' '}
                            <span className="font-mono tabular-nums">
                              {formatCurrency(
                                check.expectedBalance,
                                statement.currency,
                              )}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(row.id, {
                                balance: check.expectedBalance,
                              })
                            }
                            className="underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950"
                          >
                            Apply expected
                          </button>
                        </div>
                      )}
                    </td>

                    <td className="px-2 py-1.5 text-right">
                      <EditableMoneyInput
                        value={row.debit}
                        signPrefix={debitSign}
                        highlightTone="debit"
                        ariaLabel={`Row ${idx + 1} withdrawal debit`}
                        onCommit={(val) =>
                          updateRow(row.id, { debit: Math.abs(val) })
                        }
                      />
                    </td>

                    <td className="px-2 py-1.5 text-right">
                      <EditableMoneyInput
                        value={row.credit}
                        signPrefix={creditSign}
                        highlightTone="credit"
                        ariaLabel={`Row ${idx + 1} deposit credit`}
                        onCommit={(val) =>
                          updateRow(row.id, { credit: Math.abs(val) })
                        }
                      />
                    </td>

                    <td className="px-2 py-1.5 text-right">
                      <EditableMoneyInput
                        value={row.balance}
                        ariaLabel={`Row ${idx + 1} running balance`}
                        onCommit={(val) => updateRow(row.id, { balance: val })}
                      />
                    </td>

                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => deleteRow(row.id)}
                        aria-label={`Delete row ${idx + 1}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
