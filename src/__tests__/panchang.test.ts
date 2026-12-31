import type { BsDate } from "@netsh/miti";
import { describe, expect, it } from "vitest";

import { MitiCoreError } from "../errors.js";
import {
  astronomicalTithiCalculator,
  getTithiForBsDate,
  isPanchangYearData,
  parsePanchangYearData,
  type PanchangLoader,
} from "../panchang.js";
import panchangFixture from "./fixtures/panchang-2084.json";

function availableLoader(data: unknown): PanchangLoader {
  return () => ({ kind: "available", data });
}

function captureError(run: () => void): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("getTithiForBsDate", () => {
  it("resolves the udaya tithi from bundled panchang data", () => {
    const tithi = getTithiForBsDate({ year: 2083, month: 9, day: 1 });

    expect(tithi.tithi).toBe("Saptami");
    expect(tithi.paksha).toBe("shukla");
    expect(tithi.tithiNumber).toBe(7);
  });

  it("returns a curated panchang override when one matches", () => {
    const tithi = getTithiForBsDate(
      { year: 2084, month: 1, day: 1 },
      {
        loader: availableLoader(panchangFixture),
        calculator: astronomicalTithiCalculator,
      },
    );

    expect(tithi.tithi).toBe("Fixture Tithi");
    expect(tithi.paksha).toBe("shukla");
    expect(tithi.nakshatra).toBe("Fixture Nakshatra");
    expect("bsDate" in tithi).toBe(false);
  });

  it("computes the tithi from astronomy for a missing year", () => {
    const tithi = getTithiForBsDate(
      { year: 2083, month: 9, day: 1 },
      {
        loader: () => ({ kind: "missing" }),
        calculator: astronomicalTithiCalculator,
      },
    );

    expect(tithi.tithiNumber).toBe(7);
  });

  it("carries the panchang file's verified flag on a resolved override", () => {
    const options = (data: unknown) => ({
      loader: availableLoader(data),
      calculator: astronomicalTithiCalculator,
    });
    const bsDate: BsDate = { year: 2084, month: 1, day: 1 };

    expect(getTithiForBsDate(bsDate, options(panchangFixture)).verified).toBe(
      true,
    );
    expect(
      getTithiForBsDate(bsDate, options({ ...panchangFixture, verified: false }))
        .verified,
    ).toBe(false);
    expect(
      getTithiForBsDate(bsDate, {
        loader: () => ({ kind: "missing" }),
        calculator: astronomicalTithiCalculator,
      }).verified,
    ).toBeUndefined();
  });

  it("rejects a panchang file whose bsYear does not match the requested year", () => {
    const error = captureError(() =>
      getTithiForBsDate(
        { year: 2085, month: 1, day: 1 },
        {
          loader: availableLoader(panchangFixture),
          calculator: astronomicalTithiCalculator,
        },
      ),
    );

    expect(error).toBeInstanceOf(MitiCoreError);
    if (error instanceof MitiCoreError) {
      expect(error.code).toBe("INVALID_PANCHANG_DATA");
      expect(error.path).toBe("$.bsYear");
    }
  });

  it("rejects malformed panchang data through the lookup", () => {
    const malformed = {
      ...panchangFixture,
      records: panchangFixture.records.map((record, index) =>
        index === 0 ? { ...record, paksha: 42 } : record,
      ),
    };

    const error = captureError(() =>
      getTithiForBsDate(
        { year: 2084, month: 1, day: 1 },
        {
          loader: availableLoader(malformed),
          calculator: astronomicalTithiCalculator,
        },
      ),
    );

    expect(error).toBeInstanceOf(MitiCoreError);
    if (error instanceof MitiCoreError) {
      expect(error.code).toBe("INVALID_PANCHANG_DATA");
      expect(error.path).toBe("$.records[0].paksha");
    }
  });

  it("rejects an invalid BS date before consulting data", () => {
    const error = captureError(() =>
      getTithiForBsDate({ year: 2083, month: 1, day: 99 }),
    );

    expect(error).toBeInstanceOf(MitiCoreError);
    if (error instanceof MitiCoreError) {
      expect(error.code).toBe("INVALID_BS_DATE");
    }
  });

  it("reuses the parsed file for the same loader and year", () => {
    let calls = 0;
    const loader: PanchangLoader = () => {
      calls += 1;
      return calls === 1
        ? { kind: "available", data: panchangFixture }
        : { kind: "available", data: null };
    };
    const options = { loader, calculator: astronomicalTithiCalculator };

    const first = getTithiForBsDate({ year: 2084, month: 1, day: 1 }, options);
    const second = getTithiForBsDate({ year: 2084, month: 1, day: 1 }, options);

    expect(first.tithi).toBe("Fixture Tithi");
    expect(second.tithi).toBe("Fixture Tithi");
  });
});

