import dayjs from "dayjs";
import type { Transaction } from "../services/transactionService";
import { isTransactionTransferred } from "../utils/transactionTransfer";
import { isFullyPickedUp } from "../utils/transactionPickup";

/**
 * Where folded laundry is stored.
 * 0 sits on the floor. 1–4 are the four rack layers above it.
 */
export const RACK_LOCATION = {
  FLOOR: 0,
  LAYER_1: 1,
  LAYER_2: 2,
  LAYER_3: 3,
  LAYER_4: 4,
} as const;

export type RackLocation = (typeof RACK_LOCATION)[keyof typeof RACK_LOCATION];

export const RACK_LOCATION_FIELD = "rackLocation";

export const RACK_LOCATION_LABEL = "Location";

export const RACK_LOCATION_COLUMN_HEADER = "Loc";

export const RACK_LOCATION_UNSET_LABEL = "Not placed";

export const RACK_LOCATION_VALUES: readonly RackLocation[] = [
  RACK_LOCATION.FLOOR,
  RACK_LOCATION.LAYER_1,
  RACK_LOCATION.LAYER_2,
  RACK_LOCATION.LAYER_3,
  RACK_LOCATION.LAYER_4,
];

/** Staff-facing hint. 0 is a real slot (the floor), not "unset". */
export const RACK_LOCATION_HINT = "0 = floor · 1–4 = rack layers";

export const RACK_LOCATION_REQUIRES_LOADED_MESSAGE =
  "Rack location can only be set after the transaction is loaded or marked as transferred.";

export const RACK_LOCATION_BLOCK_LOAD_STATE_MESSAGE =
  "Clear the rack location (Loc) before removing loaded or transferred status.";

export const RACK_LOCATION_LOCKED_AFTER_PICKUP_MESSAGE =
  "Rack location cannot be changed after the transaction has been fully released or picked up.";

export const parseRackLocation = (value: unknown): RackLocation | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed)) return null;
  return (RACK_LOCATION_VALUES as readonly number[]).includes(parsed)
    ? (parsed as RackLocation)
    : null;
};

export const rackLocationTitle = (value: RackLocation): string =>
  value === RACK_LOCATION.FLOOR ? "Floor" : `Layer ${value}`;

/** Loaded laundry, or transferred (returned) laundry waiting on the rack. */
export const hasTransactionRackLocation = (
  transaction: Transaction | null | undefined,
): boolean => {
  if (!transaction) return false;
  const row = transaction as unknown as Record<string, unknown>;
  return parseRackLocation(row.rackLocation ?? row.racklocation) != null;
};

export const canAssignTransactionRackLocation = (
  transaction: Transaction,
): boolean => {
  // Partial pickup still leaves laundry on the rack — Loc stays editable.
  if (isFullyPickedUp(transaction)) return false;
  if (isTransactionTransferred(transaction)) return true;
  const tx = transaction as Transaction & { dateloaded?: string };
  const dateLoaded = transaction.dateLoaded || tx.dateloaded;
  if (!dateLoaded) return false;
  return dayjs(dateLoaded).isValid();
};

export const canEditTransactionRackLocation = (
  transaction: Transaction,
): boolean => canAssignTransactionRackLocation(transaction);

export const getTransactionRackLocationEditBlockMessage = (
  transaction: Transaction,
): string => {
  if (isFullyPickedUp(transaction)) {
    return RACK_LOCATION_LOCKED_AFTER_PICKUP_MESSAGE;
  }
  const tx = transaction as Transaction & { dateloaded?: string };
  const loaded =
    isTransactionTransferred(transaction) ||
    Boolean(
      transaction.dateLoaded || tx.dateloaded
        ? dayjs(transaction.dateLoaded || tx.dateloaded).isValid()
        : false,
    );
  if (!loaded) {
    return RACK_LOCATION_REQUIRES_LOADED_MESSAGE;
  }
  return "";
};
