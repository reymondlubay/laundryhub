import dayjs from "dayjs";
import { PERSISTENCE_TTL_MS } from "../../utils/persistenceTtl";

const STORAGE_KEY = "laundryhub-transaction-report-filters";

export type TransactionReportFiltersPersisted = {
  savedAt: number;
  selectedCustomer?: string;
  dateFrom?: string;
  dateTo?: string;
};

export const loadTransactionReportFilters =
  (): TransactionReportFiltersPersisted | null => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as TransactionReportFiltersPersisted;
      if (
        typeof parsed.savedAt !== "number" ||
        Date.now() - parsed.savedAt > PERSISTENCE_TTL_MS
      ) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  };

export const saveTransactionReportFilters = (
  data: Omit<TransactionReportFiltersPersisted, "savedAt">,
) => {
  const payload: TransactionReportFiltersPersisted = {
    ...data,
    savedAt: Date.now(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
};

export const clearTransactionReportFilters = () => {
  localStorage.removeItem(STORAGE_KEY);
};

export const parsePersistedReportDay = (value?: string) => {
  if (!value) return null;
  const d = dayjs(value);
  return d.isValid() ? d : null;
};