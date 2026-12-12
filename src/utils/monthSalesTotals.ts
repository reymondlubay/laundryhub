import dayjs, { type Dayjs } from "dayjs";
import type { AddonsPricing } from "../services/addonsPricingService";
import type { ExpenseItem } from "../services/expenseItemService";
import type { ExpenseRecord } from "../services/expenseRecordService";
import type { FixedMonthlyExpense } from "../services/fixedMonthlyExpenseService";
import { getFixedMonthlyTotalForMonth } from "../services/fixedMonthlyExpenseService";
import type { Transaction } from "../services/transactionService";
import { getTransactionAmountDue } from "./pricing";
import {
  getElectricBillEstimateForMonth,
  shouldApplyElectricBillEstimate,
} from "./salesReportExpenses";

type TransactionLegacy = Transaction & {
  datereceived?: string;
  grandtotal?: number | string | null;
  loadsubtotal?: number | string | null;
  addonssubtotal?: number | string | null;
};

const toNumber = (value: unknown): number => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
};

const isInMonth = (dateValue: string | undefined, month: Dayjs) => {
  if (!dateValue) return false;
  const d = dayjs(dateValue);
  if (!d.isValid()) return false;
  return d.isSame(month, "month") && d.isSame(month, "year");
};

const getDateReceived = (transaction: Transaction): string | undefined => {
  const tx = transaction as TransactionLegacy;
  return transaction.dateReceived || tx.datereceived;
};

const getTransactionPrice = (
  transaction: Transaction,
  addonsPricing: AddonsPricing,
): number => {
  const tx = transaction as TransactionLegacy;
  return getTransactionAmountDue(
    {
      ...transaction,
      grandtotal: tx.grandtotal,
      loadsubtotal: tx.loadsubtotal,
      addonssubtotal: tx.addonssubtotal,
    },
    addonsPricing,
  );
};

export type MonthSalesTotals = {
  /** Sales for the month after discount, before expenses. */
  grossSales: number;
  /** Gross sales minus recorded and fixed internal expenses. */
  netSales: number;
  /** Exact remaining balance on jobs received in the month. */
  netReceivables: number;
  /** Paid sales minus all expenses. Receivables are not included. */
  netCollected: number;
  /** Remaining balance on jobs received in the month. */
  unpaidBalances: number;
  recordedInternalExpenses: number;
  fixedMonthlyTotal: number;
  totalExpenses: number;
};

export const computeMonthSalesTotals = (input: {
  transactions: Transaction[];
  addonsPricing: AddonsPricing;
  expenseRecords: ExpenseRecord[];
  expenseItems: ExpenseItem[];
  fixedMonthlyExpenses: FixedMonthlyExpense[];
  fixedMonthlySnapshots: Record<string, number>;
  month: Dayjs;
}): MonthSalesTotals => {
  const month = input.month.isValid() ? input.month : dayjs();
  const inMonth = input.transactions.filter((t) =>
    isInMonth(getDateReceived(t), month),
  );

  let grossSales = 0;
  let paidOnSales = 0;
  let unpaidBalances = 0;

  for (const transaction of inMonth) {
    const price = getTransactionPrice(transaction, input.addonsPricing);
    const allPayments = (transaction.paymentDetails || []).reduce(
      (sum, payment) => sum + toNumber(payment.amount),
      0,
    );
    grossSales += price;
    paidOnSales += Math.min(price, allPayments);
    unpaidBalances += Math.max(0, price - allPayments);
  }

  let recordedInternalExpenses = 0;
  for (const record of input.expenseRecords) {
    if (record.isExternalUsage) continue;
    if (!isInMonth(typeof record.date === "string" ? record.date : "", month)) {
      continue;
    }
    recordedInternalExpenses += record.amount == null ? 0 : toNumber(record.amount);
  }

  if (shouldApplyElectricBillEstimate(month)) {
    const estimate = getElectricBillEstimateForMonth(
      input.expenseRecords,
      input.expenseItems,
      month,
    );
    if (estimate) recordedInternalExpenses += estimate.amount;
  }

  const fixedMonthlyTotal = getFixedMonthlyTotalForMonth(
    input.fixedMonthlyExpenses,
    month.format("YYYY-MM"),
    input.fixedMonthlySnapshots,
  );
  const totalExpenses = recordedInternalExpenses + fixedMonthlyTotal;
  const netSales = grossSales - totalExpenses;
  const netReceivables = unpaidBalances;
  const netCollected = paidOnSales - totalExpenses;

  return {
    grossSales,
    netSales,
    netReceivables,
    netCollected,
    unpaidBalances,
    recordedInternalExpenses,
    fixedMonthlyTotal,
    totalExpenses,
  };
};

/**
 * Remaining unpaid balance on jobs received before `beforeMonth`.
 * The cutoff month is excluded. This is the amount still not paid, not a share of net sales.
 */
export const computeReceivablesBeforeMonth = (input: {
  transactions: Transaction[];
  addonsPricing: AddonsPricing;
  beforeMonth: Dayjs;
}): number => {
  const cutoff = input.beforeMonth.isValid()
    ? input.beforeMonth.startOf("month")
    : dayjs().startOf("month");
  let total = 0;

  for (const transaction of input.transactions) {
    const raw = getDateReceived(transaction);
    if (!raw) continue;
    const received = dayjs(raw);
    if (!received.isValid() || !received.isBefore(cutoff, "month")) continue;

    const price = getTransactionPrice(transaction, input.addonsPricing);
    const allPayments = (transaction.paymentDetails || []).reduce(
      (sum, payment) => sum + toNumber(payment.amount),
      0,
    );
    total += Math.max(0, price - allPayments);
  }

  return total;
};

export type UnpaidReceivableRow = {
  transaction: Transaction;
  /** Total amount due for the job. */
  amountDue: number;
  paid: number;
  /** Remaining unpaid balance (counts toward receivables). */
  balance: number;
};

/** Active jobs with a remaining unpaid balance, oldest received first. */
export const listUnpaidReceivableTransactions = (input: {
  transactions: Transaction[];
  addonsPricing: AddonsPricing;
}): UnpaidReceivableRow[] => {
  const rows: UnpaidReceivableRow[] = [];

  for (const transaction of input.transactions) {
    const legacy = transaction as TransactionLegacy & { isdeleted?: boolean };
    if (transaction.isDeleted || legacy.isdeleted) continue;

    const amountDue = getTransactionPrice(transaction, input.addonsPricing);
    const paid = (transaction.paymentDetails || []).reduce(
      (sum, payment) => sum + toNumber(payment.amount),
      0,
    );
    const balance = Math.max(0, amountDue - paid);
    if (balance <= 0) continue;

    rows.push({ transaction, amountDue, paid, balance });
  }

  rows.sort((a, b) => {
    const aDate = dayjs(getDateReceived(a.transaction));
    const bDate = dayjs(getDateReceived(b.transaction));
    if (!aDate.isValid() && !bDate.isValid()) return 0;
    if (!aDate.isValid()) return 1;
    if (!bDate.isValid()) return -1;
    return aDate.valueOf() - bDate.valueOf();
  });

  return rows;
};
