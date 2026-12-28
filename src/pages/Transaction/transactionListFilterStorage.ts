import dayjs from "dayjs";
import { PERSISTENCE_TTL_MS } from "../../utils/persistenceTtl";
import type {
  TransactionLoadTypeFilter,
  TransactionSortBy,
  TransactionSortDirection,
} from "./utils/transactionListFilters";

const STORAGE_KEY = "laundryhub-transaction-list-filters";
const PERSIST_ENABLED_KEY = "laundryhub-transaction-list-filters-persist";

/** Default on so existing 6-hour filter persistence stays until the switch is turned off. */
export const loadTransactionFilterPersistEnabled = (): boolean => {
  try {
    const raw = localStorage.getItem(PERSIST_ENABLED_KEY);
    if (raw === null) return true;
    return raw === "1";
  } catch {
    return true;
  }
};

export const saveTransactionFilterPersistEnabled = (enabled: boolean) => {
  localStorage.setItem(PERSIST_ENABLED_KEY, enabled ? "1" : "0");
};

export type TransactionQueryParamsPersisted = {
  customer?: string;
  fromDate?: string;
  toDate?: string;
};

export type TransactionListFiltersPersisted = {
  savedAt: number;
  searchText?: string;
  dateFrom?: string | null;
  dateTo?: string | null;
  queryParams?: TransactionQueryParamsPersisted;
  showPendingOnly?: boolean;
  showReadyForPickupOnly?: boolean;
  showUnpaidOnly?: boolean;
  showTransferredOnly?: boolean;
  showDeliveryOnly?: boolean;
  sortBy?: TransactionSortBy;
  sortDirection?: TransactionSortDirection;
  loadTypeFilter?: TransactionLoadTypeFilter;
  priceMin?: string;
  priceMax?: string;
};

const readRaw = (): TransactionListFiltersPersisted | null => {
  if (!loadTransactionFilterPersistEnabled()) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TransactionListFiltersPersisted;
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

export const loadTransactionListFilters =
  (): TransactionListFiltersPersisted | null => readRaw();

export const saveTransactionListFilters = (
  data: Omit<TransactionListFiltersPersisted, "savedAt">,
) => {
  if (!loadTransactionFilterPersistEnabled()) return;
  const existing = readRaw();
  const payload: TransactionListFiltersPersisted = {
    ...existing,
    ...data,
    savedAt: Date.now(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
};

export const clearTransactionListFilters = () => {
  localStorage.removeItem(STORAGE_KEY);
};

export const parsePersistedDate = (value?: string | null) => {
  if (!value) return null;
  const d = dayjs(value);
  return d.isValid() ? d : null;
};