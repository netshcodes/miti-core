import { safeBsToAd, type BsDate } from "@netsh/miti";

import { isSameBsDate } from "./bs-date.js";
import { BUNDLED_PANCHANG_FILES } from "./bundled-files.js";
import { memoizeByLoaderYear } from "./cache.js";
import { MitiCoreError } from "./errors.js";
import { resolveTithi } from "./tithi-overrides.js";
import type {
  PanchangRecord,
  ResolvedTithiInfo,
  SuvaSaitWindow,
  TithiInfo,
} from "./types.js";
import {
  fail,
  isNonEmptyString,
  isPlainObject,
  parseBsDate,
  parseYearEnvelope,
  type ParseResult,
} from "./validation.js";

/** Validated shape of `data/panchang/<bsYear>.json`. */
export interface PanchangYearData {
  readonly version: 1;
  readonly bsYear: number;
  readonly source: string;
  readonly generatedAt: string;
  readonly verified: boolean;
  readonly records: readonly PanchangRecord[];
}

export type PanchangDataParseResult = ParseResult<PanchangYearData>;

export type PanchangSource =
  | { readonly kind: "missing" }
  | { readonly kind: "available"; readonly data: unknown };

export type PanchangLoader = (bsYear: number) => PanchangSource;

/**
 * Seam for astronomical tithi computation. The tithi is the 12° segment of
 * the Moon-Sun angular separation evaluated at Kathmandu sunrise (UTC+5:45);
 * the default implementation uses astronomy-engine and can be overridden by
 * `data/overrides/tithi.json` for boundary days.
 */
export interface TithiCalculator {
  calculate(bsDate: BsDate): TithiInfo;
}

export const astronomicalTithiCalculator: TithiCalculator = {
  calculate(bsDate: BsDate): TithiInfo {
    return resolveTithi(bsDate);
  },
};

export interface TithiLookupOptions {
  readonly loader: PanchangLoader;
  readonly calculator: TithiCalculator;
}

export const bundledPanchangLoader: PanchangLoader = (bsYear) => {
  const data = BUNDLED_PANCHANG_FILES.get(bsYear);
  if (data === undefined) {
    return { kind: "missing" };
  }
  return { kind: "available", data };
};

export const defaultTithiLookupOptions: TithiLookupOptions = {
  loader: bundledPanchangLoader,
  calculator: astronomicalTithiCalculator,
};

export function isPanchangYearData(
  value: unknown,
): value is PanchangYearData {
  return parsePanchangYearData(value).ok;
}

/**
 * Runtime validator for `data/panchang/<bsYear>.json`. A missing year, not a
 * malformed file, is the normal "unavailable" state.
 */
export function parsePanchangYearData(
  input: unknown,
): PanchangDataParseResult {
  const parsed = parseYearEnvelope(input, {
    code: "INVALID_PANCHANG_DATA",
    entriesKey: "records",
    parseEntry: parsePanchangRecord,
    bsDateOf: (record) => record.bsDate,
  });
  if (!parsed.ok) {
    return parsed;
  }

  const { entries, ...envelope } = parsed.value;
  return { ok: true, value: { ...envelope, records: entries } };
}

/**
 * Resolves the tithi for a BS date. A curated panchang override wins; when no
 * override exists the injected calculator runs. The default calculator
 * computes the udaya tithi from Kathmandu sunrise with astronomy-engine,
 * after consulting `data/overrides/tithi.json`.
 *
 * A tithi resolved from a panchang file carries that file's year-level
 * `verified` flag; a computed tithi carries no provenance.
 */
export function getTithiForBsDate(
  bsDate: BsDate,
  options: TithiLookupOptions = defaultTithiLookupOptions,
): ResolvedTithiInfo {
  const ad = safeBsToAd(bsDate);
  if (!ad.ok) {
    throw new MitiCoreError(
      "INVALID_BS_DATE",
      `$.bsDate: ${ad.error.message}`,
      "$.bsDate",
    );
  }

  const source = options.loader(bsDate.year);
  if (source.kind === "available") {
    const parsed = memoizeByLoaderYear(
      panchangCache,
      options.loader,
      bsDate.year,
      () => parseLoadedPanchang(source.data, bsDate.year),
    );

    const override = parsed.records.find((record) =>
      isSameBsDate(record.bsDate, bsDate),
    );
    if (override !== undefined) {
      return toTithiInfo(override, parsed.verified);
    }
  }

  return options.calculator.calculate(bsDate);
}

const panchangCache = new WeakMap<PanchangLoader, Map<number, PanchangYearData>>();

function parseLoadedPanchang(data: unknown, bsYear: number): PanchangYearData {
  const parsed = parsePanchangYearData(data);
  if (!parsed.ok) {
    throw parsed.error;
  }

  if (parsed.value.bsYear !== bsYear) {
    throw new MitiCoreError(
      "INVALID_PANCHANG_DATA",
      `$.bsYear: expected ${bsYear} to match the requested BS year`,
      "$.bsYear",
    );
  }

  return parsed.value;
}

function toTithiInfo(
  record: PanchangRecord,
  sourceVerified: boolean,
): ResolvedTithiInfo {
  const { bsDate: _bsDate, ...info } = record;
  return { ...info, verified: sourceVerified };
}

