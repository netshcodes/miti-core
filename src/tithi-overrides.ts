import type { BsDate } from "@netsh/miti";

import tithiOverridesJson from "../data/overrides/tithi.json";

import { MitiCoreError } from "./errors.js";
import { astronomicalTithiForBsDate, tithiInfoForNumber } from "./tithi.js";
import type { TithiInfo } from "./types.js";
import { isPlainObject } from "./validation.js";

export interface TithiOverride {
  readonly tithiNumber: number;
  readonly reason: string;
}

export interface TithiOverrideData {
  readonly version: 1;
  readonly source: string;
  readonly overrides: ReadonlyMap<string, TithiOverride>;
}

/**
 * Validates `data/overrides/tithi.json`. Keys are BS dates written
 * `YYYY-M-D` or `YYYY-MM-DD`; values pin a tithi number with a reason.
 */
export function parseTithiOverrides(input: unknown): TithiOverrideData {
  if (!isPlainObject(input)) {
    throw invalid("$", "expected a JSON object");
  }

  if (input["version"] !== 1) {
    throw invalid("$.version", "expected version 1");
  }

  const source = input["source"];
  if (typeof source !== "string" || source.length === 0) {
    throw invalid("$.source", "expected a non-empty string");
  }

  const overridesInput = input["overrides"];
  if (!isPlainObject(overridesInput)) {
    throw invalid("$.overrides", "expected an object");
  }

  const overrides = new Map<string, TithiOverride>();
  for (const [key, value] of Object.entries(overridesInput)) {
    const path = `$.overrides[${JSON.stringify(key)}]`;
    const normalizedKey = normalizeBsDateKey(key);
    if (normalizedKey === undefined) {
      throw invalid(path, "expected a BS date key like 2083-09-01");
    }
    if (overrides.has(normalizedKey)) {
      throw invalid(path, `duplicate BS date key: ${normalizedKey}`);
    }
    if (!isPlainObject(value)) {
      throw invalid(path, "expected an object");
    }

    const tithiNumber = value["tithiNumber"];
    if (
      typeof tithiNumber !== "number" ||
      !Number.isInteger(tithiNumber) ||
      tithiNumber < 1 ||
      tithiNumber > 30
    ) {
      throw invalid(`${path}.tithiNumber`, "expected an integer from 1 to 30");
    }

    const reason = value["reason"];
    if (typeof reason !== "string" || reason.length === 0) {
      throw invalid(`${path}.reason`, "expected a non-empty string");
    }

    overrides.set(normalizedKey, { tithiNumber, reason });
  }

  return { version: 1, source, overrides };
}

/**
 * Normalizes a BS date key to `year-month-day` without padding. Returns
 * undefined when the key is not three numeric groups forming a plausible date.
 */
function normalizeBsDateKey(key: string): string | undefined {
  const parts = key.split("-");
  if (parts.length !== 3 || !parts.every((part) => /^\d+$/.test(part))) {
    return undefined;
  }
  const [year = 0, month = 0, day = 0] = parts.map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 32) {
    return undefined;
  }
  return `${year}-${month}-${day}`;
}

function invalid(path: string, message: string): MitiCoreError {
  return new MitiCoreError(
    "INVALID_PANCHANG_DATA",
    `${path}: ${message}`,
    path,
  );
}

export const bundledTithiOverrides: TithiOverrideData = parseTithiOverrides(
  tithiOverridesJson,
);

/** Manual override for a BS date. Keys are normalized at parse time. */
export function getTithiOverride(
  bsDate: BsDate,
  overrides: TithiOverrideData = bundledTithiOverrides,
): TithiOverride | undefined {
  return overrides.overrides.get(`${bsDate.year}-${bsDate.month}-${bsDate.day}`);
}

/**
 * Resolves a BS date to tithi metadata. A manual override wins, otherwise the
 * udaya tithi is computed at Kathmandu sunrise.
 */
export function resolveTithi(
  bsDate: BsDate,
  overrides: TithiOverrideData = bundledTithiOverrides,
): TithiInfo {
  const override = getTithiOverride(bsDate, overrides);
  if (override !== undefined) {
    return tithiInfoForNumber(override.tithiNumber);
  }
  return astronomicalTithiForBsDate(bsDate);
}
