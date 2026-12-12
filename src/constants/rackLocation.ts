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
