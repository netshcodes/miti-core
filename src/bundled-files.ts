import holidays2083 from "../data/holidays/2083.json";
import panchang2083 from "../data/panchang/2083.json";

export const BUNDLED_HOLIDAY_FILES: ReadonlyMap<number, unknown> = new Map<number, unknown>([
  [2083, holidays2083],
]);

export const BUNDLED_PANCHANG_FILES: ReadonlyMap<number, unknown> = new Map<number, unknown>([
  [2083, panchang2083],
]);
