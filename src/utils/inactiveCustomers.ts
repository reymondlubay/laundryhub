import dayjs from "dayjs";
import type { Transaction } from "../services/transactionService";
import { getCustomerId } from "./customerPreviousBalance";
import { getTotalLoads } from "./transactionPickup";
import { toPascalCase } from "./stringUtils";

export type InactiveCustomerYearLoads = {
  year: number;
  loads: number;
};

export type InactiveCustomerRow = {
  customerId: string;
  customerName: string;
  lastTransactionDate: string;
  /** Friendly relative age, e.g. "8 days ago", "1 week ago", "1 month ago". */
  lastLoadAgo: string;
  lastTotalLoad: number;
  totalLoads2Years: number;
  loadsByYear: InactiveCustomerYearLoads[];
};

/**
 * Human-friendly age for the last laundry drop-off
 * (days → weeks → months → years).
 */
export const formatLastLoadAgo = (
  lastTransactionDate: string | null | undefined,
  now = dayjs(),
): string => {
  if (!lastTransactionDate) return "-";
  const last = dayjs(lastTransactionDate);
  if (!last.isValid()) return "-";

  const endOfToday = now.endOf("day");
  if (!last.isBefore(endOfToday) && last.isSame(now, "day")) return "Today";

  const days = Math.max(0, endOfToday.diff(last.startOf("day"), "day"));
  if (days <= 0) return "Today";
  if (days === 1) return "1 day ago";
  if (days < 7) return `${days} days ago`;

  const weeks = Math.floor(days / 7);
  if (days < 30) {
    return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
  }

  const months = Math.max(1, now.diff(last, "month"));
  if (months < 12) {
    return months === 1 ? "1 month ago" : `${months} months ago`;
  }

  const years = Math.max(1, now.diff(last, "year"));
  return years === 1 ? "1 year ago" : `${years} years ago`;
};

/** Checkbox label for Last Load filters, e.g. "1 week ago" → "1 week". */
export const formatLastLoadFilterLabel = (lastLoadAgo: string): string => {
  if (!lastLoadAgo || lastLoadAgo === "-") return lastLoadAgo;
  return lastLoadAgo.replace(/ ago$/i, "");
};

const getDateReceived = (transaction: Transaction): string | null => {
  const row = transaction as Transaction & { datereceived?: string };
  return transaction.dateReceived || row.datereceived || null;
};

/** Date window for inactive-customer scans (current date back `historyYears`). */
export const getInactiveCustomerScanRange = (historyYears = 2) => {
  const now = dayjs();
  return {
    fromDate: now.subtract(historyYears, "year").format("YYYY-MM-DD"),
    toDate: now.format("YYYY-MM-DD"),
    historyStart: now.subtract(historyYears, "year").startOf("day"),
  };
};

/**
 * Customers whose most recent laundry drop-off (date received) is older than
 * `inactiveDays`. Only transactions within the past `historyYears` are scanned.
 */
export const listCustomersInactivePastDays = (
  transactions: Transaction[],
  inactiveDays = 7,
  historyYears = 2,
): InactiveCustomerRow[] => {
  const now = dayjs();
  const inactiveBefore = now.subtract(inactiveDays, "day").endOf("day");
  const { historyStart } = getInactiveCustomerScanRange(historyYears);

  type Agg = {
    customerName: string;
    lastTransactionDate: string;
    lastTransactionMs: number;
    lastTotalLoad: number;
    totalLoads2Years: number;
    loadsByYear: Map<number, number>;
  };

  const byCustomer = new Map<string, Agg>();

  for (const transaction of transactions) {
    const receivedRaw = getDateReceived(transaction);
    if (!receivedRaw) continue;
    const received = dayjs(receivedRaw);
    if (!received.isValid()) continue;
    // Hard window: current date back historyYears only.
    if (received.isBefore(historyStart) || received.isAfter(now.endOf("day"))) {
      continue;
    }

    const customerId = getCustomerId(transaction);
    if (!customerId) continue;

    const loads = getTotalLoads(transaction);
    const name = toPascalCase(transaction.customer?.name || "Unknown");
    const receivedMs = received.valueOf();
    const existing = byCustomer.get(customerId);

    if (!existing) {
      const loadsByYear = new Map<number, number>([[received.year(), loads]]);
      byCustomer.set(customerId, {
        customerName: name,
        // Keep original API wall-clock string (do not convert via toISOString).
        lastTransactionDate: receivedRaw,
        lastTransactionMs: receivedMs,
        lastTotalLoad: loads,
        totalLoads2Years: loads,
        loadsByYear,
      });
      continue;
    }

    if (name && name !== "Unknown") {
      existing.customerName = name;
    }

    if (receivedMs >= existing.lastTransactionMs) {
      existing.lastTransactionMs = receivedMs;
      existing.lastTransactionDate = receivedRaw;
      existing.lastTotalLoad = loads;
    }

    existing.totalLoads2Years += loads;
    const year = received.year();
    existing.loadsByYear.set(
      year,
      (existing.loadsByYear.get(year) ?? 0) + loads,
    );
  }

  const rows: InactiveCustomerRow[] = [];

  for (const [customerId, agg] of byCustomer) {
    const lastDate = dayjs(agg.lastTransactionDate);
    if (!lastDate.isValid()) continue;
    if (lastDate.isAfter(inactiveBefore)) continue;

    const loadsByYear = [...agg.loadsByYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, loads]) => ({ year, loads }));

    rows.push({
      customerId,
      customerName: agg.customerName,
      lastTransactionDate: agg.lastTransactionDate,
      lastLoadAgo: formatLastLoadAgo(agg.lastTransactionDate, now),
      lastTotalLoad: agg.lastTotalLoad,
      totalLoads2Years: agg.totalLoads2Years,
      loadsByYear,
    });
  }

  // Latest last-transaction first.
  rows.sort((a, b) => {
    const aMs = dayjs(a.lastTransactionDate).valueOf();
    const bMs = dayjs(b.lastTransactionDate).valueOf();
    return bMs - aMs;
  });

  return rows;
};
