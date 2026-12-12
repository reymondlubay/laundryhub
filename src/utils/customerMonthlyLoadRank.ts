import dayjs, { type Dayjs } from "dayjs";
import type { Transaction } from "../services/transactionService";
import { getCustomerId } from "./customerPreviousBalance";
import { getTotalLoads } from "./transactionPickup";
import { toPascalCase } from "./stringUtils";

export type CustomerMonthlyLoadRank = {
  rank: number;
  monthLabel: string;
  loadsThisMonth: number;
};

const getDateReceived = (transaction: Transaction): string | null => {
  const row = transaction as Transaction & { datereceived?: string };
  return transaction.dateReceived || row.datereceived || null;
};

type CustomerMonthLoads = {
  loads: number;
  name: string;
};

const aggregateCustomerLoadsForMonth = (
  transactions: Transaction[],
  month: Dayjs,
): Map<string, CustomerMonthLoads> => {
  const monthStart = month.startOf("month");
  const monthEnd = month.endOf("month");
  const loadsByCustomer = new Map<string, CustomerMonthLoads>();

  for (const transaction of transactions) {
    const receivedRaw = getDateReceived(transaction);
    if (!receivedRaw) continue;
    const received = dayjs(receivedRaw);
    if (!received.isValid()) continue;
    if (received.isBefore(monthStart) || received.isAfter(monthEnd)) continue;

    const customerId = getCustomerId(transaction);
    if (!customerId) continue;

    const loads = getTotalLoads(transaction);
    const name = toPascalCase(transaction.customer?.name || "Unknown");
    const existing = loadsByCustomer.get(customerId);
    loadsByCustomer.set(customerId, {
      loads: (existing?.loads ?? 0) + loads,
      name: name || existing?.name || "Unknown",
    });
  }

  return loadsByCustomer;
};

/** Sum load count per customer for the given calendar month (by date received). */
export const sumLoadsByCustomerForMonth = (
  transactions: Transaction[],
  month: Dayjs,
): Map<string, number> => {
  const aggregated = aggregateCustomerLoadsForMonth(transactions, month);
  const loadsByCustomer = new Map<string, number>();
  for (const [customerId, entry] of aggregated) {
    loadsByCustomer.set(customerId, entry.loads);
  }
  return loadsByCustomer;
};

export type TopCustomerMonthlyLoads = {
  rank: number;
  customerId: string;
  customerName: string;
  loads: number;
};

export type TopCustomersForMonthResult = {
  monthLabel: string;
  totalCustomers: number;
  top: TopCustomerMonthlyLoads[];
};

export const getTopCustomersByLoadsForMonth = (
  transactions: Transaction[],
  limit = 5,
  month: Dayjs = dayjs(),
): TopCustomersForMonthResult => {
  const loadsByCustomer = aggregateCustomerLoadsForMonth(transactions, month);
  const sorted = [...loadsByCustomer.entries()].sort(
    (a, b) => b[1].loads - a[1].loads,
  );

  const top = sorted.slice(0, limit).map(([customerId, entry], index) => ({
    rank: index + 1,
    customerId,
    customerName: entry.name,
    loads: entry.loads,
  }));

  return {
    monthLabel: month.format("MMMM YYYY"),
    totalCustomers: loadsByCustomer.size,
    top,
  };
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
  const loadsThisMonth = loadsByCustomer.get(trimmedId);
  // No rank when this customer has no loads in the month.
  if (loadsThisMonth == null || loadsThisMonth <= 0) return null;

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
    loadsThisMonth,
  };
};