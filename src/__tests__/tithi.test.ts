import { adToBs } from "@netsh/miti";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MitiCoreError } from "../errors.js";
import {
  KATHMANDU_OBSERVER,
  TITHI_NAMES,
  kathmanduSunrise,
  kathmanduSunset,
  tithiInfoAt,
  tithiNumberFromElongation,
} from "../tithi.js";
import {
  getTithiOverride,
  parseTithiOverrides,
  resolveTithi,
} from "../tithi-overrides.js";
import references from "./fixtures/drikpanchang-kathmandu.json";

const NPT_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;

const BASE_TITHIS = [
  "Pratipada",
  "Dwitiya",
  "Tritiya",
  "Chaturthi",
  "Panchami",
  "Shashthi",
  "Saptami",
  "Ashtami",
  "Navami",
  "Dashami",
  "Ekadashi",
  "Dwadashi",
  "Trayodashi",
  "Chaturdashi",
] as const;

function referenceTithiNumber(tithi: string): number {
  if (tithi === "Amavasya") {
    return 30;
  }
  if (tithi === "Purnima") {
    return 15;
  }
  const [name, paksha] = tithi.split(", ");
  const base = BASE_TITHIS.indexOf(name as (typeof BASE_TITHIS)[number]);
  if (base === -1) {
    throw new Error(`unknown tithi name: ${tithi}`);
  }
  return base + 1 + (paksha === "Krishna" ? 15 : 0);
}

function parseAdDate(value: string): { year: number; month: number; day: number } {
  const [year = 0, month = 0, day = 0] = value.split("-").map(Number);
  return { year, month, day };
}

