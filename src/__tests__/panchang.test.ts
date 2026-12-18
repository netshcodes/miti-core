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
  it("throws the typed not-implemented error when no override exists", () => {
    const error = captureError(() =>
      getTithiForBsDate({ year: 2083, month: 9, day: 1 }),
    );

    expect(error).toBeInstanceOf(MitiCoreError);
    if (error instanceof MitiCoreError) {
      expect(error.code).toBe("TITHI_CALCULATION_NOT_IMPLEMENTED");
    }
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

  it("falls back to the calculator for a missing year", () => {
    const error = captureError(() =>
      getTithiForBsDate(
        { year: 2083, month: 9, day: 1 },
        {
          loader: () => ({ kind: "missing" }),
          calculator: astronomicalTithiCalculator,
        },
      ),
    );

    expect(error).toBeInstanceOf(MitiCoreError);
    if (error instanceof MitiCoreError) {
      expect(error.code).toBe("TITHI_CALCULATION_NOT_IMPLEMENTED");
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
});
