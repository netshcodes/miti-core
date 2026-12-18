import { describe, expect, it } from "vitest";

import {
  BUNDLED_HOLIDAY_FILES,
  BUNDLED_PANCHANG_FILES,
} from "../bundled-files.js";
import { getHolidaysForBsYear } from "../holidays.js";
import { getTithiForBsDate } from "../panchang.js";

describe("bundled data files", () => {
  it("ships at least one year of each data kind", () => {
    expect(BUNDLED_HOLIDAY_FILES.size).toBeGreaterThan(0);
    expect(BUNDLED_PANCHANG_FILES.size).toBeGreaterThan(0);
  });

  it("validates every bundled holiday year", () => {
    for (const year of BUNDLED_HOLIDAY_FILES.keys()) {
      expect(() => getHolidaysForBsYear(year)).not.toThrow();
    }
  });

  it("validates every bundled panchang year", () => {
    for (const year of BUNDLED_PANCHANG_FILES.keys()) {
      expect(() =>
        getTithiForBsDate({ year, month: 1, day: 1 }),
      ).not.toThrow();
    }
  });
});
