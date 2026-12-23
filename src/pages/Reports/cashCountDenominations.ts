export const CASH_DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 1] as const;

export type CashDenomination = (typeof CASH_DENOMINATIONS)[number];

export type CashDenominationCounts = Record<CashDenomination, string>;

export const emptyCashDenominationCounts = (): CashDenominationCounts => ({
  1000: "",
  500: "",
  200: "",
  100: "",
  50: "",
  20: "",
  10: "",
  5: "",
  1: "",
});

export const hasCashDenominationInput = (
  counts: CashDenominationCounts,
): boolean => CASH_DENOMINATIONS.some((denom) => counts[denom].trim() !== "");

export const parseCashCount = (raw: string): number => {
  const trimmed = raw.trim();
  if (trimmed === "") return 0;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export const sumCashDenominations = (
  counts: CashDenominationCounts,
): number =>
  CASH_DENOMINATIONS.reduce(
    (sum, denom) => sum + denom * parseCashCount(counts[denom]),
    0,
  );