describe("panchang data validation", () => {
  it("accepts the fixture schema", () => {
    expect(isPanchangYearData(panchangFixture)).toBe(true);
    const parsed = parsePanchangYearData(panchangFixture);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.records).toHaveLength(1);
      expect(parsed.value.records[0]?.tithi).toBe("Fixture Tithi");
    }
  });

  it("rejects malformed panchang data with a path-specific error", () => {
    const parsed = parsePanchangYearData({
      version: 1,
      bsYear: 2084,
      source: "fixture",
      generatedAt: "2026-12-16",
      verified: false,
      records: [
        {
          bsDate: { year: 2084, month: 1, day: 1 },
          tithi: "Fixture Tithi",
          paksha: 42,
        },
      ],
    });

    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.code).toBe("INVALID_PANCHANG_DATA");
      expect(parsed.error.path).toBe("$.records[0].paksha");
    }
  });

  it("rejects a record whose bsDate.year differs from the file bsYear", () => {
    const records = panchangFixture.records.map((record, index) =>
      index === 0
        ? { ...record, bsDate: { year: 2085, month: 1, day: 1 } }
        : record,
    );

    const parsed = parsePanchangYearData({ ...panchangFixture, records });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.code).toBe("INVALID_PANCHANG_DATA");
      expect(parsed.error.path).toBe("$.records[0].bsDate.year");
    }
  });

  it("rejects duplicate BS dates", () => {
    const records = [...panchangFixture.records, ...panchangFixture.records];

    const parsed = parsePanchangYearData({ ...panchangFixture, records });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.code).toBe("INVALID_PANCHANG_DATA");
      expect(parsed.error.path).toBe("$.records[1].bsDate");
      expect(parsed.error.message).toContain("duplicate BS date 2084-1-1");
    }
  });

  describe("suvaSait parsing", () => {
    it("parses suva sait windows", () => {
      const records = panchangFixture.records.map((record, index) =>
        index === 0
          ? {
              ...record,
              suvaSait: [
                { label: "Abhijit", startsAt: "11:45", endsAt: "12:30" },
                { label: "Godhuli", startsAt: "18:10", endsAt: "18:25" },
              ],
            }
          : record,
      );

      const parsed = parsePanchangYearData({ ...panchangFixture, records });
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.value.records[0]?.suvaSait).toEqual([
          { label: "Abhijit", startsAt: "11:45", endsAt: "12:30" },
          { label: "Godhuli", startsAt: "18:10", endsAt: "18:25" },
        ]);
      }
    });

    it("rejects a non-array suvaSait with a path-specific error", () => {
      const records = panchangFixture.records.map((record, index) =>
        index === 0 ? { ...record, suvaSait: "noon" } : record,
      );

      const parsed = parsePanchangYearData({ ...panchangFixture, records });
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error.code).toBe("INVALID_PANCHANG_DATA");
        expect(parsed.error.path).toBe("$.records[0].suvaSait");
      }
    });

    it("rejects a suva sait window missing endsAt", () => {
      const records = panchangFixture.records.map((record, index) =>
        index === 0
          ? { ...record, suvaSait: [{ label: "Abhijit", startsAt: "11:45" }] }
          : record,
      );

      const parsed = parsePanchangYearData({ ...panchangFixture, records });
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error.code).toBe("INVALID_PANCHANG_DATA");
        expect(parsed.error.path).toBe("$.records[0].suvaSait[0].endsAt");
      }
    });
  });
});
