import dayjs, { type Dayjs } from "dayjs";
import type { Transaction } from "../services/transactionService";
import { getCustomerId } from "./customerPreviousBalance";
import { getTotalLoads } from "./transactionPickup";

export type CustomerMonthlyLoadRank = {
  rank: number;
  monthLabel: string;
  loadsThisMonth: number;
};

const getDateReceived = (transaction: Transaction): string | null => {
  const row = transaction as Transaction & { datereceived?: string };
  return transaction.dateReceived || row.datereceived || null;
};

/** Sum load count per customer for the given calendar month (by date received). */
export const sumLoadsByCustomerForMonth = (
  transactions: Transaction[],
  month: Dayjs,
): Map<string, number> => {
  const monthStart = month.startOf("month");
  const monthEnd = month.endOf("month");
  const loadsByCustomer = new Map<string, number>();

  for (const transaction of transactions) {
    const receivedRaw = getDateReceived(transaction);
    if (!receivedRaw) continue;
    const received = dayjs(receivedRaw);
    if (!received.isValid()) continue;
    if (received.isBefore(monthStart) || received.isAfter(monthEnd)) continue;

    const customerId = getCustomerId(transaction);
    if (!customerId) continue;

    const loads = getTotalLoads(transaction);
    loadsByCustomer.set(
      customerId,
      (loadsByCustomer.get(customerId) ?? 0) + loads,
    );
  }

  return loadsByCustomer;
};

/**
 * Rank customers by total loads in the month (1 = most loads). Tied loads share the same rank.
 */
export const getCustomerMonthlyLoadRank = (
  transactions: Transaction[],
  customerId: string,
  month: Dayjs = dayjs(),
): CustomerMonthlyLoadRank | null => {
  const trimmedId = customerId.trim();
  if (!trimmedId) return null;

  const loadsByCustomer = sumLoadsByCustomerForMonth(transactions, month);
  if (!loadsByCustomer.has(trimmedId)) {
    loadsByCustomer.set(trimmedId, 0);
  }

  const sorted = [...loadsByCustomer.entries()].sort((a, b) => b[1] - a[1]);

  let rank = 0;
  let previousLoads: number | null = null;
  const rankByCustomerId = new Map<string, number>();

  for (let index = 0; index < sorted.length; index += 1) {
    const [id, loads] = sorted[index]!;
    if (previousLoads === null || loads < previousLoads) {
      rank = index + 1;
      previousLoads = loads;
    }
    rankByCustomerId.set(id, rank);
  }

  const rankValue = rankByCustomerId.get(trimmedId);
  if (rankValue === undefined) return null;

  return {
    rank: rankValue,
    monthLabel: month.format("MMMM YYYY"),
    loadsThisMonth: loadsByCustomer.get(trimmedId) ?? 0,
  };
};