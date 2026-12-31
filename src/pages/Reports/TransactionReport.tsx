import React from "react";
import dayjs, { Dayjs } from "dayjs";
import {
  Autocomplete,
  Alert,
  Box,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import CalculateOutlinedIcon from "@mui/icons-material/CalculateOutlined";
import ClearIcon from "@mui/icons-material/Clear";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import transactionService, {
  type PaymentDetail,
  type Transaction,
} from "../../services/transactionService";
import { toPascalCase } from "../../utils/stringUtils";
import customerService, { type Customer } from "../../services/customerService";
import addonsPricingService, {
  DEFAULT_ADDONS_PRICING,
  type AddonsPricing,
} from "../../services/addonsPricingService";
import {
  getTransactionAmountDue,
  getTransactionDiscount,
} from "../../utils/pricing";
import { isEmployee } from "../../utils/roleAccess";
import { isGcashPaymentMode } from "../../constants/payment";
import { GcashIcon } from "../../components/Payment/GcashIcon";
import CashCountPopup from "./CashCountPopup";
import {
  emptyCashDenominationCounts,
  hasCashDenominationInput,
  sanitizeMoneyFieldInput,
  sanitizeSignedMoneyFieldInput,
  sumCashCountWithAnyAmount,
  type CashDenominationCounts,
} from "./cashCountDenominations";
import {
  loadCashCountPersisted,
  saveCashCountPersisted,
} from "./cashCountStorage";
import {
  loadTransactionReportFilters,
  parsePersistedReportDay,
  saveTransactionReportFilters,
} from "./transactionReportFilterStorage";

type PaymentModeTotals = {
  cash: number;
  gcash: number;
};

type BackdatePaymentRow = {
  transaction: Transaction;
  payments: Array<{
    paymentId: string;
    amountPaid: number;
    paymentDate: string | undefined;
    createdPaymentDate: string | undefined;
  }>;
};

type BackdatePickupRow = {
  transaction: Transaction;
  datePickup: string | undefined;
  datePickupModifiedAt: string | undefined;
  pickupLoads: number;
};

type LoadLike = {
  type?: string | null;
  kg?: number | string | null;
  loads?: number | string | null;
  price?: number | string | null;
};

type TransactionWithLegacyFields = Transaction & {
  customerid?: string;
  datereceived?: string;
  dateloaded?: string;
  datepickup?: string;
  whiteprice?: number | string | null;
  fabconqty?: number | string | null;
  detergentqty?: number | string | null;
  colorsafeqty?: number | string | null;
  grandtotal?: number | string | null;
  loadsubtotal?: number | string | null;
  addonssubtotal?: number | string | null;
  loaddetails?: Array<{
    type?: string | null;
    kg?: number | string | null;
    loads?: number | string | null;
    price?: number | string | null;
  }>;
  load_details?: Array<{
    type?: string | null;
    kg?: number | string | null;
    loads?: number | string | null;
    price?: number | string | null;
  }>;
};

type PaymentWithLegacyFields = PaymentDetail & {
  paymentdate?: string;
  createdat?: string;
};

const normalizeRange = (from: Dayjs, to: Dayjs): { from: Dayjs; to: Dayjs } => {
  if (from.isAfter(to)) {
    return { from: to, to: from };
  }
  return { from, to };
};

const getTransactionFieldDate = (
  transaction: Transaction,
  field: "dateReceived" | "dateLoaded" | "datePickup",
): string | undefined => {
  const tx = transaction as TransactionWithLegacyFields;

  if (field === "dateReceived") {
    return transaction.dateReceived || tx.datereceived;
  }
  if (field === "dateLoaded") {
    return transaction.dateLoaded || tx.dateloaded;
  }
  return transaction.datePickup || tx.datepickup;
};

const getPaymentDate = (payment: PaymentDetail): string | undefined => {
  const item = payment as PaymentWithLegacyFields;
  return payment.paymentDate || item.paymentdate;
};

const getPaymentCreatedDate = (payment: PaymentDetail): string | undefined => {
  const item = payment as PaymentWithLegacyFields;
  return payment.createdAt || item.createdat || getPaymentDate(payment);
};

const isSameCalendarDay = (first?: string, second?: string): boolean => {
  if (!first || !second) return true;
  const firstDate = dayjs(first);
  const secondDate = dayjs(second);
  if (!firstDate.isValid() || !secondDate.isValid()) return true;
  return firstDate.format("YYYY-MM-DD") === secondDate.format("YYYY-MM-DD");
};

const toNumber = (value: unknown): number => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
};

const getLoadDetails = (transaction: Transaction): LoadLike[] => {
  const tx = transaction as TransactionWithLegacyFields;

  if (
    Array.isArray(transaction.loadDetails) &&
    transaction.loadDetails.length > 0
  ) {
    return transaction.loadDetails as LoadLike[];
  }
  if (Array.isArray(tx.loaddetails) && tx.loaddetails.length > 0) {
    return tx.loaddetails;
  }
  if (Array.isArray(tx.load_details) && tx.load_details.length > 0) {
    return tx.load_details;
  }

  return [];
};

const formatDateTime = (value?: string | null): string => {
  if (!value) return "-";
  return dayjs(value).isValid() ? dayjs(value).format("MM-DD-YY h:mm A") : "-";
};

/** Newest datetime first; rows without a valid date sort to the bottom. */
const compareDateTimeDesc = (
  a?: string | null,
  b?: string | null,
): number => {
  const aValid = Boolean(a && dayjs(a).isValid());
  const bValid = Boolean(b && dayjs(b).isValid());
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return dayjs(b).valueOf() - dayjs(a).valueOf();
};

const formatCount = (value: number): string => {
  return Math.round(value).toLocaleString("en-US");
};

const formatKg = (value: number): string => {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};

const normalizeLoadType = (type: unknown): string =>
  String(type ?? "Clothes")
    .trim()
    .toLowerCase();

