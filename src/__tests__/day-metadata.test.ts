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
