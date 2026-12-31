import type { BsDate } from "@netsh/miti";

import { isSameBsDate } from "./bs-date.js";
import { MitiCoreError } from "./errors.js";
import {
  bundledHolidayLoader,
  getHolidaysForBsYear,
  type HolidayLoader,
} from "./holidays.js";
import {
  astronomicalTithiCalculator,
  bundledPanchangLoader,
  getTithiForBsDate,
  type PanchangLoader,
  type TithiCalculator,
} from "./panchang.js";
import type {
  DayMetadata,
  FestivalRecord,
  ResolvedTithiInfo,
} from "./types.js";

/**
 * Injectable festival source. No bundled festival dataset ships yet, so the
 * default loader returns an empty array; hosts can supply curated records.
 */
export type FestivalLoader = (bsYear: number) => readonly FestivalRecord[];

const EMPTY_FESTIVALS: readonly FestivalRecord[] = Object.freeze([]);

export const emptyFestivalLoader: FestivalLoader = () => EMPTY_FESTIVALS;

export interface DayMetadataDeps {
  readonly holidayLoader: HolidayLoader;
  readonly festivalLoader: FestivalLoader;
  readonly panchangLoader: PanchangLoader;
  readonly tithiCalculator: TithiCalculator;
}

export const defaultDayMetadataDeps: DayMetadataDeps = {
  holidayLoader: bundledHolidayLoader,
  festivalLoader: emptyFestivalLoader,
  panchangLoader: bundledPanchangLoader,
  tithiCalculator: astronomicalTithiCalculator,
};

const DAY_METADATA_SOURCE = "miti-core";

/**
 * Aggregates holiday, festival and tithi metadata for one BS day.
 *
 * - `isHoliday` is true when a public holiday record or a public-holiday
 *   festival falls on the day.
 * - `verified` is true only when every contributing holiday and festival
 *   record is verified and any tithi resolved from curated panchang data
 *   comes from a file marked `verified: true` (with no records this is
 *   vacuously true). A computed tithi carries no provenance and does not
 *   affect the flag.
 * - A missing tithi is a normal state: the not-implemented calculator seam is
 *   swallowed, any other error propagates.
 */
export function getDayMetadata(
  bsDate: BsDate,
  deps: DayMetadataDeps = defaultDayMetadataDeps,
): DayMetadata {
  const holidays = getHolidaysForBsYear(bsDate.year, deps.holidayLoader).filter(
    (record) => isSameBsDate(record.bsDate, bsDate),
  );

  const festivals = deps
    .festivalLoader(bsDate.year)
    .filter((record) => isSameBsDate(record.bsDate, bsDate));

  const tithi = resolveTithi(bsDate, deps);

  const isHoliday =
    holidays.length > 0 ||
    festivals.some((festival) => festival.category === "publicHoliday");

  const verified =
    holidays.every((holiday) => holiday.verified) &&
    festivals.every((festival) => festival.verified) &&
    (tithi === undefined || tithi.verified !== false);

  return {
    festivals,
    holidays,
    isHoliday,
    source: DAY_METADATA_SOURCE,
    verified,
    ...(tithi !== undefined ? { tithi } : {}),
  };
}

function resolveTithi(
  bsDate: BsDate,
  deps: DayMetadataDeps,
): ResolvedTithiInfo | undefined {
  try {
    return getTithiForBsDate(bsDate, {
      loader: deps.panchangLoader,
      calculator: deps.tithiCalculator,
    });
  } catch (error) {
    if (
      error instanceof MitiCoreError &&
      error.code === "TITHI_CALCULATION_NOT_IMPLEMENTED"
    ) {
      return undefined;
    }
    throw error;
  }
}
