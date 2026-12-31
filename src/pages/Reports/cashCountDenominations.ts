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

/** Digits and at most one decimal point (commas stripped). */
export const sanitizeMoneyFieldInput = (raw: string): string => {
  const stripped = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (stripped === "") return "";
  const dotIndex = stripped.indexOf(".");
  if (dotIndex === -1) return stripped;
  const intPart = stripped.slice(0, dotIndex);
  const fracPart = stripped.slice(dotIndex + 1).replace(/\./g, "");
  return `${intPart}.${fracPart}`;
};

/** Same as sanitizeMoneyFieldInput, but a leading minus is kept. */
export const sanitizeSignedMoneyFieldInput = (raw: string): string => {
  const stripped = raw.replace(/,/g, "");
  const negative = stripped.trimStart().startsWith("-");
  const unsigned = sanitizeMoneyFieldInput(stripped.replace(/-/g, ""));
  if (!negative) return unsigned;
  if (unsigned === "") return "-";
  return `-${unsigned}`;
};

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

export const sumCashCountWithAnyAmount = (
  counts: CashDenominationCounts,
  anyAmountRaw: string,
): number => sumCashDenominations(counts) + parseCashCount(anyAmountRaw);