const sumLoadReportByType = (rows: Transaction[]) => {
  let clothesKg = 0;
  let clothesLoads = 0;
  let beddingsKg = 0;
  let beddingsLoads = 0;
  let comforterLoads = 0;

  for (const transaction of rows) {
    for (const row of getLoadDetails(transaction)) {
      const loadType = normalizeLoadType(row.type);
      const kg = toNumber(row.kg);
      const loads = toNumber(row.loads);

      if (loadType === "comforter") {
        comforterLoads += loads;
      } else if (loadType === "beddings") {
        beddingsKg += kg;
        beddingsLoads += loads;
      } else {
        clothesKg += kg;
        clothesLoads += loads;
      }
    }
  }

  const totalKgLoad = clothesKg + beddingsKg;
  const totalKgLoads = clothesLoads + beddingsLoads;

  return {
    clothesKg,
    clothesLoads,
    beddingsKg,
    beddingsLoads,
    comforterLoads,
    totalKgLoad,
    totalKgLoads,
    clothesAvgKg: clothesLoads > 0 ? clothesKg / clothesLoads : 0,
    beddingsAvgKg: beddingsLoads > 0 ? beddingsKg / beddingsLoads : 0,
    totalKgLoadAvg: totalKgLoads > 0 ? totalKgLoad / totalKgLoads : 0,
  };
};

const formatKgWithAvg = (
  label: string,
  totalKg: number,
  loadCount: number,
  avgKg: number,
): string => {
  const avgText = loadCount > 0 ? `${formatKg(avgKg)} KG` : "-";
  return `${label} - ${formatCount(loadCount)} Loads | ${formatKg(totalKg)} KG | Avg. ${avgText}`;
};

