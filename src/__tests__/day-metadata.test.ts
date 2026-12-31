import { describe, expect, it } from "vitest";

import {
  defaultDayMetadataDeps,
  getDayMetadata,
  type DayMetadataDeps,
} from "../day-metadata.js";
import { astronomicalTithiCalculator } from "../panchang.js";
import type { FestivalRecord } from "../types.js";
import holidaysFixture from "./fixtures/holidays-2084.json";
import panchangFixture from "./fixtures/panchang-2084.json";

const FESTIVAL: FestivalRecord = {
  id: "fixture-festival",
  bsDate: { year: 2084, month: 1, day: 1 },
  nameEn: "Fixture Festival",
  nameNe: "परीक्षण चाड",
  category: "festival",
  source: "fixture",
  verified: true,
};

function fixtureDeps(): DayMetadataDeps {
  return {
    holidayLoader: () => ({ kind: "available", data: holidaysFixture }),
    festivalLoader: (bsYear) => (bsYear === 2084 ? [FESTIVAL] : []),
    panchangLoader: () => ({ kind: "missing" }),
    tithiCalculator: astronomicalTithiCalculator,
  };
}

describe("getDayMetadata", () => {
  it("aggregates holidays and festivals and computes the tithi", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      fixtureDeps(),
    );

    expect(metadata.holidays).toHaveLength(1);
    expect(metadata.festivals).toHaveLength(1);
    expect(metadata.isHoliday).toBe(true);
    expect(metadata.source).toBe("miti-core");
    expect(metadata.verified).toBe(true);
    expect(metadata.tithi?.tithiNumber).toBeGreaterThanOrEqual(1);
    expect(metadata.tithi?.tithiNumber).toBeLessThanOrEqual(30);
  });

  it("keeps isHoliday false for a day without holiday or festival records", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 3 },
      fixtureDeps(),
    );

    expect(metadata.isHoliday).toBe(false);
    expect(metadata.holidays).toEqual([]);
    expect(metadata.festivals).toEqual([]);
  });

  it("is unverified when any contributing record is unverified", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 2 },
      fixtureDeps(),
    );

    expect(metadata.isHoliday).toBe(true);
    expect(metadata.verified).toBe(false);
  });

  it("includes a tithi override when panchang data provides one", () => {
    const deps: DayMetadataDeps = {
      ...fixtureDeps(),
      panchangLoader: () => ({ kind: "available", data: panchangFixture }),
    };

    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      deps,
    );

    expect(metadata.tithi?.tithi).toBe("Fixture Tithi");
  });

  it("marks the day as a holiday when a public-holiday festival falls on it", () => {
    const publicHolidayFestival: FestivalRecord = {
      ...FESTIVAL,
      id: "fixture-public-holiday-festival",
      category: "publicHoliday",
    };

    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      {
        ...fixtureDeps(),
        holidayLoader: () => ({ kind: "missing" }),
        festivalLoader: () => [publicHolidayFestival],
      },
    );

    expect(metadata.holidays).toEqual([]);
    expect(metadata.festivals).toHaveLength(1);
    expect(metadata.isHoliday).toBe(true);
  });

  it("keeps isHoliday false for a day with only a non-public festival", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      {
        ...fixtureDeps(),
        holidayLoader: () => ({ kind: "missing" }),
      },
    );

    expect(metadata.festivals).toHaveLength(1);
    expect(metadata.isHoliday).toBe(false);
  });

  it("marks metadata unverified when the tithi comes from an unverified panchang file", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      {
        ...fixtureDeps(),
        holidayLoader: () => ({ kind: "missing" }),
        festivalLoader: () => [],
        panchangLoader: () => ({
          kind: "available",
          data: { ...panchangFixture, verified: false },
        }),
      },
    );

    expect(metadata.tithi?.tithi).toBe("Fixture Tithi");
    expect(metadata.tithi?.verified).toBe(false);
    expect(metadata.verified).toBe(false);
  });

  it("keeps metadata verified when the panchang file is verified", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      {
        ...fixtureDeps(),
        holidayLoader: () => ({ kind: "missing" }),
        festivalLoader: () => [],
        panchangLoader: () => ({ kind: "available", data: panchangFixture }),
      },
    );

    expect(metadata.tithi?.verified).toBe(true);
    expect(metadata.verified).toBe(true);
  });

  it("leaves the provenance flag unset for a computed tithi", () => {
    const metadata = getDayMetadata(
      { year: 2084, month: 1, day: 1 },
      fixtureDeps(),
    );

    expect(metadata.tithi).toBeDefined();
    expect(metadata.tithi?.verified).toBeUndefined();
    expect(metadata.verified).toBe(true);
  });

  it("uses bundled defaults and computes the tithi", () => {
    const metadata = getDayMetadata(
      { year: 2083, month: 9, day: 1 },
      defaultDayMetadataDeps,
    );

    expect(metadata.holidays).toEqual([]);
    expect(metadata.festivals).toEqual([]);
    expect(metadata.isHoliday).toBe(false);
    expect(metadata.source).toBe("miti-core");
    expect(metadata.tithi?.tithiNumber).toBe(7);
  });
});
