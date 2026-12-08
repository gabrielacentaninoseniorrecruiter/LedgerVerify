export interface TransactionRow {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface StatementData {
  bankName: string;
  accountMask: string;
  statementPeriod: string;
  currency: string;
  openingBalance: number;
  closingBalance: number;
  pageCount: number;
  transactions: TransactionRow[];
  isSample?: boolean;
}

export interface RowVerification {
  rowId: string;
  expectedBalance: number;
  actualBalance: number;
  discrepancy: number;
  isMismatch: boolean;
}

export interface StatementVerification {
  rowChecks: Record<string, RowVerification>;
  mismatchCount: number;
  totalDebits: number;
  totalCredits: number;
  expectedClosingBalance: number;
  closingDiscrepancy: number;
  closingMatches: boolean;
  isFullyVerified: boolean;
}

export interface PolarLicenseStatus {
  key: string;
  valid: boolean;
  usage?: number;
  limitUsage?: number | null;
  remainingUsage?: number | null;
  expiresAt?: string | null;
}

export type CsvFormat = 'standard' | 'excel' | 'quickbooks' | 'xero';
