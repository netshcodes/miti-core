import { bsToAd } from "@netsh/miti";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MitiCoreError } from "../errors.js";
import {
  getHolidaysForBsYear,
  isHolidayYearData,
  parseHolidayYearData,
  type HolidayLoader,
} from "../holidays.js";
import malformedFixture from "./fixtures/holidays-malformed.json";
import validFixture from "./fixtures/holidays-2084.json";

function availableLoader(data: unknown): HolidayLoader {
  return () => ({ kind: "available", data });
}

const missingLoader: HolidayLoader = () => ({ kind: "missing" });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("holiday data validation", () => {
  it("parses a valid holiday file and normalizes source onto each record", () => {
    const parsed = parseHolidayYearData(validFixture);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }

    expect(parsed.value.bsYear).toBe(2084);
    expect(parsed.value.source).toBe("Fixture data for tests - not official");
    expect(parsed.value.verified).toBe(true);
    expect(parsed.value.holidays).toHaveLength(2);

    const [first, second] = parsed.value.holidays;
    expect(first?.nameEn).toBe("Fixture Holiday A");
    expect(first?.category).toBe("publicHoliday");
    expect(first?.source).toBe("Fixture data for tests - not official");
    expect(first?.verified).toBe(true);
    expect(first?.description).toBe("Fixture entry used by unit tests.");
    expect(second?.verified).toBe(false);
    expect(second?.description).toBeUndefined();
  });

  it("rejects malformed holiday data with a path-specific error", () => {
    const parsed = parseHolidayYearData(malformedFixture);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }

    expect(parsed.error).toBeInstanceOf(MitiCoreError);
    expect(parsed.error.code).toBe("INVALID_HOLIDAY_DATA");
    expect(parsed.error.path).toBe("$.holidays[0].bsDate.month");
  });

  it("rejects a record whose bsDate.year differs from the file bsYear", () => {
    const holidays = validFixture.holidays.map((holiday, index) =>
      index === 0
        ? { ...holiday, bsDate: { year: 2085, month: 1, day: 1 } }
        : holiday,
    );

    const parsed = parseHolidayYearData({ ...validFixture, holidays });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.code).toBe("INVALID_HOLIDAY_DATA");
      expect(parsed.error.path).toBe("$.holidays[0].bsDate.year");
    }
  });

  it("rejects duplicate BS dates", () => {
    const holidays = [...validFixture.holidays, ...validFixture.holidays];

    const parsed = parseHolidayYearData({ ...validFixture, holidays });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.code).toBe("INVALID_HOLIDAY_DATA");
      expect(parsed.error.path).toBe("$.holidays[2].bsDate");
      expect(parsed.error.message).toContain("duplicate BS date 2084-1-1");
    }
  });

  it("exposes a verifying type guard", () => {
    expect(isHolidayYearData(validFixture)).toBe(true);
    expect(isHolidayYearData(malformedFixture)).toBe(false);
    expect(isHolidayYearData(null)).toBe(false);
    expect(isHolidayYearData({ version: 1 })).toBe(false);
  });
});

describe("getHolidaysForBsYear", () => {
  it("returns an empty readonly array for a missing year", () => {
    const holidays = getHolidaysForBsYear(1999, missingLoader);
    expect(holidays).toEqual([]);
  });

  it("rejects a non-integer year with a typed error", () => {
    for (const year of [NaN, 2083.5, 0, -1, Infinity]) {
      let error: unknown;
      try {
        getHolidaysForBsYear(year, availableLoader(validFixture));
      } catch (caught) {
        error = caught;
      }

      expect(error).toBeInstanceOf(MitiCoreError);
      if (error instanceof MitiCoreError) {
        expect(error.code).toBe("INVALID_HOLIDAY_DATA");
        expect(error.path).toBe("$.bsYear");
      }
    }
  });

  it("does not consult the loader for a non-integer year", () => {
    let calls = 0;
    const loader: HolidayLoader = () => {
      calls += 1;
      return { kind: "missing" };
    };

    expect(() => getHolidaysForBsYear(NaN, loader)).toThrow(MitiCoreError);
    expect(calls).toBe(0);
  });

  it("loads through an injectable loader", () => {
    const holidays = getHolidaysForBsYear(2084, availableLoader(validFixture));
    expect(holidays).toHaveLength(2);
  });

  it("returns the curated 2083 Rajpatra holidays", () => {
    const holidays = getHolidaysForBsYear(2083);
    expect(holidays.length).toBeGreaterThan(0);
    expect(holidays.every((holiday) => holiday.category === "publicHoliday")).toBe(true);
  });

  it("throws a typed error for malformed data", () => {
    expect(() =>
      getHolidaysForBsYear(2084, availableLoader(malformedFixture)),
    ).toThrow(MitiCoreError);
  });

  it("rejects a file whose bsYear does not match the requested year", () => {
    expect(() =>
      getHolidaysForBsYear(2085, availableLoader(validFixture)),
    ).toThrow(/bsYear/);
  });

  it("keeps every holiday date convertible through @netsh/miti", () => {
    const holidays = getHolidaysForBsYear(2084, availableLoader(validFixture));
    for (const holiday of holidays) {
      expect(() => bsToAd(holiday.bsDate)).not.toThrow();
    }
  });

  it("produces identical BS to AD results regardless of host timezone", () => {
    const holidays = getHolidaysForBsYear(2084, availableLoader(validFixture));
    const baseline = holidays.map((holiday) => bsToAd(holiday.bsDate));

    for (const timezone of ["UTC", "Asia/Kathmandu", "America/Chicago"]) {
      vi.stubEnv("TZ", timezone);
      const converted = holidays.map((holiday) => bsToAd(holiday.bsDate));
      expect(converted).toEqual(baseline);
    }
  });

  it("reuses the parsed file for the same loader and year", () => {
    let calls = 0;
    const loader: HolidayLoader = () => {
      calls += 1;
      return calls === 1
        ? { kind: "available", data: validFixture }
        : { kind: "available", data: { ...validFixture, holidays: [] } };
    };

    expect(getHolidaysForBsYear(2084, loader)).toHaveLength(2);
    expect(getHolidaysForBsYear(2084, loader)).toHaveLength(2);
  });

  it("keeps cached years separate per loader", () => {
    const populated = availableLoader(validFixture);
    const empty = availableLoader({ ...validFixture, holidays: [] });

    expect(getHolidaysForBsYear(2084, populated)).toHaveLength(2);
    expect(getHolidaysForBsYear(2084, empty)).toHaveLength(0);
  });

  it("does not cache parse failures", () => {
    const loader = availableLoader(malformedFixture);

    expect(() => getHolidaysForBsYear(2084, loader)).toThrow(MitiCoreError);
    expect(() => getHolidaysForBsYear(2084, loader)).toThrow(MitiCoreError);
  });
});
