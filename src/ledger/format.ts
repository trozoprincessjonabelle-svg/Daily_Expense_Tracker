import {
  isEmergencyFundMovement,
  isInactiveSavingsContribution,
  regularWalletImpact,
  type LedgerTransaction,
} from '@/db/ledger';

const pesoFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
});

export function formatMoney(amount: number): string {
  return pesoFormatter.format(amount);
}

export function formatDate(date: string, language: 'en' | 'tl' = 'en'): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(language === 'tl' ? 'fil-PH' : 'en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatLongDate(date: string, language: 'en' | 'tl' = 'en'): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(language === 'tl' ? 'fil-PH' : 'en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTime(timestamp: number, language: 'en' | 'tl' = 'en'): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return language === 'tl' ? 'Oras hindi available' : 'Time unavailable';
  }
  return parsed.toLocaleTimeString(language === 'tl' ? 'fil-PH' : 'en-PH', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function currentMonthTransactions(
  transactions: LedgerTransaction[],
  now = new Date()
): LedgerTransaction[] {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return transactions.filter((item) => item.transaction_date.startsWith(month));
}

export function sumByType(
  transactions: LedgerTransaction[],
  type: LedgerTransaction['type'],
  activeGoalIds?: ReadonlySet<string>
): number {
  return transactions.reduce(
    (total, item) => total + (
      item.type === type
        && !isEmergencyFundMovement(item)
        && !(type === 'income' && item.category === 'Savings goal refund')
        && !isInactiveSavingsContribution(item, activeGoalIds)
        ? item.amount
        : 0
    ),
    0
  );
}

export function balanceThroughDate(
  transactions: LedgerTransaction[],
  date: string,
  activeGoalIds?: ReadonlySet<string>
): number {
  return transactions.reduce((balance, transaction) => {
    if (transaction.transaction_date > date) return balance;
    return balance + regularWalletImpact(transaction, activeGoalIds);
  }, 0);
}

export function availableBalanceThroughDate(
  transactions: LedgerTransaction[],
  date: string,
  activeGoalIds?: ReadonlySet<string>
): number {
  return Math.max(0, balanceThroughDate(transactions, date, activeGoalIds));
}

export interface CashPercentMetrics {
  remainingPercent: number | null;
  usedPercent: number | null;
}

/** Single source of truth for remaining and used cash percentages. */
export function calculateCashPercentages(
  remaining: number,
  base: number
): CashPercentMetrics {
  if (!Number.isFinite(remaining) || !Number.isFinite(base) || base <= 0) {
    return { remainingPercent: null, usedPercent: null };
  }
  const clamped = Math.max(0, Math.min(100, (remaining / base) * 100));
  const remainingPercent = Math.round(clamped);
  return {
    remainingPercent,
    usedPercent: 100 - remainingPercent,
  };
}

export interface DailyLedgerSummary {
  income: number;
  expenses: number;
  savings: number;
  carryover: number;
  balance: number;
  availableToday: number;
  remainingPercent: number | null;
  usedPercent: number | null;
}

export function dailyLedgerSummary(
  transactions: LedgerTransaction[],
  date: string,
  activeGoalIds?: ReadonlySet<string>
): DailyLedgerSummary {
  const todayTransactions = transactions.filter(
    (transaction) => transaction.transaction_date === date
  );
  const income = sumByType(todayTransactions, 'income', activeGoalIds);
  const expenses = sumByType(todayTransactions, 'expense', activeGoalIds);
  const savings = sumByType(todayTransactions, 'savings', activeGoalIds);
  const balance = balanceThroughDate(transactions, date, activeGoalIds);
  const todayWalletImpact = todayTransactions.reduce(
    (total, transaction) => total + regularWalletImpact(transaction, activeGoalIds),
    0
  );
  const openingBalance = balance - todayWalletImpact;
  const availableToday = Math.max(0, openingBalance) + income;
  const { remainingPercent, usedPercent } = calculateCashPercentages(balance, availableToday);

  return {
    income,
    expenses,
    savings,
    carryover: openingBalance,
    balance,
    availableToday,
    remainingPercent,
    usedPercent,
  };
}
