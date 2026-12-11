import type { Transaction } from "../services/transactionService";

const isTruthyFlag = (value: unknown): boolean =>
  value === true ||
  value === "true" ||
  value === "t" ||
  value === 1 ||
  value === "1";

/** True when the load was sent to another branch instead of being washed here. */
export const isTransactionTransferred = (
  transaction: Transaction | Record<string, unknown> | null | undefined,
): boolean => {
  if (!transaction) return false;
  const row = transaction as Record<string, unknown>;
  return isTruthyFlag(row.isTransferred) || isTruthyFlag(row.istransferred);
};

/** Server time recorded when Transferred was checked and saved. */
export const getTransactionTransferredAt = (
  transaction: Transaction | Record<string, unknown> | null | undefined,
): string | undefined => {
  if (!transaction) return undefined;
  const row = transaction as Record<string, unknown>;
  const value = row.dateTransferred ?? row.datetransferred;
  if (value == null || value === "") return undefined;
  if (value instanceof Date) return value.toISOString();
  return String(value);
};