function parsePanchangRecord(
  input: unknown,
  path: string,
): ParseResult<PanchangRecord> {
  if (!isPlainObject(input)) {
    return fail("INVALID_PANCHANG_DATA", path, "expected an object");
  }

  const bsDate = parseBsDate(
    input["bsDate"],
    `${path}.bsDate`,
    "INVALID_PANCHANG_DATA",
  );
  if (!bsDate.ok) {
    return bsDate;
  }

  const tithi = input["tithi"];
  if (!isNonEmptyString(tithi)) {
    return fail(
      "INVALID_PANCHANG_DATA",
      `${path}.tithi`,
      "expected a non-empty string",
    );
  }

  const paksha = input["paksha"];
  if (!isNonEmptyString(paksha)) {
    return fail(
      "INVALID_PANCHANG_DATA",
      `${path}.paksha`,
      "expected a non-empty string",
    );
  }

  const tithiNumber = parseOptionalTithiNumber(
    input["tithiNumber"],
    `${path}.tithiNumber`,
  );
  if (!tithiNumber.ok) {
    return tithiNumber;
  }

  const tithiNe = parseOptionalString(input["tithiNe"], `${path}.tithiNe`);
  if (!tithiNe.ok) {
    return tithiNe;
  }

  const nakshatra = parseOptionalString(
    input["nakshatra"],
    `${path}.nakshatra`,
  );
  if (!nakshatra.ok) {
    return nakshatra;
  }

  const yoga = parseOptionalString(input["yoga"], `${path}.yoga`);
  if (!yoga.ok) {
    return yoga;
  }

  const karana = parseOptionalString(input["karana"], `${path}.karana`);
  if (!karana.ok) {
    return karana;
  }

  const rashi = parseOptionalString(input["rashi"], `${path}.rashi`);
  if (!rashi.ok) {
    return rashi;
  }

  const sunrise = parseOptionalString(input["sunrise"], `${path}.sunrise`);
  if (!sunrise.ok) {
    return sunrise;
  }

  const sunset = parseOptionalString(input["sunset"], `${path}.sunset`);
  if (!sunset.ok) {
    return sunset;
  }

  const suvaSait = parseOptionalSuvaSait(
    input["suvaSait"],
    `${path}.suvaSait`,
  );
  if (!suvaSait.ok) {
    return suvaSait;
  }

  const record: PanchangRecord = {
    bsDate: bsDate.value,
    tithi,
    paksha,
    ...(tithiNumber.value !== undefined
      ? { tithiNumber: tithiNumber.value }
      : {}),
    ...(tithiNe.value !== undefined ? { tithiNe: tithiNe.value } : {}),
    ...(nakshatra.value !== undefined
      ? { nakshatra: nakshatra.value }
      : {}),
    ...(yoga.value !== undefined ? { yoga: yoga.value } : {}),
    ...(karana.value !== undefined ? { karana: karana.value } : {}),
    ...(rashi.value !== undefined ? { rashi: rashi.value } : {}),
    ...(sunrise.value !== undefined ? { sunrise: sunrise.value } : {}),
    ...(sunset.value !== undefined ? { sunset: sunset.value } : {}),
    ...(suvaSait.value !== undefined ? { suvaSait: suvaSait.value } : {}),
  };

  return { ok: true, value: record };
}

function parseOptionalString(
  input: unknown,
  path: string,
): ParseResult<string | undefined> {
  if (input === undefined) {
    return { ok: true, value: undefined };
  }
  if (!isNonEmptyString(input)) {
    return fail(
      "INVALID_PANCHANG_DATA",
      path,
      "expected a non-empty string when present",
    );
  }
  return { ok: true, value: input };
}

function parseOptionalTithiNumber(
  input: unknown,
  path: string,
): ParseResult<number | undefined> {
  if (input === undefined) {
    return { ok: true, value: undefined };
  }
  if (
    typeof input !== "number" ||
    !Number.isInteger(input) ||
    input < 1 ||
    input > 30
  ) {
    return fail(
      "INVALID_PANCHANG_DATA",
      path,
      "expected an integer from 1 to 30 when present",
    );
  }
  return { ok: true, value: input };
}

function parseOptionalSuvaSait(
  input: unknown,
  path: string,
): ParseResult<readonly SuvaSaitWindow[] | undefined> {
  if (input === undefined) {
    return { ok: true, value: undefined };
  }
  if (!Array.isArray(input)) {
    return fail("INVALID_PANCHANG_DATA", path, "expected an array when present");
  }

  const entries: readonly unknown[] = input;
  const windows: SuvaSaitWindow[] = [];
  for (const [index, entry] of entries.entries()) {
    const entryPath = `${path}[${index}]`;
    if (!isPlainObject(entry)) {
      return fail("INVALID_PANCHANG_DATA", entryPath, "expected an object");
    }

    const label = entry["label"];
    if (!isNonEmptyString(label)) {
      return fail(
        "INVALID_PANCHANG_DATA",
        `${entryPath}.label`,
        "expected a non-empty string",
      );
    }

    const startsAt = entry["startsAt"];
    if (!isNonEmptyString(startsAt)) {
      return fail(
        "INVALID_PANCHANG_DATA",
        `${entryPath}.startsAt`,
        "expected a non-empty string",
      );
    }

    const endsAt = entry["endsAt"];
    if (!isNonEmptyString(endsAt)) {
      return fail(
        "INVALID_PANCHANG_DATA",
        `${entryPath}.endsAt`,
        "expected a non-empty string",
      );
    }

    windows.push({ label, startsAt, endsAt });
  }

  return { ok: true, value: windows };
}
