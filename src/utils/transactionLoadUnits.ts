import type { Transaction } from "../services/transactionService";
import dayjs from "dayjs";
import { hasTransactionRackLocation } from "../constants/rackLocation";
import { getTotalLoads } from "./transactionPickup";

/** Sum load units from loadDetails / legacy load detail arrays. */
export const getTransactionLoadUnits = (transaction: Transaction): number => {
  const tx = transaction as Transaction & {
    loaddetails?: Array<{ loads?: number | string | null }>;
    load_details?: Array<{ loads?: number | string | null }>;
  };

  const details =
    (Array.isArray(transaction.loadDetails) &&
    transaction.loadDetails.length > 0
      ? transaction.loadDetails
      : Array.isArray(tx.loaddetails) && tx.loaddetails.length > 0
        ? tx.loaddetails
        : Array.isArray(tx.load_details)
          ? tx.load_details
          : []) || [];

  const fromDetails = details.reduce(
    (sum, item) => sum + Number(item.loads || 0),
    0,
  );
  const fromPickup = getTotalLoads(transaction);
  return Math.max(fromDetails, fromPickup);
};

/** Total load units on active transactions that already have Loc set. */
export const sumLoadsWithRackLocation = (
  transactions: Transaction[],
): number =>
  transactions.reduce((sum, transaction) => {
    if (!hasTransactionRackLocation(transaction)) return sum;
    return sum + getTransactionLoadUnits(transaction);
  }, 0);

/** Loaded today and already have Loc (matches Transaction page Done loads). */
export const sumLoadedTodayLoadsWithLoc = (
  transactions: Transaction[],
): number => {
  const start = dayjs().startOf("day");
  const end = dayjs().endOf("day");

  return transactions.reduce((sum, transaction) => {
    const tx = transaction as Transaction & { dateloaded?: string | null };
    const loadedDate = transaction.dateLoaded || tx.dateloaded || null;
    if (!loadedDate) return sum;
    const loadedAt = dayjs(loadedDate);
    if (
      !loadedAt.isValid() ||
      loadedAt.isBefore(start) ||
      loadedAt.isAfter(end)
    ) {
      return sum;
    }
    if (!hasTransactionRackLocation(transaction)) return sum;
    return sum + getTransactionLoadUnits(transaction);
  }, 0);
};