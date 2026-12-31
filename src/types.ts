import type { BsDate } from "@netsh/miti";

export type { BsDate };

/** Day classification shared by festivals, holidays and suva sait. */
export type DayCategory = "publicHoliday" | "festival" | "suvaSait";

export interface SuvaSaitWindow {
  readonly label: string;
  readonly startsAt: string;
  readonly endsAt: string;
}

/**
 * Panchang fields for a single day. Mirrors `PanchangRecord` from
 * `docs/architecture.md` without the date, which is already the lookup key.
 */
export interface TithiInfo {
  readonly tithi: string;
  readonly paksha: string;
  readonly tithiNumber?: number;
  readonly tithiNe?: string;
  readonly nakshatra?: string;
  readonly yoga?: string;
  readonly karana?: string;
  readonly rashi?: string;
  readonly sunrise?: string;
  readonly sunset?: string;
  readonly suvaSait?: readonly SuvaSaitWindow[];
}

export interface PanchangRecord extends TithiInfo {
  readonly bsDate: BsDate;
}

/**
 * Tithi metadata returned by a lookup. `verified` mirrors the year-level
 * `verified` flag of the panchang file when the tithi came from curated
 * panchang data; it is absent when a calculator computed the tithi.
 */
export interface ResolvedTithiInfo extends TithiInfo {
  readonly verified?: boolean;
}

export interface FestivalRecord {
  readonly id: string;
  readonly bsDate: BsDate;
  readonly nameEn: string;
  readonly nameNe: string;
  readonly category: DayCategory;
  readonly description?: string;
  readonly source: string;
  readonly verified: boolean;
}

export interface HolidayRecord {
  readonly bsDate: BsDate;
  readonly nameEn: string;
  readonly nameNe: string;
  readonly category: "publicHoliday";
  readonly description?: string;
  readonly source: string;
  readonly verified: boolean;
}

export interface DayMetadata {
  readonly tithi?: ResolvedTithiInfo;
  readonly festivals: readonly FestivalRecord[];
  readonly holidays: readonly HolidayRecord[];
  readonly isHoliday: boolean;
  readonly source: string;
  readonly verified: boolean;
}