const formatCurrency = (value: number): string => {
  return `₱${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const sameOrAfter = (value: Dayjs, from: Dayjs) =>
  value.isSame(from.startOf("day")) || value.isAfter(from.startOf("day"));

const sameOrBefore = (value: Dayjs, to: Dayjs) =>
  value.isSame(to.endOf("day")) || value.isBefore(to.endOf("day"));

const isWithinRange = (
  dateValue: string | undefined,
  from: Dayjs,
  to: Dayjs,
) => {
  if (!dateValue) return false;
  const date = dayjs(dateValue);
  if (!date.isValid()) return false;
  return sameOrAfter(date, from) && sameOrBefore(date, to);
};

const getTransactionTotals = (
  transaction: Transaction,
  addonsPricing: AddonsPricing,
) => {
  const totals = getLoadDetails(transaction).reduce<{
    kg: number;
    loads: number;
    price: number;
  }>(
    (acc, row) => {
      acc.kg += toNumber(row.kg);
      acc.loads += toNumber(row.loads);
      acc.price += toNumber(row.price);
      return acc;
    },
    { kg: 0, loads: 0, price: 0 },
  );

  const latestPaymentDate =
    transaction.paymentDetails && transaction.paymentDetails.length > 0
      ? getPaymentDate(
          transaction.paymentDetails[transaction.paymentDetails.length - 1],
        )
      : null;

  const tx = transaction as TransactionWithLegacyFields;

  return {
    ...totals,
    price: getTransactionAmountDue(
      {
        ...transaction,
        grandtotal: tx.grandtotal,
        loadsubtotal: tx.loadsubtotal,
        addonssubtotal: tx.addonssubtotal,
        loadDetails: getLoadDetails(transaction),
      },
      addonsPricing,
    ),
    latestPaymentDate,
  };
};

const filterPaymentsByRange = (
  payments: PaymentDetail[] | undefined,
  from: Dayjs,
  to: Dayjs,
): PaymentDetail[] => {
  const range = normalizeRange(from, to);
  return (payments || []).filter((payment) =>
    isWithinRange(getPaymentDate(payment), range.from, range.to),
  );
};

const getLatestPaymentDate = (
  payments: PaymentDetail[],
): string | undefined => {
  let latest: string | undefined;
  let latestMs = -1;

  for (const payment of payments) {
    const date = getPaymentDate(payment);
    if (!date || !dayjs(date).isValid()) continue;
    const ms = dayjs(date).valueOf();
    if (ms > latestMs) {
      latestMs = ms;
      latest = date;
    }
  }

  return latest;
};

const TransactionReport: React.FC = () => {
  const hideFilters = isEmployee();
  const persistedReportFiltersRef = React.useRef(loadTransactionReportFilters());
  const persistedReportFilters = persistedReportFiltersRef.current;

  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [transactions, setTransactions] = React.useState<Transaction[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [addonsPricing, setAddonsPricing] = React.useState<AddonsPricing>(
    DEFAULT_ADDONS_PRICING,
  );

  const [selectedCustomer, setSelectedCustomer] = React.useState<string>(
    persistedReportFilters?.selectedCustomer ?? "",
  );
  const [dateFrom, setDateFrom] = React.useState<Dayjs>(
    () =>
      parsePersistedReportDay(persistedReportFilters?.dateFrom) ?? dayjs(),
  );
  const [dateTo, setDateTo] = React.useState<Dayjs>(
    () => parsePersistedReportDay(persistedReportFilters?.dateTo) ?? dayjs(),
  );

  const [loadPage, setLoadPage] = React.useState(0);
  const [loadRowsPerPage, setLoadRowsPerPage] = React.useState(50);
  const [payPage, setPayPage] = React.useState(0);
  const [payRowsPerPage, setPayRowsPerPage] = React.useState(50);
  const [backdatePage, setBackdatePage] = React.useState(0);
  const [backdateRowsPerPage, setBackdateRowsPerPage] = React.useState(50);
  const [backdatePickupPage, setBackdatePickupPage] = React.useState(0);
  const [backdatePickupRowsPerPage, setBackdatePickupRowsPerPage] =
    React.useState(50);

  const loadTableRef = React.useRef<HTMLDivElement>(null);
  const payTableRef = React.useRef<HTMLDivElement>(null);
  const backdateTableRef = React.useRef<HTMLDivElement>(null);
  const backdatePickupTableRef = React.useRef<HTMLDivElement>(null);

  const scrollTableToTop = (ref: React.RefObject<HTMLDivElement | null>) => {
    ref.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Cash count vs system (cash-only; excludes GCash). */
  const initialCashPersistedRef = React.useRef(loadCashCountPersisted());
  const cashCountsFromPopupRef = React.useRef(
    hasCashDenominationInput(
      initialCashPersistedRef.current?.denominations ??
        emptyCashDenominationCounts(),
    ) || Boolean(initialCashPersistedRef.current?.anyAmount?.trim()),
  );

  const [cashPanukliInput, setCashPanukliInput] = React.useState(() =>
    sanitizeSignedMoneyFieldInput(initialCashPersistedRef.current?.panukli ?? ""),
  );
  const [cashAnyAmountInput, setCashAnyAmountInput] = React.useState(() =>
    sanitizeMoneyFieldInput(initialCashPersistedRef.current?.anyAmount ?? ""),
  );
  const [cashOnHandInput, setCashOnHandInput] = React.useState(() =>
    sanitizeSignedMoneyFieldInput(
      initialCashPersistedRef.current?.cashOnHand ?? "",
    ),
  );
  const [cashCountPopupOpen, setCashCountPopupOpen] = React.useState(false);
  const cashOnHandFieldRef = React.useRef<HTMLDivElement>(null);
  const [cashDenominationCounts, setCashDenominationCounts] =
    React.useState<CashDenominationCounts>(
      () =>
        initialCashPersistedRef.current?.denominations ??
        emptyCashDenominationCounts(),
    );

  const handleCashDenominationCountsChange = React.useCallback(
    (counts: CashDenominationCounts) => {
      cashCountsFromPopupRef.current = true;
      setCashDenominationCounts(counts);
    },
    [],
  );

  const handleCashAnyAmountChange = React.useCallback((value: string) => {
    cashCountsFromPopupRef.current = true;
    setCashAnyAmountInput(value);
  }, []);

  const clearCashCountFields = React.useCallback(() => {
    cashCountsFromPopupRef.current = true;
    setCashDenominationCounts(emptyCashDenominationCounts());
    setCashOnHandInput("");
    setCashAnyAmountInput("");
  }, []);

  React.useEffect(() => {
    saveCashCountPersisted({
      panukli: cashPanukliInput,
      cashOnHand: cashOnHandInput,
      anyAmount: cashAnyAmountInput,
      denominations: cashDenominationCounts,
    });
  }, [
    cashPanukliInput,
    cashOnHandInput,
    cashAnyAmountInput,
    cashDenominationCounts,
  ]);

  React.useEffect(() => {
    if (hideFilters) return;
    saveTransactionReportFilters({
      selectedCustomer,
      dateFrom: dateFrom.isValid() ? dateFrom.format("YYYY-MM-DD") : undefined,
      dateTo: dateTo.isValid() ? dateTo.format("YYYY-MM-DD") : undefined,
    });
  }, [dateFrom, dateTo, hideFilters, selectedCustomer]);

  // Reset pages when filters change
  React.useEffect(() => {
    setLoadPage(0);
    setPayPage(0);
    setBackdatePage(0);
    setBackdatePickupPage(0);
  }, [selectedCustomer, dateFrom, dateTo]);

  React.useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);
        const [customerData, transactionData, pricingData] = await Promise.all([
          customerService.getAll(),
          transactionService.getAll(),
          addonsPricingService.get(),
        ]);
        setCustomers(customerData);
        setAddonsPricing(pricingData);
        setTransactions(
          transactionData.filter(
            (t) =>
              !t.isDeleted &&
              !(t as Transaction & { isdeleted?: boolean }).isdeleted,
          ),
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to load reports.",
        );
        setAddonsPricing(DEFAULT_ADDONS_PRICING);
      } finally {
        setLoading(false);
      }
    };

    void loadData();
  }, []);

  const filteredByCustomer = React.useMemo(() => {
    if (!selectedCustomer) return transactions;
    return transactions.filter((transaction) => {
      const tx = transaction as TransactionWithLegacyFields;
      return (transaction.customerId || tx.customerid) === selectedCustomer;
    });
  }, [selectedCustomer, transactions]);

  const loadReportRows = React.useMemo(() => {
    const range = normalizeRange(dateFrom, dateTo);
    return filteredByCustomer.filter((transaction) =>
      isWithinRange(
        getTransactionFieldDate(transaction, "dateLoaded"),
        range.from,
        range.to,
      ),
    );
  }, [dateFrom, dateTo, filteredByCustomer]);

  const sortedLoadReportRows = React.useMemo(
    () =>
      [...loadReportRows].sort((a, b) =>
        compareDateTimeDesc(
          getTransactionFieldDate(a, "dateLoaded"),
          getTransactionFieldDate(b, "dateLoaded"),
        ),
      ),
    [loadReportRows],
  );

  const totalLoads = React.useMemo(() => {
    return loadReportRows.reduce((sum, transaction) => {
      const totals = getTransactionTotals(transaction, addonsPricing);
      return sum + totals.loads;
    }, 0);
  }, [addonsPricing, loadReportRows]);

  const loadReportTypeTotals = React.useMemo(
    () => sumLoadReportByType(loadReportRows),
    [loadReportRows],
  );

  const paymentReportRows = React.useMemo(() => {
    return filteredByCustomer.filter((transaction) => {
      const paymentsInRange = filterPaymentsByRange(
        transaction.paymentDetails,
        dateFrom,
        dateTo,
      );
      return paymentsInRange.length > 0;
    });
  }, [dateFrom, dateTo, filteredByCustomer]);

  const paymentRowsWithRangePayments = React.useMemo(() => {
    return paymentReportRows.map((transaction) => {
      const paymentsInRange = filterPaymentsByRange(
        transaction.paymentDetails,
        dateFrom,
        dateTo,
      );

      const amountPaidInRange = paymentsInRange.reduce(
        (sum, payment) => sum + toNumber(payment.amount),
        0,
      );

      const allPaymentsTotal = (transaction.paymentDetails || []).reduce(
        (sum, payment) => sum + toNumber(payment.amount),
        0,
      );

      const transactionTotals = getTransactionTotals(
        transaction,
        addonsPricing,
      );
      const balanceAmount = Math.max(
        transactionTotals.price - allPaymentsTotal,
        0,
      );
      const overAmount = Math.max(
        allPaymentsTotal - transactionTotals.price,
        0,
      );
      const isFullyPaid = balanceAmount <= 0;

      const paymentHistoryLines = (transaction.paymentDetails || []).map(
        (payment) => {
          const date = formatDateTime(getPaymentDate(payment));
          const amount = formatCurrency(toNumber(payment.amount));
          const mode = String(payment.mode || "-");
          return `${amount} - ${mode} - ${date}`;
        },
      );

      const mismatchedDayHistory = paymentsInRange
        .filter(
          (payment) =>
            !isSameCalendarDay(
              getPaymentDate(payment),
              getPaymentCreatedDate(payment),
            ),
        )
        .map((payment) => {
          const amount = formatCurrency(toNumber(payment.amount));
          const paidDate = formatDateTime(getPaymentDate(payment));
          const createdDate = formatDateTime(getPaymentCreatedDate(payment));
          return `${amount} - ${paidDate} - ${createdDate}`;
        });

      const hasDatePaidMismatch = mismatchedDayHistory.length > 0;

      const datePaid =
        paymentsInRange.length > 0
          ? getLatestPaymentDate(paymentsInRange)
          : null;

      const hasGcashPayment = paymentsInRange.some((payment) =>
        isGcashPaymentMode(payment.mode),
      );

      return {
        transaction,
        paymentsInRange,
        amountPaidInRange,
        allPaymentsTotal,
        paymentHistoryLines,
        mismatchedDayHistory,
        hasDatePaidMismatch,
        isFullyPaid,
        balanceAmount,
        overAmount,
        datePaid,
        hasGcashPayment,
      };
    });
  }, [addonsPricing, dateFrom, dateTo, paymentReportRows]);

  const sortedPaymentRowsWithRangePayments = React.useMemo(
    () =>
      [...paymentRowsWithRangePayments].sort((a, b) =>
        compareDateTimeDesc(a.datePaid, b.datePaid),
      ),
    [paymentRowsWithRangePayments],
  );

  const parseMoneyInput = React.useCallback((raw: string): number | null => {
    const trimmed = raw.trim().replace(/,/g, "");
    if (trimmed === "") return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }, []);

  const paymentSummary = React.useMemo(() => {
    const modeTotals: PaymentModeTotals = { cash: 0, gcash: 0 };
    let totalPayments = 0;
    let totalBalance = 0;
    let totalOver = 0;
    let totalDiscount = 0;

    paymentRowsWithRangePayments.forEach(
      ({ transaction, paymentsInRange, allPaymentsTotal }) => {
        const transactionTotals = getTransactionTotals(
          transaction,
          addonsPricing,
        );
        const diffAllTime = allPaymentsTotal - transactionTotals.price;

        if (diffAllTime < 0) {
          totalBalance += Math.abs(diffAllTime);
        } else if (diffAllTime > 0) {
          totalOver += diffAllTime;
        }

        totalDiscount += getTransactionDiscount(transaction);

        paymentsInRange.forEach((payment) => {
          const amount = Number(payment.amount || 0);
          totalPayments += amount;
          const mode = String(payment.mode || "").toLowerCase();
          if (mode === "gcash") {
            modeTotals.gcash += amount;
          } else {
            modeTotals.cash += amount;
          }
        });
      },
    );

    return {
      totalPaymentCash: modeTotals.cash,
      totalPaymentGcash: modeTotals.gcash,
      totalPayment: totalPayments,
      totalBalance,
      totalOver,
      totalDiscount,
    };
  }, [addonsPricing, paymentRowsWithRangePayments]);

  const cashDenominationActive =
    hasCashDenominationInput(cashDenominationCounts) ||
    cashAnyAmountInput.trim() !== "";
  const cashDenominationTotal = sumCashCountWithAnyAmount(
    cashDenominationCounts,
    cashAnyAmountInput,
  );
  const cashOnHandValue = cashDenominationActive
    ? String(cashDenominationTotal)
    : cashOnHandInput;

  React.useEffect(() => {
    if (!cashCountsFromPopupRef.current) return;
    if (cashDenominationActive) {
      setCashOnHandInput(
        String(
          sumCashCountWithAnyAmount(
            cashDenominationCounts,
            cashAnyAmountInput,
          ),
        ),
      );
    } else {
      setCashOnHandInput("");
    }
  }, [cashAnyAmountInput, cashDenominationActive, cashDenominationCounts]);

  const cashReconciliation = React.useMemo(() => {
    const systemCash = paymentSummary.totalPaymentCash;
    const panukliParsed = parseMoneyInput(cashPanukliInput);
    const onHandParsed = parseMoneyInput(cashOnHandValue);
    if (panukliParsed === null || onHandParsed === null) {
      return { short: 0, over: 0, countedCash: null as number | null };
    }
    const panukli = panukliParsed;
    const onHand = onHandParsed;
    const countedCash = onHand - panukli;
    if (countedCash < systemCash) {
      return {
        short: systemCash - countedCash,
        over: 0,
        countedCash,
      };
    }
    if (countedCash > systemCash) {
      return {
        short: 0,
        over: countedCash - systemCash,
        countedCash,
      };
    }
    return { short: 0, over: 0, countedCash };
  }, [
    cashOnHandValue,
    cashPanukliInput,
    parseMoneyInput,
    paymentSummary.totalPaymentCash,
  ]);

  const backdatePaymentRows = React.useMemo(() => {
    const range = normalizeRange(dateFrom, dateTo);

    return filteredByCustomer
      .map<BackdatePaymentRow | null>((transaction) => {
        const mismatchedPayments = (transaction.paymentDetails || []).filter(
          (payment) =>
            isWithinRange(
              getPaymentCreatedDate(payment),
              range.from,
              range.to,
            ) &&
            !isSameCalendarDay(
              getPaymentDate(payment),
              getPaymentCreatedDate(payment),
            ),
        );

        if (mismatchedPayments.length === 0) {
          return null;
        }

        return {
          transaction,
          payments: mismatchedPayments.map((payment) => ({
            paymentId: payment.id,
            amountPaid: toNumber(payment.amount),
            paymentDate: getPaymentDate(payment),
            createdPaymentDate: getPaymentCreatedDate(payment),
          })),
        };
      })
      .filter((row): row is BackdatePaymentRow => row !== null);
  }, [dateFrom, dateTo, filteredByCustomer]);

  const totalBackdatePayment = React.useMemo(
    () =>
      backdatePaymentRows.reduce(
        (sum, row) =>
          sum +
          row.payments.reduce((paymentSum, payment) => paymentSum + payment.amountPaid, 0),
        0,
      ),
    [backdatePaymentRows],
  );

  const backdatePickupRows = React.useMemo(() => {
    const range = normalizeRange(dateFrom, dateTo);

    return filteredByCustomer
      .flatMap<BackdatePickupRow | null>((transaction) => {
        const pickupEvents =
          transaction.pickupDetails && transaction.pickupDetails.length > 0
            ? transaction.pickupDetails.map((pickup) => ({
                datePickup: pickup.pickupDate,
                datePickupModifiedAt: pickup.datePickupModifiedAt,
                pickupLoads: toNumber(pickup.loadsCount),
              }))
            : [
                {
                  datePickup: getTransactionFieldDate(transaction, "datePickup"),
                  datePickupModifiedAt: transaction.datePickupModifiedAt,
                  pickupLoads: getTransactionTotals(transaction, addonsPricing).loads,
                },
              ];

        return pickupEvents.map((event) => {
          const { datePickup, datePickupModifiedAt, pickupLoads } = event;
          const isInRange = isWithinRange(
            datePickupModifiedAt,
            range.from,
            range.to,
          );
          if (!isInRange || !datePickup || !datePickupModifiedAt) {
            return null;
          }

          const pickupDate = dayjs(datePickup).startOf("day");
          const modifiedDate = dayjs(datePickupModifiedAt).startOf("day");
          if (!pickupDate.isBefore(modifiedDate)) {
            return null;
          }

          return {
            transaction,
            datePickup,
            datePickupModifiedAt,
            pickupLoads,
          };
        });
      })
      .filter((row): row is BackdatePickupRow => row !== null);
  }, [addonsPricing, dateFrom, dateTo, filteredByCustomer]);

  const normalizedRange = normalizeRange(dateFrom, dateTo);
  const fromText = normalizedRange.from.format("MM-DD-YYYY");
  const toText = normalizedRange.to.format("MM-DD-YYYY");

  return (
    <Box>
      <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>
        Transaction Report
      </Typography>

      {!hideFilters && (
        <Paper sx={{ p: 2, mb: 2 }}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Autocomplete
                size="small"
                options={customers}
                value={
                  customers.find(
                    (customer) => customer.id === selectedCustomer,
                  ) || null
                }
                onChange={(_, value) => setSelectedCustomer(value?.id || "")}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                getOptionLabel={(option) => option.name || ""}
                renderInput={(params) => (
                  <TextField {...params} label="Customer Filter" />
                )}
              />
            </Grid>

            <Grid size={{ xs: 12, md: 4 }}>
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <DatePicker
                  label="Date From"
                  value={dateFrom}
                  onChange={(value) => setDateFrom(value || dayjs())}
                  slotProps={{ textField: { size: "small", fullWidth: true } }}
                />
              </LocalizationProvider>
            </Grid>

            <Grid size={{ xs: 12, md: 4 }}>
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <DatePicker
                  label="Date To"
                  value={dateTo}
                  onChange={(value) => setDateTo(value || dayjs())}
                  slotProps={{ textField: { size: "small", fullWidth: true } }}
                />
              </LocalizationProvider>
            </Grid>
          </Grid>
        </Paper>
      )}

      {error ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      ) : null}

      {loading ? (
        <Box sx={{ py: 5, display: "flex", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      ) : (
        <Stack spacing={3}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
              Payment Report
            </Typography>
            <Box sx={{ mb: 2 }}>
              <Typography sx={{ fontWeight: 700 }}>
                Total payments from {fromText} - {toText}
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography>
                Total Payment Cash -{" "}
                {formatCurrency(paymentSummary.totalPaymentCash)}
              </Typography>
              <Typography>
                Total Payment Gcash -{" "}
                {formatCurrency(paymentSummary.totalPaymentGcash)}
              </Typography>
              <Typography sx={{ fontWeight: 700 }}>
                Total Payment - {formatCurrency(paymentSummary.totalPayment)}
              </Typography>
              <Typography sx={{ fontWeight: 700, color: "#f44336" }}>
                Total Backdate Payment - {formatCurrency(totalBackdatePayment)}
              </Typography>
              <Typography sx={{ fontWeight: 700, color: "#f44336" }}>
                Total Discount - {formatCurrency(paymentSummary.totalDiscount)}
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontWeight: 700 }}>
                Total Balance - {formatCurrency(paymentSummary.totalBalance)}
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontWeight: 700 }}>
                Total over - {formatCurrency(paymentSummary.totalOver)}
              </Typography>
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Cash count vs system (excluding GCash)
              </Typography>
              <Grid container spacing={2} sx={{ mb: 1 }}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Initials / Panukli"
                    value={cashPanukliInput}
                    onChange={(e) =>
                      setCashPanukliInput(
                        sanitizeSignedMoneyFieldInput(e.target.value),
                      )
                    }
                    placeholder="0"
                    size="small"
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    inputProps={{
                      inputMode: "text",
                      "aria-label": "Initials panukli amount",
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    ref={cashOnHandFieldRef}
                    label="Total cash on hand"
                    value={cashOnHandValue}
                    onChange={(e) => {
                      if (!cashDenominationActive) {
                        setCashOnHandInput(
                          sanitizeSignedMoneyFieldInput(e.target.value),
                        );
                      }
                    }}
                    placeholder="0"
                    size="small"
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    inputProps={{
                      inputMode: "text",
                      "aria-label": "Total cash on hand",
                    }}
                    sx={
                      cashDenominationActive
                        ? {
                            "& .MuiInputBase-input": {
                              color: "text.disabled",
                            },
                          }
                        : undefined
                    }
                    InputProps={{
                      readOnly: cashDenominationActive,
                      endAdornment: (
                        <InputAdornment position="end" sx={{ gap: 0.25 }}>
                          {cashOnHandValue.trim() !== "" ||
                          cashDenominationActive ? (
                            <Tooltip title="Clear total and denomination counts">
                              <IconButton
                                size="small"
                                aria-label="Clear total cash on hand"
                                onClick={clearCashCountFields}
                              >
                                <ClearIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          ) : null}
                          <Tooltip title="Count cash by denomination">
                            <IconButton
                              size="small"
                              edge="end"
                              aria-label="Count cash by denomination"
                              onClick={() => setCashCountPopupOpen(true)}
                            >
                              <CalculateOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      ),
                    }}
                  />
                </Grid>
              </Grid>
              <Typography sx={{ fontWeight: 700 }}>
                Short - {formatCurrency(cashReconciliation.short)}
              </Typography>
              <Typography sx={{ fontWeight: 700 }}>
                Over - {formatCurrency(cashReconciliation.over)}
              </Typography>
            </Box>
            <TableContainer ref={payTableRef} sx={{ maxHeight: 450 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Date Receive</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell>kg</TableCell>
                    <TableCell>load</TableCell>
                    <TableCell>price</TableCell>
                    <TableCell>Date loaded</TableCell>
                    <TableCell>Date paid</TableCell>
                    <TableCell>Amount Paid</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paymentReportRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">
                        No records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedPaymentRowsWithRangePayments
                      .slice(
                        payPage * payRowsPerPage,
                        payPage * payRowsPerPage + payRowsPerPage,
                      )
                      .map(
                        ({
                          transaction,
                          datePaid,
                          amountPaidInRange,
                          paymentHistoryLines,
                          mismatchedDayHistory,
                          hasDatePaidMismatch,
                          isFullyPaid,
                          balanceAmount,
                          overAmount,
                          hasGcashPayment,
                        }) => {
                          const totals = getTransactionTotals(
                            transaction,
                            addonsPricing,
                          );
                          const discountAmount =
                            getTransactionDiscount(transaction);

                          const mismatchTooltipTitle = (
                            <Box
                              sx={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 0.25,
                              }}
                            >
                              {mismatchedDayHistory.map((line) => (
                                <span key={line}>{line}</span>
                              ))}
                            </Box>
                          );

                          const tooltipTitle = (
                            <Box
                              sx={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 0.25,
                              }}
                            >
                              {paymentHistoryLines.length > 0 ? (
                                paymentHistoryLines.map((line) => (
                                  <span key={line}>{line}</span>
                                ))
                              ) : (
                                <span>No payment history</span>
                              )}
                              {!isFullyPaid ? (
                                <span
                                  style={{ color: "#f44336", fontWeight: 700 }}
                                >
                                  Balance - {formatCurrency(balanceAmount)}
                                </span>
                              ) : null}
                              {isFullyPaid && overAmount > 0 ? (
                                <span
                                  style={{ color: "#4caf50", fontWeight: 700 }}
                                >
                                  Over - {formatCurrency(overAmount)}
                                </span>
                              ) : null}
                            </Box>
                          );

                          return (
                            <TableRow key={`pay-${transaction.id}`}>
                              <TableCell>
                                {formatDateTime(
                                  getTransactionFieldDate(
                                    transaction,
                                    "dateReceived",
                                  ),
                                )}
                              </TableCell>
                              <TableCell>
                                {toPascalCase(
                                  transaction.customer?.name || "-",
                                )}
                              </TableCell>
                              <TableCell>{formatCount(totals.kg)}</TableCell>
                              <TableCell>{formatCount(totals.loads)}</TableCell>
                              <TableCell>
                                {formatCurrency(totals.price)}
                              </TableCell>
                              <TableCell>
                                {formatDateTime(
                                  getTransactionFieldDate(
                                    transaction,
                                    "dateLoaded",
                                  ),
                                )}
                              </TableCell>
                              <TableCell>
                                <Stack
                                  direction="row"
                                  spacing={0.75}
                                  alignItems="center"
                                >
                                  <span>{formatDateTime(datePaid)}</span>
                                  {hasDatePaidMismatch ? (
                                    <Tooltip title={mismatchTooltipTitle} arrow>
                                      <Box
                                        component="span"
                                        sx={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                        }}
                                      >
                                        <WarningAmberIcon
                                          sx={{
                                            color: "#f44336",
                                            fontSize: 18,
                                          }}
                                        />
                                      </Box>
                                    </Tooltip>
                                  ) : null}
                                </Stack>
                              </TableCell>
                              <TableCell>
                                <Stack
                                  direction="row"
                                  spacing={0.75}
                                  alignItems="center"
                                >
                                  <span>
                                    {formatCurrency(amountPaidInRange)}
                                  </span>
                                  {hasGcashPayment ? <GcashIcon size={18} /> : null}
                                  <Tooltip title={tooltipTitle} arrow>
                                    <Box
                                      component="span"
                                      sx={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                      }}
                                    >
                                      {isFullyPaid ? (
                                        <InfoOutlinedIcon
                                          sx={{
                                            color: "#4caf50",
                                            fontSize: 18,
                                          }}
                                        />
                                      ) : (
                                        <WarningAmberIcon
                                          sx={{
                                            color: "#f44336",
                                            fontSize: 18,
                                          }}
                                        />
                                      )}
                                    </Box>
                                  </Tooltip>
                                  {discountAmount > 0 ? (
                                    <Tooltip
                                      title={`Discount - ${formatCurrency(discountAmount)}`}
                                      arrow
                                    >
                                      <Box
                                        component="span"
                                        sx={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          width: 18,
                                          height: 18,
                                          borderRadius: "50%",
                                          border: "1.5px solid",
                                          borderColor: "#f44336",
                                          color: "#f44336",
                                          fontSize: 11,
                                          fontWeight: 700,
                                          lineHeight: 1,
                                          flexShrink: 0,
                                        }}
                                      >
                                        D
                                      </Box>
                                    </Tooltip>
                                  ) : null}
                                </Stack>
                              </TableCell>
                            </TableRow>
                          );
                        },
                      )
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              rowsPerPageOptions={[25, 50, 100, 200]}
              component="div"
              count={paymentReportRows.length}
              rowsPerPage={payRowsPerPage}
              page={payPage}
              onPageChange={(_, newPage) => {
                setPayPage(newPage);
                scrollTableToTop(payTableRef);
              }}
              onRowsPerPageChange={(e) => {
                setPayRowsPerPage(parseInt(e.target.value, 10));
                setPayPage(0);
                scrollTableToTop(payTableRef);
              }}
            />

          </Paper>

          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
              Load Report
            </Typography>
            <TableContainer ref={loadTableRef} sx={{ maxHeight: 450 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Date Receive</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell>kg</TableCell>
                    <TableCell>load</TableCell>
                    <TableCell>price</TableCell>
                    <TableCell>Date loaded</TableCell>
                    <TableCell>Date paid</TableCell>
                    <TableCell>Date pickup</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loadReportRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">
                        No records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedLoadReportRows
                      .slice(
                        loadPage * loadRowsPerPage,
                        loadPage * loadRowsPerPage + loadRowsPerPage,
                      )
                      .map((transaction) => {
                        const totals = getTransactionTotals(
                          transaction,
                          addonsPricing,
                        );
                        return (
                          <TableRow key={`load-${transaction.id}`}>
                            <TableCell>
                              {formatDateTime(
                                getTransactionFieldDate(
                                  transaction,
                                  "dateReceived",
                                ),
                              )}
                            </TableCell>
                            <TableCell>
                              {toPascalCase(transaction.customer?.name || "-")}
                            </TableCell>
                            <TableCell>{formatCount(totals.kg)}</TableCell>
                            <TableCell>{formatCount(totals.loads)}</TableCell>
                            <TableCell>
                              {formatCurrency(totals.price)}
                            </TableCell>
                            <TableCell>
                              {formatDateTime(
                                getTransactionFieldDate(
                                  transaction,
                                  "dateLoaded",
                                ),
                              )}
                            </TableCell>
                            <TableCell>
                              {formatDateTime(totals.latestPaymentDate)}
                            </TableCell>
                            <TableCell>
                              {formatDateTime(
                                getTransactionFieldDate(
                                  transaction,
                                  "datePickup",
                                ),
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              rowsPerPageOptions={[25, 50, 100, 200]}
              component="div"
              count={loadReportRows.length}
              rowsPerPage={loadRowsPerPage}
              page={loadPage}
              onPageChange={(_, newPage) => {
                setLoadPage(newPage);
                scrollTableToTop(loadTableRef);
              }}
              onRowsPerPageChange={(e) => {
                setLoadRowsPerPage(parseInt(e.target.value, 10));
                setLoadPage(0);
                scrollTableToTop(loadTableRef);
              }}
            />

            <Box sx={{ mt: 2 }}>
              <Typography sx={{ fontWeight: 700 }}>
                Total load from {fromText} - {toText}
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontWeight: 700 }}>
                Total Loads - {formatCount(totalLoads)}
              </Typography>
              <Typography sx={{ fontWeight: 700 }}>
                {formatKgWithAvg(
                  "Total Clothes KG",
                  loadReportTypeTotals.clothesKg,
                  loadReportTypeTotals.clothesLoads,
                  loadReportTypeTotals.clothesAvgKg,
                )}
              </Typography>
              <Typography sx={{ fontWeight: 700 }}>
                {formatKgWithAvg(
                  "Total Beddings KG",
                  loadReportTypeTotals.beddingsKg,
                  loadReportTypeTotals.beddingsLoads,
                  loadReportTypeTotals.beddingsAvgKg,
                )}
              </Typography>
              <Typography sx={{ fontWeight: 700 }}>
                Total Comforter - {formatCount(loadReportTypeTotals.comforterLoads)}
              </Typography>
              <Typography sx={{ fontWeight: 700 }}>
                {formatKgWithAvg(
                  "Total KG Load",
                  loadReportTypeTotals.totalKgLoad,
                  loadReportTypeTotals.totalKgLoads,
                  loadReportTypeTotals.totalKgLoadAvg,
                )}
              </Typography>
            </Box>
          </Paper>

          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
              Backdate Payment Report
            </Typography>
            <TableContainer ref={backdateTableRef} sx={{ maxHeight: 450 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Date Receive</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell>kg</TableCell>
                    <TableCell>load</TableCell>
                    <TableCell>price</TableCell>
                    <TableCell>Date paid</TableCell>
                    <TableCell>Created date paid</TableCell>
                    <TableCell>Amount paid</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {backdatePaymentRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">
                        No records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    backdatePaymentRows
                      .slice(
                        backdatePage * backdateRowsPerPage,
                        backdatePage * backdateRowsPerPage +
                          backdateRowsPerPage,
                      )
                      .map(({ transaction, payments }) => {
                        const totals = getTransactionTotals(
                          transaction,
                          addonsPricing,
                        );

                        return (
                          <TableRow key={`backdate-${transaction.id}`}>
                            <TableCell>
                              {formatDateTime(
                                getTransactionFieldDate(
                                  transaction,
                                  "dateReceived",
                                ),
                              )}
                            </TableCell>
                            <TableCell>
                              {toPascalCase(transaction.customer?.name || "-")}
                            </TableCell>
                            <TableCell>{formatCount(totals.kg)}</TableCell>
                            <TableCell>{formatCount(totals.loads)}</TableCell>
                            <TableCell>
                              {formatCurrency(totals.price)}
                            </TableCell>
                            <TableCell>
                              <Stack spacing={0.5}>
                                {payments.map((payment) => (
                                  <Box
                                    key={`${payment.paymentId}-paid`}
                                    sx={{ color: "#f57c00", fontWeight: 700 }}
                                  >
                                    {formatDateTime(payment.paymentDate)}
                                  </Box>
                                ))}
                              </Stack>
                            </TableCell>
                            <TableCell>
                              <Stack spacing={0.5}>
                                {payments.map((payment) => (
                                  <Box
                                    key={`${payment.paymentId}-created`}
                                    sx={{ color: "#2196f3", fontWeight: 700 }}
                                  >
                                    {formatDateTime(payment.createdPaymentDate)}
                                  </Box>
                                ))}
                              </Stack>
                            </TableCell>
                            <TableCell>
                              <Stack spacing={0.5}>
                                {payments.map((payment) => (
                                  <span key={`${payment.paymentId}-amount`}>
                                    {formatCurrency(payment.amountPaid)}
                                  </span>
                                ))}
                              </Stack>
                            </TableCell>
                          </TableRow>
                        );
                      })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              rowsPerPageOptions={[25, 50, 100, 200]}
              component="div"
              count={backdatePaymentRows.length}
              rowsPerPage={backdateRowsPerPage}
              page={backdatePage}
              onPageChange={(_, newPage) => {
                setBackdatePage(newPage);
                scrollTableToTop(backdateTableRef);
              }}
              onRowsPerPageChange={(e) => {
                setBackdateRowsPerPage(parseInt(e.target.value, 10));
                setBackdatePage(0);
                scrollTableToTop(backdateTableRef);
              }}
            />
          </Paper>

          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
              Backdate Date Pickup Report
            </Typography>
            <TableContainer ref={backdatePickupTableRef} sx={{ maxHeight: 450 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Date Receive</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell>kg</TableCell>
                    <TableCell>load</TableCell>
                    <TableCell>price</TableCell>
                    <TableCell>Date loaded</TableCell>
                    <TableCell>Date Pickup</TableCell>
                    <TableCell>Date Pickup Modified</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {backdatePickupRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">
                        No records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    backdatePickupRows
                      .slice(
                        backdatePickupPage * backdatePickupRowsPerPage,
                        backdatePickupPage * backdatePickupRowsPerPage +
                          backdatePickupRowsPerPage,
                      )
                      .map(
                        ({
                          transaction,
                          datePickup,
                          datePickupModifiedAt,
                          pickupLoads,
                        }) => {
                          const totals = getTransactionTotals(
                            transaction,
                            addonsPricing,
                          );

                          return (
                            <TableRow
                              key={`backdate-pickup-${transaction.id}-${datePickup}-${datePickupModifiedAt}`}
                              sx={{ backgroundColor: "#fff3e0" }}
                            >
                              <TableCell>
                                {formatDateTime(
                                  getTransactionFieldDate(
                                    transaction,
                                    "dateReceived",
                                  ),
                                )}
                              </TableCell>
                              <TableCell>
                                {toPascalCase(
                                  transaction.customer?.name || "-",
                                )}
                              </TableCell>
                              <TableCell>{formatCount(totals.kg)}</TableCell>
                              <TableCell>{formatCount(pickupLoads)}</TableCell>
                              <TableCell>
                                {formatCurrency(totals.price)}
                              </TableCell>
                              <TableCell>
                                {formatDateTime(
                                  getTransactionFieldDate(
                                    transaction,
                                    "dateLoaded",
                                  ),
                                )}
                              </TableCell>
                              <TableCell>
                                <Box sx={{ color: "#f57c00", fontWeight: 700 }}>
                                  {formatDateTime(datePickup)}
                                </Box>
                              </TableCell>
                              <TableCell>
                                <Box sx={{ color: "#2196f3", fontWeight: 700 }}>
                                  {formatDateTime(datePickupModifiedAt)}
                                </Box>
                              </TableCell>
                            </TableRow>
                          );
                        },
                      )
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              rowsPerPageOptions={[25, 50, 100, 200]}
              component="div"
              count={backdatePickupRows.length}
              rowsPerPage={backdatePickupRowsPerPage}
              page={backdatePickupPage}
              onPageChange={(_, newPage) => {
                setBackdatePickupPage(newPage);
                scrollTableToTop(backdatePickupTableRef);
              }}
              onRowsPerPageChange={(e) => {
                setBackdatePickupRowsPerPage(parseInt(e.target.value, 10));
                setBackdatePickupPage(0);
                scrollTableToTop(backdatePickupTableRef);
              }}
            />
          </Paper>
        </Stack>
      )}
      <CashCountPopup
        open={cashCountPopupOpen}
        anchorRef={cashOnHandFieldRef}
        counts={cashDenominationCounts}
        anyAmount={cashAnyAmountInput}
        onAnyAmountChange={handleCashAnyAmountChange}
        onCountsChange={handleCashDenominationCountsChange}
        onClearAll={clearCashCountFields}
        onClose={() => setCashCountPopupOpen(false)}
      />
    </Box>
  );
};

export default TransactionReport;
