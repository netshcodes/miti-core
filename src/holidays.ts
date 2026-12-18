import holidays2083Json from "../data/holidays/2083.json";

import { memoizeByLoaderYear } from "./cache.js";
import { MitiCoreError } from "./errors.js";
import type { HolidayRecord } from "./types.js";
import {
  fail,
  isNonEmptyString,
  isPlainObject,
  parseBsDate,
  parseYearEnvelope,
  type ParseResult,
} from "./validation.js";

/** Validated shape of `data/holidays/<bsYear>.json`. */
export interface HolidayYearData {
  readonly version: 1;
  readonly bsYear: number;
  readonly source: string;
  readonly generatedAt: string;
  readonly verified: boolean;
  readonly holidays: readonly HolidayRecord[];
}

export type HolidayDataParseResult = ParseResult<HolidayYearData>;

/**
 * Raw data for one BS year: either the year has no curated file yet
 * (`missing`, a normal state) or a loader produced unvalidated JSON.
 */
export type HolidaySource =
  | { readonly kind: "missing" }
  | { readonly kind: "available"; readonly data: unknown };

/** Injectable data source so tests and hosts can supply their own JSON. */
export type HolidayLoader = (bsYear: number) => HolidaySource;

/**
 * Import map for bundled holiday files. Every new
 * `data/holidays/<bsYear>.json` must be registered here; unregistered years
 * are treated as missing.
 */
const BUNDLED_HOLIDAY_FILES: ReadonlyMap<number, () => unknown> = new Map<
  number,
  () => unknown
>([[2083, () => holidays2083Json]]);

export const bundledHolidayLoader: HolidayLoader = (bsYear) => {
  const load = BUNDLED_HOLIDAY_FILES.get(bsYear);
  if (load === undefined) {
    return { kind: "missing" };
  }
  return { kind: "available", data: load() };
};

const EMPTY_HOLIDAYS: readonly HolidayRecord[] = Object.freeze([]);

export function isHolidayYearData(
  value: unknown,
): value is HolidayYearData {
  return parseHolidayYearData(value).ok;
}

/**
 * Runtime validator for `data/holidays/<bsYear>.json`. Takes `unknown` and
 * returns either the normalized data or a `MitiCoreError` carrying the JSON
 * path of the first problem.
 */
export function parseHolidayYearData(
  input: unknown,
): HolidayDataParseResult {
  const parsed = parseYearEnvelope(input, {
    code: "INVALID_HOLIDAY_DATA",
    entriesKey: "holidays",
    parseEntry: parseHolidayEntry,
  });
  if (!parsed.ok) {
    return parsed;
  }

  const { entries, ...envelope } = parsed.value;
  return { ok: true, value: { ...envelope, holidays: entries } };
}

/**
 * Returns the curated holidays for a BS year. Missing years return an empty
 * readonly array; malformed data throws a `MitiCoreError`.
 */
export function getHolidaysForBsYear(
  bsYear: number,
  loader: HolidayLoader = bundledHolidayLoader,
): readonly HolidayRecord[] {
  const source = loader(bsYear);
  if (source.kind === "missing") {
    return EMPTY_HOLIDAYS;
  }

  const parsed = memoizeByLoaderYear(
    holidayCache,
    loader,
    bsYear,
    () => parseLoadedHolidays(source.data, bsYear),
  );

  return parsed.holidays;
}

const holidayCache = new WeakMap<HolidayLoader, Map<number, HolidayYearData>>();

function parseLoadedHolidays(data: unknown, bsYear: number): HolidayYearData {
  const parsed = parseHolidayYearData(data);
  if (!parsed.ok) {
    throw parsed.error;
  }

  if (parsed.value.bsYear !== bsYear) {
    throw new MitiCoreError(
      "INVALID_HOLIDAY_DATA",
      `$.bsYear: expected ${bsYear} to match the requested BS year`,
      "$.bsYear",
    );
  }

  return parsed.value;
}

function parseHolidayEntry(
  input: unknown,
  path: string,
  source: string,
): ParseResult<HolidayRecord> {
  if (!isPlainObject(input)) {
    return fail("INVALID_HOLIDAY_DATA", path, "expected an object");
  }

  const bsDate = parseBsDate(
    input["bsDate"],
    `${path}.bsDate`,
    "INVALID_HOLIDAY_DATA",
  );
  if (!bsDate.ok) {
    return bsDate;
  }

  const nameEn = input["nameEn"];
  if (!isNonEmptyString(nameEn)) {
    return fail(
      "INVALID_HOLIDAY_DATA",
      `${path}.nameEn`,
      "expected a non-empty string",
    );
  }

  const nameNe = input["nameNe"];
  if (!isNonEmptyString(nameNe)) {
    return fail(
      "INVALID_HOLIDAY_DATA",
      `${path}.nameNe`,
      "expected a non-empty string",
    );
  }

  const category = input["category"];
  if (category !== "publicHoliday") {
    return fail(
      "INVALID_HOLIDAY_DATA",
      `${path}.category`,
      'expected "publicHoliday"',
    );
  }

  const verified = input["verified"];
  if (typeof verified !== "boolean") {
    return fail(
      "INVALID_HOLIDAY_DATA",
      `${path}.verified`,
      "expected a boolean",
    );
  }

  const descriptionInput = input["description"];
  let description: string | undefined;
  if (descriptionInput !== undefined) {
    if (!isNonEmptyString(descriptionInput)) {
      return fail(
        "INVALID_HOLIDAY_DATA",
        `${path}.description`,
        "expected a non-empty string when present",
      );
    }
    description = descriptionInput;
  }

  const record: HolidayRecord = {
    bsDate: bsDate.value,
    nameEn,
    nameNe,
    category: "publicHoliday",
    source,
    verified,
    ...(description !== undefined ? { description } : {}),
  };

  return { ok: true, value: record };
}
