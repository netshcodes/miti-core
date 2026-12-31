# @netsh/miti-core

[![npm version](https://img.shields.io/npm/v/@netsh/miti-core.svg)](https://www.npmjs.com/package/@netsh/miti-core)

Nepali calendar metadata for [`@netsh/miti`](https://www.npmjs.com/package/@netsh/miti): public holidays, festival records, panchang overrides, tithi lookup and per-day metadata. Bikram Sambat to Gregorian conversion comes from `@netsh/miti`. Tithi astronomy uses `astronomy-engine`.

> **Status:** the astronomical tithi calculator is implemented with
> `astronomy-engine`, and `data/panchang/2083.json` is generated (365 days,
> `verified: false`). Tithi is the Moon-Sun elongation at Kathmandu sunrise
> (udaya tithi), validated against DrikPanchang reference dates, with
> `data/overrides/tithi.json` for manual boundary-day corrections. Holiday
> data for 2083 BS is transcribed from the Rajpatra notice (Khanda 75,
> Sankhya 67, Bhag 5) and marked verified.

## Installation

```bash
pnpm add @netsh/miti-core
```

```bash
npm install @netsh/miti-core
```

Requires Node.js 22.14 or later.

## Quick start

```ts
import {
  getDayMetadata,
  getHolidaysForBsYear,
  getTithiForBsDate,
} from "@netsh/miti-core";

const holidays = getHolidaysForBsYear(2083);
// 40 curated holidays from the Rajpatra notice.

const day = getDayMetadata({ year: 2083, month: 9, day: 1 });
// {
//   festivals: [], holidays: [], isHoliday: false,
//   source: "miti-core", verified: false,
//   tithi: { tithi: "Saptami", paksha: "shukla", tithiNumber: 7, tithiNe: "सप्तमी", verified: false }
// }

const tithi = getTithiForBsDate({ year: 2083, month: 9, day: 1 });
// { tithi: "Saptami", paksha: "shukla", tithiNumber: 7, tithiNe: "सप्तमी", verified: false }
```

## Using it without the miti app

`@netsh/miti-core` is a standalone TypeScript library. It does not depend on the
`miti` app, and it makes no network calls. Holiday and panchang JSON ship inside
the package, and tithi is computed locally with `astronomy-engine`. Import it in
any project that runs on Node.js 22.14 or later. Its `@netsh/miti` dependency
(for BS to AD conversion) installs automatically, so you do not add it yourself.

## API

Everything below is exported from the package root.

### Day metadata

| Prop | What it does |
| --- | --- |
| `getDayMetadata(bsDate: BsDate, deps?: DayMetadataDeps): DayMetadata` | Aggregates holidays, festivals and tithi for one BS day. |
| `DayMetadata` | `{ tithi?: ResolvedTithiInfo; festivals: readonly FestivalRecord[]; holidays: readonly HolidayRecord[]; isHoliday: boolean; source: string; verified: boolean }`. |
| `DayMetadataDeps` | `{ holidayLoader; festivalLoader; panchangLoader; tithiCalculator }`. |
| `defaultDayMetadataDeps` | The bundled default deps. |
| `FestivalLoader`, `emptyFestivalLoader` | Festival source type and the empty default. |

`getDayMetadata` behavior:

- `isHoliday` is true when a public holiday record (or a festival with
  category `publicHoliday`) falls on the day.
- `source` is always `"miti-core"`.
- `verified` is true only when every contributing holiday and festival
  record is verified and any tithi resolved from curated panchang data comes
  from a file marked `verified: true` (vacuously true with no records). A
  computed tithi carries no provenance and does not affect the flag.
- A missing tithi is a normal state: a calculator error with code
  `TITHI_CALCULATION_NOT_IMPLEMENTED` is swallowed, any other error
  propagates.

### Holidays

| Prop | What it does |
| --- | --- |
| `getHolidaysForBsYear(bsYear: number, loader?: HolidayLoader): readonly HolidayRecord[]` | Returns curated holidays. A missing year returns an empty readonly array; a non-integer year or malformed data throws `MitiCoreError`. |
| `parseHolidayYearData(input: unknown): HolidayDataParseResult` | Validates raw JSON. Returns `{ ok: true, value }` or `{ ok: false, error }` with a JSON path on the error. |
| `isHolidayYearData(value: unknown): value is HolidayYearData` | Verifying type guard behind the parser. |
| `HolidayYearData` | `{ version: 1; bsYear; source; generatedAt; verified; holidays: readonly HolidayRecord[] }`. |
| `bundledHolidayLoader` | Resolves `data/holidays/<bsYear>.json` through the package import map. |
| `HolidayLoader` | `(bsYear) => HolidaySource`. |
| `HolidaySource` | `{ kind: "missing" } \| { kind: "available", data: unknown }`. |

### Tithi and panchang

| Prop | What it does |
| --- | --- |
| `getTithiForBsDate(bsDate: BsDate, options?: TithiLookupOptions): ResolvedTithiInfo` | Returns a curated override when `data/panchang/<bsYear>.json` has a record for the date; otherwise delegates to the injected `TithiCalculator`. A panchang-sourced result carries the file's year-level `verified` flag. |
| `TithiLookupOptions` | `{ loader; calculator }`. |
| `defaultTithiLookupOptions` | The bundled default options. |
| `TithiCalculator` | The astronomical-calculation seam, `{ calculate(bsDate: BsDate): TithiInfo }`. |
| `astronomicalTithiCalculator` | Consults `data/overrides/tithi.json`, then computes the udaya tithi at Kathmandu sunrise. |
| `astronomicalTithiForBsDate(bsDate: BsDate): TithiInfo` | Computes the tithi directly, without the year-file override layer. |
| `KATHMANDU_OBSERVER` | `{ latitude: 27.7172, longitude: 85.324, elevationMeters: 1400 }`, type `KathmanduObserver`. |
| `kathmanduSunrise(adDate: AdDate): Date` | Explicit UTC sunrise instant for a Gregorian date. |
| `kathmanduSunset(adDate: AdDate): Date` | Explicit UTC sunset instant for a Gregorian date. |
| `lunarElongation(instant: Date): number` | Moon minus Sun ecliptic longitude in degrees, 0 to 360. |
| `tithiNumberFromElongation(elongation: number): number` | Maps a 12° sector to tithi 1-30. |
| `tithiNumberAt(instant: Date): number` | Tithi number at an instant. |
| `tithiInfoForNumber(number: number): TithiInfo` | Full metadata for a tithi number. |
| `tithiInfoAt(instant: Date): TithiInfo` | Full metadata at an instant. |
| `TITHI_NAMES` | The 30-entry `TithiName` table. |
| `TithiName` | `{ number; paksha; pakshaNe; nameEn; nameNe }`. |
| `Paksha` | `"shukla" \| "krishna"`. |
| `parsePanchangYearData(input: unknown): PanchangDataParseResult` | Validates panchang files. |
| `isPanchangYearData(value: unknown): value is PanchangYearData` | Verifying type guard. |
| `PanchangYearData` | `{ version: 1; bsYear; source; generatedAt; verified; records: readonly PanchangRecord[] }`. |
| `bundledPanchangLoader` | Resolves `data/panchang/<bsYear>.json`. |
| `PanchangLoader` | `(bsYear) => PanchangSource`. |
| `PanchangSource` | `{ kind: "missing" } \| { kind: "available", data: unknown }`. |

### Tithi overrides

| Prop | What it does |
| --- | --- |
| `parseTithiOverrides(input: unknown): TithiOverrideData` | Validates `data/overrides/tithi.json`. Keys are BS dates, values are `TithiOverride`. |
| `TithiOverride` | `{ tithiNumber: 1-30; reason: string }`. |
| `TithiOverrideData` | `{ version: 1; source; overrides: ReadonlyMap<string, TithiOverride> }`. |
| `getTithiOverride(bsDate, overrides?)` | Looks one up. Keys are normalized at parse time, so padding does not matter. |
| `resolveTithi(bsDate, overrides?)` | Applies an override when present, otherwise computes the astronomical tithi. |
| `bundledTithiOverrides` | The parsed bundled override data. |

### Types

| Type | Shape |
| --- | --- |
| `BsDate` | `{ year; month; day }` in Bikram Sambat. |
| `DayCategory` | `"publicHoliday" \| "festival" \| "suvaSait"`. |
| `DayMetadata` | See the Day metadata table. |
| `FestivalRecord` | `{ id; bsDate; nameEn; nameNe; category; description?; source; verified }`. |
| `HolidayRecord` | `{ bsDate; nameEn; nameNe; category: "publicHoliday"; description?; source; verified }`. |
| `PanchangRecord` | `TithiInfo` plus `bsDate`. |
| `ResolvedTithiInfo` | `TithiInfo` plus optional `verified` provenance when the tithi came from a panchang file. |
| `SuvaSaitWindow` | `{ label; startsAt; endsAt }`. |
| `TithiInfo` | `{ tithi; paksha; tithiNumber?; tithiNe?; nakshatra?; yoga?; karana?; rashi?; sunrise?; sunset?; suvaSait? }`. |

Tithi conventions:

- The tithi of a day is the udaya tithi, the one prevailing at sunrise. The
  index is `floor(elongation / 12) + 1`, 1-15 for Shukla Paksha and 16-30 for
  Krishna Paksha.
- Sunrise is computed by `astronomy-engine` for the upper limb of the Sun with
  standard atmospheric refraction and horizon dip for 1400 m elevation. All
  time math anchors to explicit UTC instants derived from Kathmandu local
  midnight (UTC+5:45), never the host device timezone.
- Ayanamsa does not affect tithi. The elongation is a difference of Moon and
  Sun longitudes, so any ayanamsa shifts both equally and cancels.
- The computation is validated against 48 DrikPanchang Kathmandu reference
  dates spread across BS 2083, including days where a tithi begins or ends
  within minutes of sunrise and days with a skipped (kshaya) tithi. Sunrise
  agrees with DrikPanchang within one minute (they round to whole minutes).
- Boundary days are where panchang publishers can differ, by minutes. When a
  notice disagrees with the computed value, pin it in
  `data/overrides/tithi.json` with a reason instead of changing the formula.

### Errors

`MitiCoreError` extends `Error` with `code` and an optional JSON `path`:

| Code | When |
| --- | --- |
| `INVALID_BS_DATE` | The input BS date is not supported by `@netsh/miti`. |
| `INVALID_HOLIDAY_DATA` | A holiday file fails validation, or `getHolidaysForBsYear` receives a non-integer year. |
| `INVALID_PANCHANG_DATA` | A panchang file fails validation. |
| `TITHI_CALCULATION_NOT_IMPLEMENTED` | An injected `TithiCalculator` cannot compute a tithi. `getDayMetadata` treats it as a missing tithi. |

## Data files

```text
data/
├── holidays/
│   ├── README.md        # schema + curation rules
│   └── 2083.json        # 40 curated holidays, verified: true
├── overrides/
│   └── tithi.json       # manual tithi corrections keyed by BS date
└── panchang/
    └── 2083.json        # 365 generated records, verified: false
```

`data/holidays/<bsYear>.json`:

```json
{
  "version": 1,
  "bsYear": 2083,
  "source": "Government of Nepal / Ministry of Home Affairs - Nepal Rajpatra (Khanda 75, Sankhya 67, Bhag 5, 2082-11-18 BS)",
  "generatedAt": "2026-12-17",
  "verified": true,
  "holidays": [
    {
      "bsDate": { "year": 2083, "month": 1, "day": 1 },
      "nameEn": "Nepali New Year",
      "nameNe": "नयाँ वर्ष",
      "category": "publicHoliday",
      "verified": true
    }
  ]
}
```

Each holiday entry is
`{ bsDate, nameEn, nameNe, category: "publicHoliday", description?, verified }`.
`data/panchang/<bsYear>.json` carries `version`, `bsYear`, `source`,
`generatedAt`, `verified` and `records` shaped like `PanchangRecord`
(`bsDate`, `tithi`, `paksha`, optional `nakshatra`, `yoga`, `karana`, `rashi`,
`sunrise`, `sunset`, `suvaSait`).

Every BS date is validated by round-tripping through `@netsh/miti`'s
`safeBsToAd`. Each file also enforces that every record's `bsDate.year` equals
its top-level `bsYear` and that no BS date repeats; violations are rejected
with the JSON path of the offending record. Date arithmetic outside
`@netsh/miti` is limited to explicit UTC instants for Kathmandu sunrise and
sunset.

## Curation rules

Full detail lives in [`data/holidays/README.md`](./data/holidays/README.md).

1. Official Government of Nepal / Ministry of Home Affairs notice in the
   Nepal Rajpatra is the primary source.
2. NepalHRM and Pradhan & Associates scope notes are cross-checks (national,
   Kathmandu Valley, hill and Tarai, women, community, floating Eid dates).
3. Community datasets (`S4NKALP/nepali-calendar-api`,
   `casualsnek/npEventsAPI`, `the-value-crew/nepali-calendar-api`) are for
   cross-checking or historical backfill only. Never legal holiday truth.
4. Never fabricate dates or names. An empty file with `verified: false` is the
   correct state while curation is pending.

## Data sources and maintenance schedule

Official public holiday source:
[`https://moha.gov.np/en/page/holidays`](https://moha.gov.np/en/page/holidays)
(Ministry of Home Affairs holiday notices). Curated yearly JSON files in
`data/holidays/<bsYear>.json` mirror those notices.

| Layer | Update when |
| --- | --- |
| Annual holidays (`data/holidays/<bsYear>.json`) | Check [`https://moha.gov.np/en/page/holidays`](https://moha.gov.np/en/page/holidays) around Falgun before each new Bikram Sambat year starts, and apply mid-year government amendments when notices are issued. |
| Tithi and festival metadata (`data/panchang/<bsYear>.json`, `data/overrides/tithi.json`) | Recompute or regenerate after changes to astronomy calculation logic, override tables, or yearly calendar data. |
| Core Bikram Sambat and Gregorian conversion (`@netsh/miti`) | Only when expanding the supported BS year range or fixing conversion rules. |

## Generating year data

`scripts/generate-year.mjs` writes one BS year of panchang JSON, creates a
holiday file skeleton, and regenerates `src/bundled-files.ts`, the import map
for bundled data.

```bash
pnpm build
node scripts/generate-year.mjs 2084          # new year
node scripts/generate-year.mjs 2083 --force  # regenerate
```

`.github/workflows/generate-year.yml` runs daily at 06:30 NPT and generates
the next year on Chaitra 1. It can also run on demand through
`workflow_dispatch` with a BS year input. The result is committed after
`pnpm verify` passes.

Holiday entries are not generated. The MoHA notice at
[`https://moha.gov.np/en/page/holidays`](https://moha.gov.np/en/page/holidays)
is the source, and curation stays a human step, with `verified: true` only
after checking against it. The panchang generator covers tithi, paksha,
tithi labels and sunrise and sunset. Nakshatra, yoga and karana need a
verified ayanamsa and are not generated yet.

## Development

```bash
pnpm install
pnpm verify
```

`pnpm verify` runs `tsc --noEmit`, `vitest run`, `tsdown` and
`npm pack --dry-run`. CI runs the same command under `UTC`, `Asia/Kathmandu`
and `America/Chicago`.

Pushing a `v*` tag runs `.github/workflows/release.yml`, which checks the tag against `package.json` and publishes to npm with trusted publishing.

## License

MIT
