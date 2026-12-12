import dayjs from "dayjs";
import type { Transaction } from "../services/transactionService";
import type { AddonsPricing } from "../services/addonsPricingService";
import { toPascalCase } from "./stringUtils";
import { getTransactionAmountDue } from "./pricing";
import { getTransactionNoteDetailLines } from "./transactionNoteDetails";

export interface TransactionListRow {
  id: string;
  dateReceived: string | null;
  customer: string;
  kg: number;
  loads: number;
  price: number;
  dateLoaded: string | null;
  datePaid: string | null;
  datePickup: string | null;
  deletedDate: string | null;
}

const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("MM-DD-YY h:mm A") : "-";
};

const formatPrice = (value: number): string =>
  `₱${value.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const buildTransactionListRow = (
  transaction: Transaction,
  addonsPricing: AddonsPricing,
): TransactionListRow => {
  const tx = transaction as Transaction & {
    datereceived?: string;
    dateloaded?: string;
    datepickup?: string;
    deleteddate?: string;
  };

  const loadDetails = transaction.loadDetails || [];
  const totalKg = loadDetails.reduce(
    (sum, load) => sum + Number(load.kg || 0),
    0,
  );
  const totalLoads = loadDetails.reduce(
    (sum, load) => sum + Number(load.loads || 0),
    0,
  );

  const payments = transaction.paymentDetails || [];
  const datePaid =
    payments.length > 0 ? payments[payments.length - 1].paymentDate : null;

  const txRecord = transaction as unknown as Record<string, unknown>;
  const totalPrice = getTransactionAmountDue(
    { ...transaction, loadDetails },
    addonsPricing,
  );

  const deletedDateRaw =
    transaction.deletedDate ??
    tx.deleteddate ??
    (txRecord.deleteddate as string | undefined) ??
    (txRecord.deletedDate as string | undefined) ??
    null;

  return {
    id: transaction.id,
    dateReceived: tx.dateReceived || tx.datereceived || null,
    customer: toPascalCase(transaction.customer?.name || "Unknown"),
    kg: totalKg,
    loads: totalLoads,
    price: totalPrice,
    dateLoaded: tx.dateLoaded || tx.dateloaded || null,
    datePaid,
    datePickup: tx.datePickup || tx.datepickup || null,
    deletedDate: deletedDateRaw,
  };
};

export interface CustomerHistoryLoadLine {
  loadType: string;
  kg: number;
  loads: number;
  nickname?: string;
}

export interface CustomerTransactionHistoryRow extends TransactionListRow {
  loadLines: CustomerHistoryLoadLine[];
  noteDetails: string[];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function toMixedFraction(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (Number.isInteger(value)) return String(value);

  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const whole = Math.floor(abs);
  const frac = abs - whole;

  const candidates = [2, 4, 8, 16];
  let best: { num: number; den: number; err: number } | null = null;

  for (const den of candidates) {
    const num = Math.round(frac * den);
    const err = Math.abs(frac - num / den);
    if (best == null || err < best.err) best = { num, den, err };
  }

  if (!best) return `${value}`;

  if (best.num === best.den) {
    return `${sign}${whole + 1}`;
  }

  if (best.num === 0 || best.err > 1e-6) {
    return `${sign}${whole}`;
  }

  const g = gcd(best.num, best.den);
  const num = best.num / g;
  const den = best.den / g;

  if (whole === 0) return `${sign}${num}/${den}`;
  return `${sign}${whole} ${num}/${den}`;
}

export const formatTransactionDateReceivedParts = (
  value: string | null | undefined,
): { date: string; time: string } | null => {
  if (!value) return null;
  const d = dayjs(value);
  if (!d.isValid()) return null;
  return { date: d.format("MM-DD-YY"), time: d.format("h:mm A") };
};

export const buildCustomerTransactionHistoryRow = (
  transaction: Transaction,
  addonsPricing: AddonsPricing,
): CustomerTransactionHistoryRow => {
  const base = buildTransactionListRow(transaction, addonsPricing);
  const loadDetails = transaction.loadDetails || [];
  const loadLines: CustomerHistoryLoadLine[] =
    loadDetails.length === 0
      ? []
      : loadDetails.map((load) => ({
          loadType: load.type || "Load",
          kg: Number(load.kg || 0),
          loads: Number(load.loads || 0),
          nickname: load.nickname || "",
        }));

  const txRecord = transaction as unknown as Record<string, unknown>;
  const noteDetails = getTransactionNoteDetailLines({
    notes: transaction.notes,
    isDelivered: transaction.isDelivered,
    whitePrice: txRecord.whitePrice as number | undefined,
    fabconQty: txRecord.fabconQty as number | undefined,
    detergentQty: txRecord.detergentQty as number | undefined,
    colorSafeQty: txRecord.colorSafeQty as number | undefined,
    whiteprice: txRecord.whiteprice as number | undefined,
    fabconqty: txRecord.fabconqty as number | undefined,
    detergentqty: txRecord.detergentqty as number | undefined,
    colorsafeqty: txRecord.colorsafeqty as number | undefined,
    isdelivered: txRecord.isdelivered as boolean | undefined,
  });

  return { ...base, loadLines, noteDetails };
};

export const formatTransactionListCell = (
  field: keyof TransactionListRow,
  row: TransactionListRow,
): string => {
  switch (field) {
    case "dateReceived":
    case "dateLoaded":
    case "datePaid":
    case "datePickup":
    case "deletedDate":
      return formatDateTime(row[field]);
    case "price":
      return formatPrice(row.price);
    case "kg":
      return row.kg > 0 ? String(row.kg) : "-";
    case "loads":
      return row.loads > 0 ? String(row.loads) : "-";
    default:
      return String(row[field] ?? "-");
  }
};
