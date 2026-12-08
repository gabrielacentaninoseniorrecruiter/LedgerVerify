import type {
  RowVerification,
  StatementData,
  StatementVerification,
} from '../types/ledger';

function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function verifyStatementMath(statement: StatementData): StatementVerification {
  const rowChecks: Record<string, RowVerification> = {};
  let runningCents = toCents(statement.openingBalance);
  let totalDebitCents = 0;
  let totalCreditCents = 0;
  let mismatchCount = 0;

  for (const row of statement.transactions) {
    const debitCents = toCents(row.debit);
    const creditCents = toCents(row.credit);
    const actualCents = toCents(row.balance);

    totalDebitCents += debitCents;
    totalCreditCents += creditCents;

    const expectedCents = runningCents - debitCents + creditCents;
    const diffCents = actualCents - expectedCents;
    const isMismatch = diffCents !== 0;

    if (isMismatch) {
      mismatchCount += 1;
    }

    rowChecks[row.id] = {
      rowId: row.id,
      expectedBalance: fromCents(expectedCents),
      actualBalance: fromCents(actualCents),
      discrepancy: fromCents(diffCents),
      isMismatch,
    };

    // Chain subsequent rows from the row's recorded balance so one isolated misread
    // doesn't cascade false yellow highlights onto every following valid row.
    runningCents = actualCents;
  }

  const expectedClosingCents =
    toCents(statement.openingBalance) - totalDebitCents + totalCreditCents;
  const actualClosingCents = toCents(statement.closingBalance);
  const closingDiffCents = actualClosingCents - expectedClosingCents;
  const closingMatches = closingDiffCents === 0;

  const isFullyVerified =
    statement.transactions.length > 0 && mismatchCount === 0 && closingMatches;

  return {
    rowChecks,
    mismatchCount,
    totalDebits: fromCents(totalDebitCents),
    totalCredits: fromCents(totalCreditCents),
    expectedClosingBalance: fromCents(expectedClosingCents),
    closingDiscrepancy: fromCents(closingDiffCents),
    closingMatches,
    isFullyVerified,
  };
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)}`;
  }
}

export function formatSignedAmount(
  amount: number,
  sign: 1 | -1,
  currency = 'USD',
): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
  if (safe === 0) return '—';
  const formatted = formatCurrency(safe, currency);
  return sign < 0 ? `-${formatted}` : `+${formatted}`;
}
