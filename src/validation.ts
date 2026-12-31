import { safeBsToAd, type BsDate, type BsMonth } from "@netsh/miti";

import { MitiCoreError, type MitiCoreErrorCode } from "./errors.js";

export type ParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: MitiCoreError };

/** Builds a path-specific validation failure. */
export function fail(
  code: MitiCoreErrorCode,
  path: string,
  message: string,
): ParseResult<never> {
  return {
    ok: false,
    error: new MitiCoreError(code, `${path}: ${message}`, path),
  };
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

const BS_MONTHS: readonly BsMonth[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function toBsMonth(value: number): BsMonth | undefined {
  return BS_MONTHS.find((month) => month === value);
}

/**
 * Validates a raw `bsDate` object and confirms it is a real BS date by
 * round-tripping through `@netsh/miti`'s `safeBsToAd`.
 */
export function parseBsDate(
  input: unknown,
  path: string,
  code: MitiCoreErrorCode,
): ParseResult<BsDate> {
  if (!isPlainObject(input)) {
    return fail(code, path, "expected an object");
  }

  const year = input["year"];
  if (!isPositiveInteger(year)) {
    return fail(code, `${path}.year`, "expected a positive integer");
  }

  const monthInput = input["month"];
  if (!isPositiveInteger(monthInput)) {
    return fail(code, `${path}.month`, "expected an integer from 1 to 12");
  }
  const month = toBsMonth(monthInput);
  if (month === undefined) {
    return fail(code, `${path}.month`, "expected an integer from 1 to 12");
  }

  const day = input["day"];
  if (!isPositiveInteger(day)) {
    return fail(code, `${path}.day`, "expected a positive integer");
  }

  const bsDate: BsDate = { year, month, day };
  const ad = safeBsToAd(bsDate);
  if (!ad.ok) {
    return fail(code, path, `not a supported BS date: ${ad.error.message}`);
  }

  return { ok: true, value: bsDate };
}

export interface YearEnvelope<T> {
  readonly version: 1;
  readonly bsYear: number;
  readonly source: string;
  readonly generatedAt: string;
  readonly verified: boolean;
  readonly entries: readonly T[];
}

export interface YearEnvelopeSpec<T> {
  readonly code: MitiCoreErrorCode;
  readonly entriesKey: string;
  readonly parseEntry: (
    entry: unknown,
    path: string,
    source: string,
  ) => ParseResult<T>;
  /**
   * Optional accessor for the BS date stored in an entry. When provided, the
   * envelope enforces that every date belongs to `bsYear` and that no BS date
   * repeats within the file.
   */
  readonly bsDateOf?: (entry: T) => BsDate;
}

export function parseYearEnvelope<T>(
  input: unknown,
  spec: YearEnvelopeSpec<T>,
): ParseResult<YearEnvelope<T>> {
  const { code, entriesKey, parseEntry, bsDateOf } = spec;

  if (!isPlainObject(input)) {
    return fail(code, "$", "expected a JSON object");
  }

  const version = input["version"];
  if (version !== 1) {
    return fail(code, "$.version", "expected version 1");
  }

  const bsYear = input["bsYear"];
  if (!isPositiveInteger(bsYear)) {
    return fail(code, "$.bsYear", "expected a positive integer");
  }

  const source = input["source"];
  if (!isNonEmptyString(source)) {
    return fail(code, "$.source", "expected a non-empty string");
  }

  const generatedAt = input["generatedAt"];
  if (!isNonEmptyString(generatedAt)) {
    return fail(code, "$.generatedAt", "expected an ISO 8601 date string");
  }

  const verified = input["verified"];
  if (typeof verified !== "boolean") {
    return fail(code, "$.verified", "expected a boolean");
  }

  const entriesInput = input[entriesKey];
  if (!Array.isArray(entriesInput)) {
    return fail(code, `$.${entriesKey}`, "expected an array");
  }

  const entries: readonly unknown[] = entriesInput;
  const parsedEntries: T[] = [];
  const firstIndexByBsDate = new Map<string, number>();
  for (const [index, entry] of entries.entries()) {
    const path = `$.${entriesKey}[${index}]`;
    const parsed = parseEntry(entry, path, source);
    if (!parsed.ok) {
      return parsed;
    }
    if (bsDateOf !== undefined) {
      const bsDate = bsDateOf(parsed.value);
      if (bsDate.year !== bsYear) {
        return fail(
          code,
          `${path}.bsDate.year`,
          `expected ${bsYear} to match the file's bsYear`,
        );
      }
      const key = `${bsDate.year}-${bsDate.month}-${bsDate.day}`;
      const firstIndex = firstIndexByBsDate.get(key);
      if (firstIndex !== undefined) {
        return fail(
          code,
          `${path}.bsDate`,
          `duplicate BS date ${key}; first seen at $.${entriesKey}[${firstIndex}].bsDate`,
        );
      }
      firstIndexByBsDate.set(key, index);
    }
    parsedEntries.push(parsed.value);
  }

  return {
    ok: true,
    value: { version: 1, bsYear, source, generatedAt, verified, entries: parsedEntries },
  };
}
