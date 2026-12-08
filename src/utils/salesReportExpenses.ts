import dayjs, { type Dayjs } from "dayjs";
import type { ExpenseItem } from "../services/expenseItemService";
import type { ExpenseRecord } from "../services/expenseRecordService";

const ELECTRIC_BILL_NAME_PATTERN = /electric|meralco/i;

export const isElectricBillExpenseItem = (item: ExpenseItem): boolean =>
  ELECTRIC_BILL_NAME_PATTERN.test(item.name.trim());

export const getElectricBillExpenseItemIds = (
  expenseItems: ExpenseItem[],
): Set<string> =>
  new Set(
    expenseItems.filter(isElectricBillExpenseItem).map((item) => item.id),
  );

export const isElectricBillRecord = (
  record: ExpenseRecord,
  electricBillItemIds: Set<string>,
): boolean =>
  record.source === "expense" &&
  !record.isExternalUsage &&
  !!record.expenseItemId &&
  electricBillItemIds.has(record.expenseItemId);

const toNumber = (value: unknown): number => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
};

export const hasElectricBillInMonth = (
  expenseRecords: ExpenseRecord[],
  electricBillItemIds: Set<string>,
  month: Dayjs,
): boolean =>
  expenseRecords.some((r) => {
    if (!isElectricBillRecord(r, electricBillItemIds)) return false;
    const d = dayjs(typeof r.date === "string" ? r.date : "");
    return d.isValid() && d.isSame(month, "month") && d.isSame(month, "year");
  });

export type ElectricBillEstimate = {
  amount: number;
  basedOnMonth: Dayjs;
  expenseItemName: string;
};

export const getElectricBillEstimateForMonth = (
  expenseRecords: ExpenseRecord[],
  expenseItems: ExpenseItem[],
  month: Dayjs,
): ElectricBillEstimate | null => {
  const electricBillItemIds = getElectricBillExpenseItemIds(expenseItems);
  if (electricBillItemIds.size === 0) return null;

  if (hasElectricBillInMonth(expenseRecords, electricBillItemIds, month)) {
    return null;
  }

  const monthStart = month.startOf("month");
  const priorRecords = expenseRecords.filter((r) => {
    if (!isElectricBillRecord(r, electricBillItemIds)) return false;
    const d = dayjs(typeof r.date === "string" ? r.date : "");
    return d.isValid() && d.isBefore(monthStart, "day");
  });

  if (priorRecords.length === 0) return null;

  const byMonth = new Map<string, { total: number; month: Dayjs }>();
  for (const r of priorRecords) {
    const d = dayjs(typeof r.date === "string" ? r.date : "");
    const key = d.format("YYYY-MM");
    const amount = r.amount == null ? 0 : toNumber(r.amount);
    const existing = byMonth.get(key);
    if (existing) {
      existing.total += amount;
    } else {
      byMonth.set(key, { total: amount, month: d.startOf("month") });
    }
  }

  let latest: { total: number; month: Dayjs } | null = null;
  for (const entry of byMonth.values()) {
    if (!latest || entry.month.isAfter(latest.month)) {
      latest = entry;
    }
  }

  if (!latest || latest.total <= 0) return null;

  const electricItem = expenseItems.find(isElectricBillExpenseItem);

  return {
    amount: latest.total,
    basedOnMonth: latest.month,
    expenseItemName: electricItem?.name ?? "Electric Bill",
  };
};

/** Only estimate for the current calendar month when the bill has not been recorded yet. */
export const shouldApplyElectricBillEstimate = (month: Dayjs): boolean =>
  month.isValid() &&
  month.isSame(dayjs(), "month") &&
  month.isSame(dayjs(), "year");