function minutesOfDay(value: string): number {
  const [hours = 0, minutes = 0] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

/** DrikPanchang prints sunset on a 12-hour clock; Nepal sunsets are always PM. */
function sunsetMinutes(value: string): number {
  const [hours = 0, minutes = 0] = value.split(":").map(Number);
  return (hours < 12 ? hours + 12 : hours) * 60 + minutes;
}

function nptClock(instant: Date): string {
  return new Date(instant.getTime() + NPT_OFFSET_MS).toISOString().slice(11, 16);
}

describe("tithi sector mapping", () => {
  it("maps each 12 degree sector to a tithi from 1 to 30", () => {
    expect(tithiNumberFromElongation(0)).toBe(1);
    expect(tithiNumberFromElongation(11.999)).toBe(1);
    expect(tithiNumberFromElongation(12)).toBe(2);
    expect(tithiNumberFromElongation(179.9)).toBe(15);
    expect(tithiNumberFromElongation(180)).toBe(16);
    expect(tithiNumberFromElongation(348)).toBe(30);
    expect(tithiNumberFromElongation(359.999)).toBe(30);
  });
});

describe("tithi name table", () => {
  it("has 30 entries with 15 per paksha", () => {
    expect(TITHI_NAMES).toHaveLength(30);
    expect(TITHI_NAMES.filter((name) => name.paksha === "shukla")).toHaveLength(15);
    expect(TITHI_NAMES.filter((name) => name.paksha === "krishna")).toHaveLength(15);
  });

  it("names the full moon and dark moon", () => {
    expect(TITHI_NAMES[14]?.nameEn).toBe("Purnima");
    expect(TITHI_NAMES[29]?.nameEn).toBe("Amavasya");
    expect(TITHI_NAMES[29]?.paksha).toBe("krishna");
  });

  it("carries Nepali labels for every entry", () => {
    for (const name of TITHI_NAMES) {
      expect(name.nameNe.length).toBeGreaterThan(0);
      expect(name.pakshaNe.length).toBeGreaterThan(0);
    }
  });
});

describe("Kathmandu sunrise", () => {
  it("uses the Kathmandu observer coordinates", () => {
    expect(KATHMANDU_OBSERVER.latitude).toBeCloseTo(27.7172, 4);
    expect(KATHMANDU_OBSERVER.longitude).toBeCloseTo(85.324, 4);
  });

  it("computes sunset after sunrise and within two minutes of DrikPanchang", () => {
    for (const entry of references.entries) {
      const adDate = parseAdDate(entry.adDate);
      const sunrise = kathmanduSunrise(adDate);
      const sunset = kathmanduSunset(adDate);
      expect(sunset.getTime()).toBeGreaterThan(sunrise.getTime());

      const expected = sunsetMinutes(entry.sunset);
      const computed = minutesOfDay(nptClock(sunset));
      expect(Math.abs(computed - expected)).toBeLessThanOrEqual(2);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is independent of the host timezone", () => {
    const adDate = { year: 2027, month: 1, day: 1 };
    const baseline = tithiInfoAt(kathmanduSunrise(adDate));

    for (const timezone of ["UTC", "Asia/Kathmandu", "America/Chicago"]) {
      vi.stubEnv("TZ", timezone);
      expect(tithiInfoAt(kathmanduSunrise(adDate))).toEqual(baseline);
    }
  });
});

describe("tithi overrides", () => {
  const valid = {
    version: 1,
    source: "test",
    overrides: {
      "2083-9-1": { tithiNumber: 30, reason: "test override" },
    },
  };

  it("parses a valid override file", () => {
    const parsed = parseTithiOverrides(valid);
    expect(parsed.overrides.get("2083-9-1")?.tithiNumber).toBe(30);
  });

  it("rejects out-of-range tithi numbers with a path", () => {
    const invalid = {
      ...valid,
      overrides: { "2083-9-1": { tithiNumber: 31, reason: "bad" } },
    };

    expect(() => parseTithiOverrides(invalid)).toThrow(MitiCoreError);
    try {
      parseTithiOverrides(invalid);
    } catch (error) {
      if (error instanceof MitiCoreError) {
        expect(error.path).toBe('$.overrides["2083-9-1"].tithiNumber');
      }
    }
  });

  it("rejects keys that are not BS dates", () => {
    const invalid = {
      ...valid,
      overrides: { "not-a-date": { tithiNumber: 1, reason: "bad" } },
    };
    expect(() => parseTithiOverrides(invalid)).toThrow(MitiCoreError);
  });

  it("applies an override before the astronomy", () => {
    const data = parseTithiOverrides(valid);
    const info = resolveTithi({ year: 2083, month: 9, day: 1 }, data);

    expect(info.tithi).toBe("Amavasya");
    expect(info.tithiNumber).toBe(30);
  });

  it("normalizes padded keys at parse time", () => {
    const data = parseTithiOverrides({
      ...valid,
      overrides: { "2083-09-01": { tithiNumber: 15, reason: "padded" } },
    });

    expect(getTithiOverride({ year: 2083, month: 9, day: 1 }, data)?.tithiNumber).toBe(15);
  });

  it("matches mixed-padding keys", () => {
    const data = parseTithiOverrides({
      ...valid,
      overrides: { "2083-9-01": { tithiNumber: 2, reason: "mixed" } },
    });

    expect(getTithiOverride({ year: 2083, month: 9, day: 1 }, data)?.tithiNumber).toBe(2);
  });

  it("rejects duplicate keys after normalization", () => {
    const duplicate = {
      ...valid,
      overrides: {
        "2083-9-1": { tithiNumber: 1, reason: "first" },
        "2083-09-01": { tithiNumber: 2, reason: "second" },
      },
    };

    expect(() => parseTithiOverrides(duplicate)).toThrow(/duplicate/);
  });
});

describe("DrikPanchang reference dates", () => {
  const rows = references.entries.map((entry) => {
    const adDate = parseAdDate(entry.adDate);
    const sunrise = kathmanduSunrise(adDate);
    const computed = tithiInfoAt(sunrise);
    const expected = referenceTithiNumber(entry.tithi);
    const boundaryMinutes =
      entry.tithiEnds === null
        ? null
        : ((minutesOfDay(entry.tithiEnds) - minutesOfDay(entry.sunrise) + 1440) % 1440);
    return { entry, sunset: sunrise, computed, expected, boundaryMinutes };
  });

  it("matches the udaya tithi for every non-boundary reference date", () => {
    const mismatches = rows
      .filter((row) => row.computed.tithiNumber !== row.expected)
      .map(
        (row) =>
          `${row.entry.adDate}: computed ${row.computed.tithiNumber} (${row.computed.tithi}) expected ${row.expected} (${row.entry.tithi}), tithi end ${row.entry.tithiEnds ?? "n/a"} vs sunrise ${row.entry.sunrise}`,
      );
    if (mismatches.length > 0) {
      console.log("MISMATCHES:\n" + mismatches.join("\n"));
    }
    expect(mismatches).toEqual([]);
  });

  it("computes sunrise within two minutes of DrikPanchang", () => {
    const diffs = rows.map((row) => {
      const computed = minutesOfDay(nptClock(row.sunset));
      const expected = minutesOfDay(row.entry.sunrise);
      return { date: row.entry.adDate, computed, expected, diff: computed - expected };
    });
    const worst = diffs.reduce((a, b) => (Math.abs(b.diff) > Math.abs(a.diff) ? b : a));
    console.log("WORST SUNRISE DIFF:", JSON.stringify(worst));
    expect(diffs.every((entry) => Math.abs(entry.diff) <= 2)).toBe(true);
  });

  it("keeps every BS date resolvable through @netsh/miti", () => {
    for (const row of rows) {
      expect(() => adToBs(parseAdDate(row.entry.adDate))).not.toThrow();
    }
  });
});
