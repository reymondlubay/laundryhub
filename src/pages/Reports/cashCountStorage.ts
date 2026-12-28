import { PERSISTENCE_TTL_MS } from "../../utils/persistenceTtl";
import {
  emptyCashDenominationCounts,
  type CashDenominationCounts,
} from "./cashCountDenominations";

const STORAGE_KEY = "laundryhub-report-cash-count";

export type CashCountPersisted = {
  panukli: string;
  cashOnHand: string;
  anyAmount: string;
  denominations: CashDenominationCounts;
  savedAt: number;
};

export const loadCashCountPersisted = (): CashCountPersisted | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CashCountPersisted;
    if (
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > PERSISTENCE_TTL_MS
    ) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return {
      panukli: String(parsed.panukli ?? ""),
      cashOnHand: String(parsed.cashOnHand ?? ""),
      anyAmount: String(parsed.anyAmount ?? ""),
      denominations: {
        ...emptyCashDenominationCounts(),
        ...parsed.denominations,
      },
      savedAt: parsed.savedAt,
    };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
};

export const saveCashCountPersisted = (data: Omit<CashCountPersisted, "savedAt">) => {
  const payload: CashCountPersisted = {
    ...data,
    savedAt: Date.now(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
};

export const clearCashCountPersisted = () => {
  localStorage.removeItem(STORAGE_KEY);
};